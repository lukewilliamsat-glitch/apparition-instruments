-- Append-only private workshop evidence. No stock, orders or dispatch writes.
begin;
create schema masterwork;
revoke all on schema masterwork from public,anon,authenticated;
create table masterwork.records(
 id uuid primary key, actor uuid not null, created timestamptz not null default clock_timestamp(),
 order_id uuid, line_no int, slot int, serial text, fingerprint jsonb not null,
 evidence jsonb not null, check (order_id is not null or serial is not null)
);
create index records_by_order on masterwork.records(order_id,created desc);
create index records_by_serial on masterwork.records(serial,created desc) where serial is not null;
create table masterwork.bags(unit uuid primary key, record_id uuid not null references masterwork.records);
alter table masterwork.records enable row level security;
alter table masterwork.bags enable row level security;
revoke all on all tables in schema masterwork from public,anon,authenticated;

-- Make a printable snapshot from current readings, never a posted certificate or cost basis.
create function masterwork.measurement(target uuid, sale uuid) returns jsonb
language plpgsql set search_path='' as $$
declare basis jsonb; ids uuid[]; rows jsonb; label text; part text; bp int;
begin
 select e.basis,s.component_id,s.tolerance_bp into basis,part,bp from ironclad69.sets s
 join artificer120.set_evidence e on e.id=s.id where s.id=target and s.state='allocated' for share of s;
 if found then
  select array_agg((x->>'unit')::uuid order by x->>'unit') into ids from jsonb_array_elements(basis->'members') x;
  if cardinality(ids) not in (2,4) or ids is distinct from
   (select array_agg(unit_id order by unit_id) from ironclad69.set_members where set_id=target and active)
   then raise exception 'This set has changed. Refresh the register.'; end if;
 else
  ids:=array[target];
 end if;
 perform m.id from ironclad69.measurements m where m.id=any(ids) order by m.id for share;
 select min(p.name),min(p.id),jsonb_agg(jsonb_build_object(
   'unit',m.id,'reading',r.id,'measuredAt',r.measured_at,'entered',r.entered,'symbol',r.unit_symbol,
   'nominal',s.identity->>'nominalEntered','nominalUnit',s.identity->>'nominalUnit',
   'manufacturerTolerance',s.tolerance,'selectionCriteria',s.criteria,'qc',r.decision,'instrument',s.instrument)
   order by r.canonical,m.id)
 into label,part,rows from ironclad69.measurements m
 join ironclad69.batches b on b.id=m.batch_id join public.components p on p.id=b.component_id
 join artificer120.current_reading h on h.unit=m.id join artificer120.readings r on r.id=h.reading and r.unit=m.id
 join artificer120.sessions s on s.id=r.session and s.batch=b.id
 where m.id=any(ids) and m.quality='accepted' and r.decision in ('pass','exception')
 and (basis is null or (p.id=part and exists(select from jsonb_array_elements(basis->'members') x
     where x->>'unit'=m.id::text and x->>'reading'=r.id::text)))
 and not exists(select from ironclad69.set_members sm where sm.unit_id=m.id and sm.active and sm.set_id<>target)
 and not exists(select from dominion79.active_units a where a.unit_id=m.id and a.order_id is distinct from sale)
 and not exists(select from dominion79.provenance v where m.id=any(v.measured_units) and v.order_id is distinct from sale)
 and not exists(select from masterwork.bags z where z.unit=m.id);
 if coalesce(jsonb_array_length(rows),0)<>cardinality(ids) then
  raise exception 'Check the bag or set. Only current accepted readings without conflicting allocations or prior links are eligible.';
 end if;
 return jsonb_strip_nulls(jsonb_build_object('id',target,'name',label,'component',part,'members',rows,
   'spread',basis->'spreadPercent','limit',bp::numeric/100));
end $$;
revoke all on function masterwork.measurement(uuid,uuid) from public,anon,authenticated;

-- Map only known kit identities. Unknowns require explicit, operator-verified values.
create function masterwork.circuit(cfg jsonb) returns jsonb
language sql immutable set search_path='' as $$
 with maps as (select '{"cde-022":"0.022","sbe-200":"0.022","sbe-600":"0.022","225p-022":"0.022","715p-022":"0.022","nissei-033":"0.033","225p-047":"0.047","cde-047":"0.047","0.022":"0.022","0.033":"0.033","0.047":"0.047"}'::jsonb cap,
 '{"none":"none","bleed-cap":"cap","bleed-prs":"prs","bleed-duncan":"duncan","bleed-premium":"duncan","cap":"cap","prs":"prs","duncan":"duncan","premium":"duncan"}'::jsonb bleed)
 select jsonb_strip_nulls(jsonb_build_object('wiring',cfg->>'wiring','neckCap',cap->>(cfg->>'neckCap'),
   'bridgeCap',cap->>(cfg->>'bridgeCap'),'bleed',bleed->>(cfg->>'bleed'))) from maps
$$;
revoke all on function masterwork.circuit(jsonb) from public,anon,authenticated;

create function public.masterwork_bench(p_action text,p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' set statement_timeout='6s' as $$
declare
 member uuid:=public.command63_finance_actor(); sale public.orders%rowtype;
 keytext text:=trim(p_data->>'order'); req uuid; prev masterwork.records;
 seq int; pos int; item jsonb; cfg jsonb; size int; capacity int; occupied int;
 body jsonb; proof jsonb; records jsonb; checks jsonb; identifier text:=upper(trim(p_data->>'serial'));
 equipment text:=trim(p_data->>'instrument'); scheme jsonb; all_pass boolean; detail text:=trim(coalesce(p_data->>'note',''));
begin
 if member is null then raise insufficient_privilege; end if;
 if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>48000 or p_action is null
 or p_action not in ('order','history','test','link','proof','used') then raise invalid_parameter_value; end if;
 if p_action='used' then
  return (select coalesce(jsonb_agg(unit),'[]') from masterwork.bags where unit in
   (select value::uuid from jsonb_array_elements_text(p_data->'units')));
 end if;
 if p_action in ('test','link') then
  req:=(p_data->>'request')::uuid;
  if req is null or p_data->'confirmed' is distinct from 'true'::jsonb then raise exception 'Confirm the physical item first.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(req::text,801));
  select * into prev from masterwork.records where id=req;
  if found then
   if prev.actor<>member or prev.fingerprint<>jsonb_build_array(p_action,p_data) then raise exception 'Request conflict. Reload the bench.'; end if;
   return prev.evidence;
  end if;
 end if;
 if p_action='history' then
  return (select coalesce(jsonb_agg(t.evidence order by t.created desc),'[]') from
    (select evidence,created from masterwork.records where serial=identifier order by created desc limit 30)t);
 end if;
 if nullif(keytext,'') is not null or p_action in ('order','link') then
  select o.* into strict sale from public.orders o where (o.id::text=keytext or o.reference=keytext)
   and o.status in ('pending','dispatched','completed') and o.payment_status='paid'
   and not exists(select from watchtower_b.test_orders w where w.order_id=o.id)
   and not exists(select from marketplace116a.order_archive a where a.order_id=o.id) for share;
 end if;
 if p_action='proof' then return masterwork.measurement((p_data->>'target')::uuid,sale.id); end if;
 if p_action='order' then
  select coalesce(jsonb_agg(jsonb_build_object('line',n,'name',left(x->>'name',140),'type',x->>'type',
   'quantity',x->'quantity','family',x#>>'{snapshot,family}','component',coalesce(x#>>'{snapshot,componentId}',x->>'productId'),
   'parts',(select coalesce(jsonb_agg(y->>'componentId'),'[]') from jsonb_array_elements(x#>'{snapshot,stockRequirements}')y),
   'circuit',masterwork.circuit(x#>'{snapshot,configuration}'),'wiring',x#>>'{snapshot,configuration,wiring}','neck',x#>>'{snapshot,configuration,neckCap}',
   'bridge',x#>>'{snapshot,configuration,bridgeCap}','bleed',x#>>'{snapshot,configuration,bleed}',
   'selector',x#>>'{snapshot,configuration,selector}','jack',x#>>'{snapshot,configuration,jack}') order by n),'[]')
  into body from jsonb_array_elements(sale.items) with ordinality a(x,n);
  select coalesce(jsonb_agg(r.evidence order by r.created desc),'[]') into records from masterwork.records r where r.order_id=sale.id;
  return jsonb_build_object('id',sale.id,'reference',sale.reference,'version',sale.updated_at,'status',sale.status,'lines',body,
   'packing',(select state from quartermaster79.packing where order_id=sale.id),'records',records);
 end if;
 if sale.id is not null then
  perform pg_advisory_xact_lock(hashtextextended(sale.id::text,802));
  seq:=(p_data->>'line')::int;
  item:=sale.items->(seq-1); cfg:=item#>'{snapshot,configuration}';
  if sale.status<>'pending' or sale.updated_at is null or sale.updated_at is distinct from (p_data->>'version')::timestamptz
   or item is null or seq<1 or coalesce((item->>'quantity')::int,0)<1 then
   raise exception 'Order changed or closed. Reload the paid order.'; end if;
  if item->>'type'='kit' then
   pos:=(p_data->>'slot')::int;
   if pos is null or pos not between 1 and (item->>'quantity')::int or item#>>'{snapshot,family}' is distinct from 'les-paul'
    then raise exception 'Select a Les Paul harness on this order.'; end if;
  elsif item->>'type' is distinct from 'component' or p_action='test' then
   raise exception 'Choose a compatible order line.'; end if;
 end if;
 body:=jsonb_strip_nulls(jsonb_build_object('id',req,'at',clock_timestamp(),'order',sale.reference,'line',seq,'slot',pos,'kind',p_action));
 if p_action='link' then
  proof:=masterwork.measurement((p_data->>'target')::uuid,sale.id);
  if (select jsonb_agg(x->'reading') from jsonb_array_elements(proof->'members')x) is distinct from p_data->'readings'
   then raise exception 'Readings changed. Review the values again.'; end if;
  size:=jsonb_array_length(proof->'members');
  if pos is null then
   if coalesce(item#>>'{snapshot,componentId}',item->>'productId')=proof->>'component' then capacity:=(item->>'quantity')::int; end if;
  else
   select sum((y->>'quantity')::int) into capacity from jsonb_array_elements(item#>'{snapshot,stockRequirements}')y
    where y->>'componentId'=proof->>'component';
  end if;
  select coalesce(sum(jsonb_array_length(evidence#>'{proof,members}')),0) into occupied from masterwork.records
    where order_id=sale.id and line_no=seq and slot is not distinct from pos and evidence#>>'{proof,component}'=proof->>'component';
  if coalesce(capacity,0)<occupied+size then raise exception 'This part or quantity does not fit the selected order line.'; end if;
  body:=body||jsonb_build_object('proof',proof);
 else
  checks:=p_data->'checks';scheme:=p_data->'circuit';
  if coalesce(identifier,'')!~'^[A-Z0-9][A-Z0-9._-]{2,39}$' or coalesce(length(equipment),0) not between 2 and 80
   or length(detail)>350 or jsonb_typeof(checks) is distinct from 'object'
   or not (checks ?& array['spec','joints','ground','isolation','neck','bridge','output','sweep'])
   or (select count(*) from jsonb_each(checks))<>8
   or exists(select from jsonb_each(checks) where value not in ('"pass"','"fail"'))
   then raise exception 'Identify the harness and instrument and complete all eight tests.'; end if;
  if jsonb_typeof(scheme) is distinct from 'object' or (select count(*) from jsonb_each(scheme))<>4
    or coalesce(scheme->>'wiring','') not in ('50s','60s','modern') or coalesce(scheme->>'bleed','') not in ('none','prs','cap','duncan')
    or coalesce(scheme->>'neckCap','') not in ('0.010','0.015','0.022','0.033','0.047')
    or coalesce(scheme->>'bridgeCap','') not in ('0.010','0.015','0.022','0.033','0.047')
    or (scheme->>'wiring'='50s' and scheme->>'bleed'<>'none')
    or (sale.id is not null and (cfg->>'wiring' is null or not (scheme @> masterwork.circuit(cfg))))
    then raise exception 'Verify the wiring, capacitors and bleed against the build.'; end if;
  all_pass:=not exists(select from jsonb_each_text(checks) where value='fail');
  if not all_pass and length(detail)<3 then raise exception 'Describe the failed test for the retest.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(identifier,803));
  select * into prev from masterwork.records where serial=identifier order by created desc limit 1;
  if prev.id is distinct from (p_data->>'previous')::uuid then raise exception 'Load the latest serial history before retesting.'; end if;
  if (prev.order_id is not null and (prev.order_id,prev.line_no,prev.slot) is distinct from (sale.id,seq,pos)) or
    exists(select from masterwork.records where order_id=sale.id and line_no=seq and slot=pos and serial<>identifier)
   then raise exception 'This serial or order position is already linked to a different build.'; end if;
  body:=body||jsonb_build_object('serial',identifier,'instrument',equipment,'checks',checks,'circuit',scheme,'pass',all_pass,'note',detail);
 end if;
 insert into masterwork.records(id,actor,order_id,line_no,slot,serial,fingerprint,evidence)
 values(req,member,sale.id,seq,pos,case when p_action='test' then identifier end,jsonb_build_array(p_action,p_data),body);
 if p_action='link' then
  insert into masterwork.bags select (x->>'unit')::uuid,req from jsonb_array_elements(proof->'members') x;
 end if;
 return body;
exception when no_data_found or too_many_rows then raise exception 'Enter an exact reference for an eligible paid order.';
end $$;
revoke all on function public.masterwork_bench(text,jsonb) from public,anon;
grant execute on function public.masterwork_bench(text,jsonb) to authenticated;
-- Daily GBP campaign totals only, refreshed privately. Excludes listing, buyer and account IDs.
create table masterwork.promotions (
 day date primary key, impressions bigint not null check(impressions>=0), clicks bigint not null check(clicks>=0),
 fees_minor bigint not null check(fees_minor>=0), attributed_minor bigint not null check(attributed_minor>=0),
 sales int not null check(sales>=0), imported_at timestamptz not null default now()
);
alter table masterwork.promotions enable row level security;
revoke all on masterwork.promotions from public,anon,authenticated;
create function public.masterwork_promotions() returns jsonb
language plpgsql security definer set search_path='' stable as $$
begin
 if public.command63_finance_actor() is null then raise insufficient_privilege; end if;
 return (select coalesce(jsonb_agg(to_jsonb(x) order by x.day),'[]') from
   (select * from masterwork.promotions order by day desc limit 180)x);
end $$;
revoke all on function public.masterwork_promotions() from public,anon;
grant execute on function public.masterwork_promotions() to authenticated;
notify pgrst,'reload schema';
commit;
