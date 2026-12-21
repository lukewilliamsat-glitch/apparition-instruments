-- Run separately after the Pages gate. One transaction, no stock backfill.
begin;
set local lock_timeout='3s';
set local statement_timeout='20s';
do $pre$
begin
 if trim(pg_get_functiondef('ironclad69.weighted_pool(text)'::regprocedure),E' \n') <> trim($old$CREATE OR REPLACE FUNCTION ironclad69.weighted_pool(p_component text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  -- The single landed acquisition pool. No separate material valuation.
  with units as (
    select b.remaining,b.quantity,
      case when b.cost_minor>=0 and b.quantity>0 and b.remaining between 1 and b.quantity
        and (
          (b.origin='receipt' and r.id is not null and po.state in ('partial','received')
           and l.component_id=b.component_id and l.received between b.quantity and l.quantity
           and e.batch_id is null)
          or (b.origin='opening' and e.total_minor=b.cost_minor and e.effective_date=b.cost_evidence_date
           and length(btrim(e.evidence))>=8 and e.evidence=b.evidence
           and e.evidence !~* 'material[ -]only|raw[ -]materials?')
        ) then b.cost_minor end landed_minor
    from ironclad69.batches b
    left join ironclad69.receipts r on r.id=b.receipt_id
    left join ironclad69.purchase_orders po on po.id=r.po_id
    left join ironclad69.purchase_lines l on l.id=b.line_id and l.po_id=po.id
    left join ironclad69.opening_evidence e on e.batch_id=b.id
    where b.component_id=p_component and b.remaining>0
  )
  select jsonb_build_object('units',coalesce(sum(remaining),0),
    'costedUnits',coalesce(sum(remaining) filter(where landed_minor is not null),0),
    'knownValueMinor',round(sum(remaining::numeric*landed_minor/nullif(quantity,0))),
    'unitMicro',round(sum(remaining::numeric*landed_minor/nullif(quantity,0))*10000 /
      nullif(sum(remaining) filter(where landed_minor is not null),0)))
  from units
$function$
$old$,E' \n')
 then raise exception 'Acquisition pool definition changed. Review migration.'; end if;
end $pre$;
create table ironclad69.foundry_recipes(
 output_id text references public.components(id), version integer check(version>0),
 capacitor text not null references public.components(id), resistor text references public.components(id),
 author uuid not null, created_at timestamptz not null default now(),
 primary key(output_id,version),check(output_id<>capacitor and output_id<>resistor and capacitor<>resistor)
);
create table ironclad69.foundry_runs(
 request_id uuid primary key, actor uuid not null, body jsonb not null,
 output_id text not null, version integer not null, units integer not null check(units>0),
 unit_micro numeric check(unit_micro>=0), batch_id uuid unique not null references ironclad69.batches(id),
 receipt jsonb not null, built_at timestamptz not null default now(),
 foreign key(output_id,version) references ironclad69.foundry_recipes
);
create index foundry_runs_history on ironclad69.foundry_runs(built_at desc);
alter table ironclad69.foundry_recipes enable row level security;
alter table ironclad69.foundry_runs enable row level security;
revoke all on ironclad69.foundry_recipes,ironclad69.foundry_runs from public,anon,authenticated;
-- Counted purchase linking may split unknown adjustment stock. A manufactured
-- output already has a source, even when its inputs were unpriced.
create function ironclad69.guard_foundry_source() returns trigger language plpgsql security definer set search_path='' as $guard$
begin
 if exists(select from ironclad69.foundry_runs where batch_id=old.id) then
   raise exception 'Manufactured stock cannot be reassigned to a supplier receipt';
 end if;
 return new;
end $guard$;
revoke all on function ironclad69.guard_foundry_source() from public,anon,authenticated;
create trigger guard_foundry_source before update of quantity,origin,cost_minor,component_id,evidence on ironclad69.batches
 for each row when (old.evidence like 'Foundry %') execute function ironclad69.guard_foundry_source();
-- Only documented production outputs contribute new cost. Retain existing evidence rules.
CREATE OR REPLACE FUNCTION ironclad69.weighted_pool(p_component text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  -- The single landed acquisition pool. No separate material valuation.
  with units as (
    select b.remaining,b.quantity,
      case when b.origin='adjustment' and b.component_id=f.output_id and b.quantity=f.units
            and b.evidence='Foundry '||f.request_id::text then f.unit_micro*b.quantity::numeric/10000
        when b.cost_minor>=0 and b.quantity>0 and b.remaining between 1 and b.quantity
        and (
          (b.origin='receipt' and r.id is not null and po.state in ('partial','received')
           and l.component_id=b.component_id and l.received between b.quantity and l.quantity
           and e.batch_id is null)
          or (b.origin='opening' and e.total_minor=b.cost_minor and e.effective_date=b.cost_evidence_date
           and length(btrim(e.evidence))>=8 and e.evidence=b.evidence
           and e.evidence !~* 'material[ -]only|raw[ -]materials?')
        ) then b.cost_minor end landed_minor
    from ironclad69.batches b
    left join ironclad69.foundry_runs f on f.batch_id=b.id
    left join ironclad69.receipts r on r.id=b.receipt_id
    left join ironclad69.purchase_orders po on po.id=r.po_id
    left join ironclad69.purchase_lines l on l.id=b.line_id and l.po_id=po.id
    left join ironclad69.opening_evidence e on e.batch_id=b.id
    where b.component_id=p_component and b.remaining>0
  )
  select jsonb_build_object('units',coalesce(sum(remaining),0),
    'costedUnits',coalesce(sum(remaining) filter(where landed_minor is not null),0),
    'knownValueMinor',round(sum(remaining::numeric*landed_minor/nullif(quantity,0))),
    'unitMicro',round(sum(remaining::numeric*landed_minor/nullif(quantity,0))*10000 /
      nullif(sum(remaining) filter(where landed_minor is not null),0)))
  from units
$function$
;

create function public.ironclad_foundry(p_action text,p_body jsonb default '{}',p_request uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $rpc$
declare
 who uuid:=ironclad69.actor(); o text:=p_body->>'output'; cap text:=p_body->>'capacitor';
 res text:=nullif(p_body->>'resistor',''); rec ironclad69.foundry_recipes%rowtype;
 prior ironclad69.foundry_runs%rowtype; qty integer; waste integer; needed integer;
 limit_qty bigint:=9007199254740991; held bigint; part record; total numeric:=0; micro numeric;
 pool jsonb; parts jsonb:='[]'; target jsonb; plan jsonb; item jsonb; batch uuid;
 note text:=btrim(coalesce(p_body->>'note','')); stamp text; result jsonb;
begin
 if jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>8192 or length(note)>200
 then raise exception 'Check build details'; end if;
 if p_action='list' then
  return jsonb_build_object(
   'components',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'sku',c.sku,'category',c.category,
     'available',greatest(0,i.quantity-dominion79.unavailable(c.id))) order by c.name,c.id)
    from public.components c join public.inventory i on i.component_id=c.id
    where i.stock_unit='item' and c.category in ('capacitors','resistors','treble-bleeds')),'[]'),
   'recipes',coalesce((select jsonb_agg(to_jsonb(r)) from (select distinct on(output_id) output_id as output,version,capacitor,resistor
      from ironclad69.foundry_recipes order by output_id,version desc) r),'[]'),
   'history',coalesce((select jsonb_agg(receipt order by built_at desc) from
     (select receipt,built_at from ironclad69.foundry_runs order by built_at desc limit 20) h),'[]'));
 end if;
 if p_action is null or p_action not in ('save','preview','make') or o is null then raise exception 'Choose a finished treble bleed'; end if;
 if p_action='make' then
  if p_request is null then raise exception 'Build reference required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request::text,117));
  select * into prior from ironclad69.foundry_runs where request_id=p_request;
  if found then
   if prior.actor<>who or prior.body<>p_body then raise exception 'This reference is already used'; end if;
   return prior.receipt||'{"replayed":true}'::jsonb;
  end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(o,118));
 select * into rec from ironclad69.foundry_recipes where output_id=o order by version desc limit 1;
 if (p_body->'version') is distinct from to_jsonb(coalesce(rec.version,0)) then
  raise exception 'Recipe changed. Refresh before continuing.' using errcode='40001';
 end if;
 if p_action<>'save' then
  if rec.version is null then raise exception 'Save a recipe first'; end if;
  cap:=rec.capacitor; res:=rec.resistor;
 end if;
 -- Always lock the same components in the same order. No enrolment during setup or preview.
 perform 1 from public.components where id in(o,cap,res) order by id for share;
 perform 1 from public.inventory where component_id in(o,cap,res) order by component_id for update;
 if not exists(select from public.components where id=o and category='treble-bleeds')
 or not exists(select from public.components where id=cap and category='capacitors')
 or (res is not null and not exists(select from public.components where id=res and category='resistors'))
 or (select count(*) from public.inventory where component_id in(o,cap,res) and stock_unit='item')<>(case when res is null then 2 else 3 end)
 then raise exception 'Choose separate item stock for the output and each raw part.'; end if;
 if p_action='save' then
  if res is null and p_body->'capOnly' is distinct from 'true'::jsonb then raise exception 'Choose a resistor or confirm capacitor-only'; end if;
  if rec.capacitor=cap and rec.resistor is not distinct from res then return jsonb_build_object('version',rec.version);end if;
  insert into ironclad69.foundry_recipes(output_id,version,capacitor,resistor,author) values(o,coalesce(rec.version,0)+1,cap,res,who);
  return jsonb_build_object('version',coalesce(rec.version,0)+1);
 end if;
 if coalesce(p_body->>'quantity','') !~ '^[1-9][0-9]{0,4}$' or coalesce(p_body->>'capWaste','0') !~ '^[0-9]{1,5}$'
  or coalesce(p_body->>'resWaste','0') !~ '^[0-9]{1,5}$' or (res is null and coalesce((p_body->>'resWaste')::int,0)<>0)
 then raise exception 'Use whole quantities from 1 to 99,999 and non-negative waste.'; end if;
 qty:=(p_body->>'quantity')::integer;
 for part in select i.component_id id,c.name,c.sku,i.quantity,t.revision
    from public.inventory i join public.components c on c.id=i.component_id
    left join ironclad69.tracking t on t.component_id=i.component_id
    where i.component_id in(o,cap,res) order by i.component_id
 loop
  pool:=ironclad69.weighted_pool(part.id);
  if part.revision is not null and (pool->>'units')::bigint<>part.quantity then
    raise exception 'Stock coverage differs from the count. Reconcile first.'; end if;
  held:=dominion79.unavailable(part.id);
  item:=jsonb_build_object('id',part.id,'name',part.name,'sku',part.sku,'before',part.quantity,
   'revision',part.revision,'available',greatest(0,part.quantity-held),'pool',pool);
  if part.id=o then
   target:=item||jsonb_build_object('after',part.quantity+qty);
  else
   waste:=coalesce((p_body->>(case when part.id=cap then 'capWaste' else 'resWaste' end))::integer,0);
   if waste>0 and length(note)<4 then raise exception 'Record why parts were lost.'; end if;
   needed:=qty+waste;
   limit_qty:=least(limit_qty,greatest(0,part.quantity-held-waste));
   micro:=case when (pool->>'costedUnits')::bigint=part.quantity and part.quantity>0 then (pool->>'unitMicro')::numeric end;
   total:=total+micro;
   parts:=parts||jsonb_build_array(item||jsonb_build_object('take',needed,'waste',waste,
    'after',part.quantity-needed,'unitMicro',micro,'wasteMicro',waste*micro));
  end if;
 end loop;
 plan:=jsonb_build_object('output',target,'parts',parts,'max',limit_qty,'quantity',qty,'version',rec.version,
   'unitMicro',total,'valueMicro',total*qty,'note',note);
 stamp:=encode(sha256(convert_to(plan::text,'UTF8')),'hex');
 if p_action='preview' then return plan||jsonb_build_object('stamp',stamp); end if;
 if (p_body->>'stamp') is distinct from stamp then raise exception 'Review the updated build' using errcode='40001';end if;
 if qty>limit_qty then raise exception 'Insufficient available parts'; end if;
 if total is null and p_body->'acceptUnknown' is distinct from 'true'::jsonb then raise exception 'Acknowledge the unknown acquisition cost';end if;
 for item in select value from jsonb_array_elements(parts) loop
  perform ironclad69.change_qty(item->>'id',(item->>'before')::bigint,(item->>'after')::bigint,'manufacture_input',
    'Built '||qty||' × '||o||' · waste '||(item->>'waste')||' '||note,who,p_request);
 end loop;
 perform ironclad69.change_qty(o,(target->>'before')::bigint,(target->>'after')::bigint,'manufacture_output',
   'Made '||qty||' · recipe '||rec.version||' '||note,who,p_request,null,round(total*qty/10000)::bigint,'','Foundry '||p_request::text);
 select id into strict batch from ironclad69.batches where component_id=o and origin='adjustment' and evidence='Foundry '||p_request::text;
 result:=plan||jsonb_build_object('reference',p_request,'batch',batch,'builtAt',now());
 insert into ironclad69.foundry_runs values(p_request,who,p_body,o,rec.version,qty,total,batch,result,now());
 return result;
end $rpc$;
revoke all on function public.ironclad_foundry(text,jsonb,uuid) from public,anon;
grant execute on function public.ironclad_foundry(text,jsonb,uuid) to authenticated;
commit;
