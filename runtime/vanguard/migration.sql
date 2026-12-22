do $$ begin
 if encode(sha256(convert_to(pg_get_functiondef('public.quartermaster116b_history(text,jsonb)'::regprocedure),'UTF8')),'hex') <> 'bdc9842bc80276ce78c0e61d383a26c059cc6c7cb7594d0057f7880a26d77cb8' then raise exception 'VANGUARD baseline changed: quartermaster116b_history';end if;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.autonomy_finance_document_plan(timestamptz,uuid)'::regprocedure),'UTF8')),'hex') <> '8d4484afe008209da18ec9f7ba124cf072d0e5268d77539d1ef438564f5801c2' then raise exception 'VANGUARD baseline changed: autonomy_finance_document_plan';end if;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.autonomy_cost_document(jsonb,jsonb)'::regprocedure),'UTF8')),'hex') <> 'a2b994db76136e4e3b0b626ad9da276449047a30f9271424ce605046b5df4974' then raise exception 'VANGUARD baseline changed: autonomy_cost_document';end if;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116.d4c_ad_preview(uuid,jsonb)'::regprocedure),'UTF8')),'hex') <> '46efa091328fb6c476404a4e96bbc4beb59874733c4b8d338e7e042c534f28f9' then raise exception 'VANGUARD baseline changed: d4c_ad_preview';end if;
 if encode(sha256(convert_to(pg_get_functiondef('eclipse_finance.nexus_b1_row(orders)'::regprocedure),'UTF8')),'hex') <> '95e59d33f107f213d2060f72ef20106edbb907b7e991d9d6a7a6750a5af9c7bc' then raise exception 'VANGUARD baseline changed: nexus_b1_row';end if;
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116a_autonomy_finance(uuid)'::regprocedure),'UTF8')),'hex') <> '8213a857a5eeb1dece7947bf75a621fccdf854e1468a211b54cd3e6a4dc7910e' then raise exception 'VANGUARD baseline changed: marketplace116a_autonomy_finance';end if;
end $$;
-- Private order-level commercial evidence. No customer fields; no new exposed table.
create table marketplace116a.vanguard_promotion (
 subject text not null, ref text not null check (ref ~ '^[0-9]{2}-[0-9]{5}-[0-9]{5}$'),
 organic boolean not null, origin text not null check(origin in ('owner-report','provider')),
 observed_at timestamptz not null, order_day date not null, proof text not null,
 primary key(subject,ref)
);
alter table marketplace116a.vanguard_promotion enable row level security;
revoke all on marketplace116a.vanguard_promotion from public,anon,authenticated,service_role;
create table marketplace116a.vanguard_history_revision (
 order_id uuid primary key, before_record jsonb not null, after_record jsonb not null,
 correction_reason text not null, corrected_at timestamptz not null default clock_timestamp()
);
alter table marketplace116a.vanguard_history_revision enable row level security;
revoke all on marketplace116a.vanguard_history_revision from public,anon,authenticated,service_role;

-- Accept strictly Boolean promotion evidence only from an enabled, leased,
-- production order-reader and its already-consented seller. No order mutation.
create function public.marketplace116a_vanguard_promotions(p_job uuid,p_subject text,p_rows jsonb)
returns integer language plpgsql security definer set search_path to '' set statement_timeout to '8s' as $$
declare n int;
begin
 if not exists(select from marketplace116a.jobs j join marketplace116.automation a on a.operation=j.operation and a.enabled
    where j.id=p_job and j.operation='Order retrieval' and j.status='running' and j.lease_until>clock_timestamp())
   or not exists(select from marketplace116.connection c where c.env='production' and c.subject=p_subject and c.expires_at>clock_timestamp())
   or not marketplace116a.privacy_scope_ready() then raise exception 'Current leased seller read required' using errcode='42501'; end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)>500 then raise exception 'Invalid promotion evidence';end if;
 if exists(select from jsonb_array_elements(p_rows) x where x->>'ref' !~ '^[0-9]{2}-[0-9]{5}-[0-9]{5}$' or x->>'ref' is null
  or jsonb_typeof(x->'organic') is distinct from 'boolean' or coalesce(x->>'day','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
  or (select count(distinct x->>'ref') from jsonb_array_elements(p_rows) x)<>jsonb_array_length(p_rows)
 then raise exception 'Invalid promotion identity';end if;
 insert into marketplace116a.vanguard_promotion(subject,ref,organic,origin,observed_at,order_day,proof)
 select p_subject,x->>'ref',(x->>'organic')::boolean,'provider',clock_timestamp(),(x->>'day')::date,
  'Explicit eBay Fulfilment line promotion flags'
 from jsonb_array_elements(p_rows) x
 where (x->>'day')::date between current_date-90 and current_date
 on conflict(subject,ref) do update set organic=excluded.organic,origin=excluded.origin,observed_at=excluded.observed_at,
  order_day=excluded.order_day,proof=excluded.proof
 where marketplace116a.vanguard_promotion.order_day=excluded.order_day
 and (marketplace116a.vanguard_promotion.origin='provider' or not excluded.organic);
 get diagnostics n=row_count;return n;
end $$;
revoke all on function public.marketplace116a_vanguard_promotions(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.marketplace116a_vanguard_promotions(uuid,text,jsonb) to service_role;

-- The exact sole existing signed transaction fee must match the retained sale.
-- No ad debit, credit, additional fee, refund or conflicting identity can be
-- extrapolated to a zero. Report evidence is specific to the exact order/date.
create function marketplace116a.vanguard_zero_document(p_doc jsonb,p_ref text,p_sale jsonb,p_origin text)
returns jsonb language plpgsql immutable set search_path to '' as $$
declare f jsonb; source text;
begin
 if p_origin not in ('owner-report','provider') or p_ref !~ '^[0-9]{2}-[0-9]{5}-[0-9]{5}$'
 or p_doc->'feesComplete' is distinct from 'false'::jsonb
 or jsonb_typeof(p_doc->'fees') is distinct from 'array' or jsonb_array_length(p_doc->'fees')<>1 then return null;end if;
 f:=p_doc->'fees'->0;
 if (f->>'category'='marketplace' and f->>'direction'='charge' and f->>'state'='confirmed'
 and f->>'method'='fixed' and f->'includes'='[]'::jsonb
 and f->>'actualMinor'=p_sale->>'amount' and f->>'source'='Signed eBay Finances evidence · '||(p_sale->>'id')
 and p_sale->>'id'=p_ref and p_sale->>'kind'='SALE' and p_sale->>'direction'='CREDIT' and p_sale->>'type'='Transaction fees') is not true then return null;end if;
 source:=case when p_origin='owner-report' then 'Admin verified zero fee against: eBay orders and transaction exports 2026-12-01 / ' else 'Provider verified zero fee against: eBay Fulfilment non-promoted lines / ' end||p_ref;
 return jsonb_set(jsonb_set(p_doc,'{fees}',(p_doc->'fees')||jsonb_build_array(jsonb_build_object(
 'id','vanguard-organic-zero','category','advertising','direction','charge','method','fixed','state','confirmed',
 'actualMinor',0,'amountMinor',null,'source',source,'includes','[]'::jsonb,'base','seller_gross','baseMinor',null,'percentage','','chargeReference','')),false),
 '{feesComplete}',to_jsonb(p_origin='owner-report'),false);
end $$;
revoke all on function marketplace116a.vanguard_zero_document(jsonb,text,jsonb,text) from public,anon,authenticated,service_role;

-- The active authorised reconciliation job calls this read-only plan and saves
-- through the unchanged COMMAND financial revision and request ledger.
create function marketplace116a.vanguard_evidence_plan(p_clock timestamptz,p_order uuid default null)
returns table(order_id uuid,revision bigint,basis text,document jsonb)
language plpgsql stable set search_path to '' as $$
declare o record; candidate jsonb; sale jsonb; replacement jsonb; ev jsonb;
begin
 if not marketplace116a.privacy_scope_ready() then return;end if;
 for o in
 select a.id,a.external_reference,a.order_date,f.revision rev,f.order_basis_hash bas,f.document prior,c.subject,
  p.organic,p.origin,p.observed_at,p.order_day,r.before_record,r.after_record
 from public.orders a join public.order_financial_records f on f.order_id=a.id
 join marketplace116.connection c on c.env='production' and c.expires_at>p_clock
 left join marketplace116a.vanguard_promotion p on p.subject=c.subject and p.ref=a.external_reference
 left join marketplace116a.vanguard_history_revision r on r.order_id=a.id
 where (p_order is null or p_order=a.id) and a.sales_channel='EBAY' and a.currency='GBP' and a.payment_status='paid'
 and a.refunded_pence=0 and a.status<>'cancelled' and f.document->>'currency'='GBP'
 and f.order_basis_hash=public.command63_finance_basis(a) and marketplace116a.privacy_order_clear(a.id)
 and not exists(select from marketplace116a.order_archive x where x.order_id=a.id)
 and not exists(select from watchtower_b.test_orders t where t.order_id=a.id)
 and not exists(select from public.orders x where x.id<>a.id and x.sales_channel='EBAY' and x.external_reference=a.external_reference)
 and (p.ref is not null or r.order_id is not null)
 order by a.order_date,a.id
 loop
  candidate:=o.prior;
  if o.organic and o.order_day=o.order_date
   and (o.origin='owner-report' or (o.origin='provider' and o.order_day<=p_clock::date-2 and exists(
    select from marketplace116.link l where l.order_id=o.id and l.env='production' and l.subject=o.subject and l.ref=o.external_reference)))
   and not exists(select from marketplace116.financial_evidence e where e.env='production' and e.subject=o.subject
       and e.source->>'ref'=o.external_reference and (e.attribution_state='conflict' or e.source->>'kind' not in ('SALE','SHIPPING_LABEL') or marketplace116.d4_is_ad(e.source)))
   and (select count(*) from marketplace116.financial_evidence e where e.env='production' and e.subject=o.subject
       and e.source->>'ref'=o.external_reference and e.source->>'kind'='SALE')=1
  then
   select e.source into sale from marketplace116.financial_evidence e where e.env='production' and e.subject=o.subject
    and e.source->>'ref'=o.external_reference and e.source->>'kind'='SALE' and e.transaction_id=e.source->>'id'
    and e.attribution_state in ('legacy','verified') and (o.origin='owner-report' or e.source->>'status' in ('PAYOUT','FUNDS_AVAILABLE_FOR_PAYOUT','COMPLETED'));
   replacement:=marketplace116a.vanguard_zero_document(candidate,o.external_reference,sale,o.origin);
   if replacement is not null then candidate:=replacement;end if;
  end if;
  -- If later signed evidence contradicts our automated zero, replace it only
  -- through the original narrow signed-debit planner. Otherwise hold for review.
  if exists(select from marketplace116.link l where l.order_id=o.id and l.env='production' and l.subject=o.subject and l.ref=o.external_reference)
   and exists(select from jsonb_array_elements(candidate->'fees') f where f->>'id'='vanguard-organic-zero' and f->>'actualMinor'='0')
  then
   replacement:=marketplace116a.autonomy_ad_document(p_clock,o.subject,o.external_reference,
    jsonb_set(jsonb_set(candidate,'{fees}',(select jsonb_agg(f) from jsonb_array_elements(candidate->'fees') f where f->>'id'<>'vanguard-organic-zero'),false),'{feesComplete}','false',false));
   if replacement is not null then candidate:=replacement;end if;
  end if;
  if o.after_record is not null and candidate#>>'{costs,packaging,minor}'=o.before_record->>'packaging_minor'
     and candidate#>>'{costs,packaging,state}'=o.before_record->>'cost_state'
     and candidate#>>'{costs,packaging,source}'='QUARTERMASTER historical packaging '||o.id
     and candidate#>>'{costs,shipping,minor}'=o.after_record->>'postage_minor'
     and exists(select from quartermaster79.historical_packaging h where h.order_id=o.id and to_jsonb(h)=o.after_record) then
   ev:=public.command63_financial_evidence(o.id);
   if ev->>'orderBasisHash'=o.bas and ev->'fulfilmentIssues'='[]' and ev#>>'{packaging,minor}'=o.after_record->>'packaging_minor'
     and ev#>>'{packaging,state}'=o.after_record->>'cost_state' then candidate:=jsonb_set(candidate,'{costs,packaging}',ev->'packaging',false);end if;
  end if;
  if candidate is distinct from o.prior then order_id:=o.id;revision:=o.rev;basis:=o.bas;document:=candidate;return next;end if;
 end loop;
end $$;
revoke all on function marketplace116a.vanguard_evidence_plan(timestamptz,uuid) from public,anon,authenticated,service_role;

-- An API proof is provisional (not a claim of complete fee/settlement
-- coverage). The calculated copy may include its proven zero, keeping the
-- stored flags unchanged and the contribution visibly estimated.
create function marketplace116a.vanguard_provider_pair(p_order uuid,p_doc jsonb)
returns boolean language sql stable set search_path to '' as $$
 select exists(
  select from public.orders o join marketplace116.link l on l.order_id=o.id and l.env='production' and l.ref=o.external_reference
   join marketplace116a.vanguard_promotion p on p.subject=l.subject and p.ref=l.ref and p.origin='provider' and p.organic and p.order_day=o.order_date
   join marketplace116.financial_evidence e on e.env=l.env and e.subject=l.subject and e.source->>'ref'=l.ref
   join marketplace116.connection c on c.env=l.env and c.subject=l.subject and c.expires_at>now()
   where o.id=p_order and o.payment_status='paid' and o.status<>'cancelled' and o.refunded_pence=0
   and o.order_date<=current_date-2 and marketplace116a.privacy_order_clear(o.id)
   and e.source->>'kind'='SALE' and e.transaction_id=e.source->>'id' and e.attribution_state in ('legacy','verified')
   and e.source->>'status' in ('PAYOUT','FUNDS_AVAILABLE_FOR_PAYOUT','COMPLETED')
   and not exists(select from marketplace116.financial_evidence k where k.env=l.env and k.subject=l.subject and k.source->>'ref'=l.ref
    and (k.attribution_state='conflict' or k.source->>'kind' not in ('SALE','SHIPPING_LABEL') or marketplace116.d4_is_ad(k.source)))
   and (select count(*) from marketplace116.financial_evidence k where k.env=l.env and k.subject=l.subject and k.source->>'ref'=l.ref and k.source->>'kind'='SALE')=1
   and jsonb_array_length(p_doc->'fees')=2 and p_doc->'feesComplete'='false'::jsonb
   and marketplace116a.vanguard_zero_document(jsonb_set(p_doc,'{fees}',(select jsonb_agg(f) from jsonb_array_elements(p_doc->'fees') f where f->>'id'<>'vanguard-organic-zero'),false),l.ref,e.source,'provider')=p_doc
 );
$$;
revoke all on function marketplace116a.vanguard_provider_pair(uuid,jsonb) from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.quartermaster116b_history(p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '12s'
AS $function$
declare
 access jsonb:=public.quartermaster84d_access();
 member uuid;
 ids uuid[];
 selected uuid;
 order_row public.orders%rowtype;
 history quartermaster79.historical_packaging%rowtype;
 old_request quartermaster79.historical_requests%rowtype;
 receipt quartermaster79.purchase%rowtype; needed integer; take_qty integer; pool_units bigint;
 material quartermaster79.material%rowtype;
 request_id uuid;
 treatment text;
 evidence text;
 price bigint;
 postage bigint;
 finance jsonb;
 skips jsonb:='[]';
 rows jsonb:='[]';
 materials jsonb:='[]';
 item record;
 available bigint;
 allocated bigint;
 estimate bigint:=0;
 estimated boolean:=true;
 explicit_price bigint;
 completed_pack quartermaster79.packing%rowtype;
 eligible_count integer;
 preview jsonb;
 payload jsonb;
 mode text;
begin
 if access->>'mode'='disabled' or ((access->>'packing')::boolean or (access->>'finance')::boolean) is not true then
  raise exception 'Workshop access required' using errcode='42501';
 end if;
 if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>24000 then
  raise exception 'Invalid historical packing request' using errcode='22023';
 end if;
 if p_action='route' then
  select * into order_row from public.orders where id=(p_data->>'order')::uuid;
  mode:=quartermaster79.history_route(order_row);
  select * into history from quartermaster79.historical_packaging where order_id=order_row.id;
  if mode='recorded' then
   select * into completed_pack from quartermaster79.packing where order_id=order_row.id and state='packed';
  end if;
  return jsonb_build_object('route',mode,'reference',order_row.reference,
    'recorded',case when mode='recorded' then jsonb_build_object('sku',completed_pack.sku,'minor',completed_pack.actual_material_minor) end,
    'history',
    case when history.order_id is not null then to_jsonb(history)-'actor' end);
 end if;
 if p_action='catalogue' then
  return jsonb_build_object('materials',(select coalesce(jsonb_agg(to_jsonb(m)),'[]')
   from (select m.sku,m.title,greatest(0,least(m.quantity,p.units)-
    (select count(*) from quartermaster79.packing k where k.sku=m.sku and k.state='reserved')) as available
    from quartermaster79.material m cross join lateral quartermaster79.pool(m.sku) p order by m.title limit 80) m),
   'batches','[]'::jsonb);
 end if;
 if p_action='list' then
  return (select coalesce(jsonb_agg(to_jsonb(result)),'[]') from (
   select o.id,o.reference,o.sales_channel as channel,o.order_date as date,
     h.cost_state as "costState",h.stock_treatment as "stockTreatment"
   from public.orders o left join quartermaster79.historical_packaging h on h.order_id=o.id
   where o.status in ('completed','dispatched','shipped') and quartermaster79.history_route(o)='historical'
   and (coalesce(p_data->>'channel','')='' or o.sales_channel=p_data->>'channel')
   and (coalesce(p_data->>'search','')='' or strpos(lower(o.reference),lower(left(p_data->>'search',100)))>0
     or strpos(lower(coalesce(o.external_reference,'')),lower(left(p_data->>'search',100)))>0
     or exists(select 1 from jsonb_array_elements(o.items) i
       where strpos(lower(coalesce(i->>'name','')||' '||coalesce(i->>'sku','')||' '||coalesce(i->>'productId','')),
         lower(left(p_data->>'search',100)))>0))
   order by o.order_date desc nulls last,o.id limit 50
   offset case when coalesce(p_data->>'page','')~'^[0-9]{1,3}$' then (p_data->>'page')::int*50 else 0 end
  ) result);
 end if;

 if p_action is null or p_action not in ('preview','apply') then
  raise exception 'Unknown historical packing operation' using errcode='22023';
 end if;
 member:=quartermaster84w.actor('pack');
 if p_action='apply' then perform quartermaster84w.check_mode(false); end if;
 if jsonb_typeof(p_data->'orders') is distinct from 'array'
  or jsonb_array_length(p_data->'orders') not between 1 and 50
  or jsonb_typeof(p_data->'materials') is distinct from 'array'
  or jsonb_array_length(p_data->'materials') not between 0 and 10 then
  raise exception 'Select one to fifty orders and up to ten materials' using errcode='22023';
 end if;
 select array_agg(distinct entry::uuid order by entry::uuid) into ids from jsonb_array_elements_text(p_data->'orders') entry;
 if cardinality(ids) is distinct from jsonb_array_length(p_data->'orders') or array_position(ids,null) is not null then
  raise exception 'Duplicate or missing orders' using errcode='22023';
 end if;
 treatment:=p_data->>'stock';
 evidence:=btrim(p_data->>'evidence');
 if treatment is null or treatment not in ('accounted','adjust','review')
  or evidence is null or length(evidence) not between 3 and 500
  or (p_data->>'verifiedMinor' is not null and (p_data->>'verifiedMinor') !~ '^[0-9]{1,7}$')
  or (p_data->>'postageMinor' is not null and (p_data->>'postageMinor') !~ '^[0-9]{1,7}$') then
  raise exception 'Select the stock treatment and record supporting evidence' using errcode='22023';
 end if;
 explicit_price:=(p_data->>'verifiedMinor')::bigint;
 postage:=(p_data->>'postageMinor')::bigint;
 if (postage is not null or explicit_price is not null) and cardinality(ids)<>1 then
  raise exception 'Enter verified amounts on the individual order' using errcode='22023';
 end if;
 if postage is not null then perform quartermaster84w.actor('postage'); end if;
 if jsonb_array_length(p_data->'materials')=0 and (postage is null and explicit_price is null or treatment='adjust') then
  raise exception 'Select packaging materials or record evidenced expenditure' using errcode='22023';
 end if;
 if exists(select 1 from jsonb_array_elements(p_data->'materials') m
   where nullif(m->>'sku','') is null or coalesce(m->>'quantity','') !~ '^[1-9][0-9]{0,2}$'
     )
   or (select count(distinct m->>'sku') from jsonb_array_elements(p_data->'materials') m)<>jsonb_array_length(p_data->'materials') then
  raise exception 'Enter a quantity and distinct material on each line.' using errcode='22023';
 end if;
 payload:=p_data-'request'-'preview';
 if p_action='apply' then
  request_id:=(p_data->>'request')::uuid;
  if request_id is null then raise exception 'Missing request ID' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(request_id::text,116));
  select * into old_request from quartermaster79.historical_requests where id=request_id;
  if found then
   if (old_request.actor,old_request.payload) is distinct from (member,payload) then
    raise exception 'Request already used for a different assignment' using errcode='23505';
   end if;
   return old_request.result;
  end if;
  perform 1 from public.orders where id=any(ids) order by id for update;
 end if;
 foreach selected in array ids loop
  select * into order_row from public.orders where id=selected;
  if quartermaster79.history_route(order_row)<>'historical' then
   skips:=skips||jsonb_build_object('id',selected,'reference',order_row.reference,'reason','Existing packing or order is not eligible for historical assignment');
   continue;
  end if;
  select document into finance from public.order_financial_records where order_id=selected;
  if exists(select 1 from quartermaster79.historical_packaging where order_id=selected)
    or finance->>'fulfilmentSnapshot' is not null
    or (coalesce(finance#>>'{costs,packaging,state}','unknown')<>'unknown' and (jsonb_array_length(p_data->'materials')>0 or explicit_price is not null))
    or (postage is not null and (coalesce(finance#>>'{costs,shipping,state}','unknown')<>'unknown'
      or exists(select 1 from quartermaster79.postage_evidence where order_id=selected))) then
   skips:=skips||jsonb_build_object('id',selected,'reference',order_row.reference,'reason','Existing packing or protected financial evidence');
   continue;
  end if;
  rows:=rows||jsonb_build_object('id',selected,'reference',order_row.reference);
 end loop;
 eligible_count:=jsonb_array_length(rows);
 for item in select m->>'sku' sku,(m->>'quantity')::int qty
    from jsonb_array_elements(p_data->'materials') m order by m->>'sku' loop
  if p_action='apply' and treatment='adjust' then
   select * into material from quartermaster79.material where sku=item.sku for update;
  else
   select * into material from quartermaster79.material where sku=item.sku;
  end if;
  if not found then raise exception 'Unknown packaging material' using errcode='22023'; end if;
  if treatment='adjust' and p_action='apply' then
   perform 1 from quartermaster79.purchase p where p.sku=item.sku and p.remaining>0 order by p.received_at,p.id for update;
  end if;
  select p.units,round(p.value_minor*item.qty/nullif(p.units,0)) into pool_units,allocated from quartermaster79.pool(item.sku) p;
  if treatment='adjust' then
   available:=least(pool_units,material.quantity-(select count(*) from quartermaster79.packing k where k.sku=item.sku and k.state='reserved'));
   if available<item.qty*eligible_count then
    raise exception 'Insufficient unreserved stock for the selected orders' using errcode='23514';
   end if;
  end if;
  estimate:=estimate+coalesce(allocated,0);
  estimated:=estimated and allocated is not null;
  materials:=materials||jsonb_build_object('sku',item.sku,'title',material.title,'quantity',item.qty,
     'basis','pooled','estimateMinor',allocated,
     'adjustment',case when treatment='adjust' then -item.qty*eligible_count else 0 end);
 end loop;
 if explicit_price=0 and p_data->'verifiedZero' is distinct from 'true'::jsonb then
  raise exception 'Leave packaging blank for the estimate, or explicitly confirm evidenced zero packaging' using errcode='22023';
 end if;
 if postage=0 and p_data->'postageZero' is distinct from 'true'::jsonb then
  raise exception 'Leave postage blank if unknown, or explicitly confirm evidenced zero postage' using errcode='22023';
 end if;
 price:=coalesce(explicit_price,case when estimated and jsonb_array_length(materials)>0 then estimate end);
 preview:=jsonb_build_object('orders',rows,'skipped',skips,'materials',materials,'packagingMinor',price,
    'costState',case when explicit_price is not null then 'confirmed' when price is not null then 'estimated' else 'unknown' end,
    'stock',treatment,'postageMinor',postage);
 if p_action='preview' then return preview; end if;
 if preview is distinct from p_data->'preview' then
  raise exception 'The packing preview has changed. Review a new preview.' using errcode='40001';
 end if;
 for order_row in select o.* from jsonb_array_elements(rows) j join public.orders o on o.id=(j->>'id')::uuid order by o.id loop
  if treatment='adjust' then
   for item in select j->>'sku' sku,(j->>'quantity')::int qty from jsonb_array_elements(materials) j order by j->>'sku' loop
    needed:=item.qty;
    for receipt in select p.* from quartermaster79.purchase p where p.sku=item.sku and p.remaining>0 order by p.received_at,p.id for update loop
     take_qty:=least(needed,receipt.remaining);
     update quartermaster79.purchase set remaining=remaining-take_qty where id=receipt.id;
     update quartermaster79.material set quantity=quantity-take_qty where sku=item.sku returning quantity into available;
     insert into quartermaster79.movement(sku,quantity_delta,resulting,kind,purchase_id,order_id)
       values(item.sku,-take_qty,available,'historical_adjustment',receipt.id,order_row.id);
     needed:=needed-take_qty;
     exit when needed=0;
    end loop;
    if needed<>0 then raise exception 'Insufficient unreserved stock for the selected orders' using errcode='23514'; end if;
   end loop;
  end if;
  insert into quartermaster79.historical_packaging(order_id,materials,packaging_minor,cost_state,stock_treatment,postage_minor,evidence,actor)
    values(order_row.id,materials,price,preview->>'costState',treatment,postage,evidence,member);
 end loop;
 preview:=preview||jsonb_build_object('applied',eligible_count);
 insert into quartermaster79.historical_requests values(request_id,member,payload,preview);
 return preview;
end
$function$
;

CREATE OR REPLACE FUNCTION marketplace116a.autonomy_finance_document_plan(p_clock timestamp with time zone, p_order uuid DEFAULT NULL::uuid)
 RETURNS TABLE(order_id uuid, revision bigint, basis text, document jsonb)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE o record; ev jsonb; candidate jsonb; count_out int:=0; vanguard_ids uuid[]:='{}';
BEGIN
 IF NOT marketplace116a.privacy_scope_ready() THEN RETURN; END IF;
 FOR o IN SELECT * FROM marketplace116a.vanguard_evidence_plan(p_clock,p_order) LIMIT 10 LOOP
  order_id:=o.order_id;revision:=o.revision;basis:=o.basis;document:=o.document;
  vanguard_ids:=array_append(vanguard_ids,order_id);RETURN NEXT;count_out:=count_out+1;
  IF count_out>=10 THEN RETURN;END IF;
 END LOOP;
 FOR o IN
  SELECT a.id,f.revision AS rev,f.order_basis_hash AS bas,f.document AS prior,fee.document AS fee_document, ad.doc AS ad_document
  FROM public.orders a JOIN public.order_financial_records f ON f.order_id=a.id
  JOIN marketplace116.link l ON l.order_id=a.id AND l.env='production' AND l.ref=a.external_reference
  JOIN marketplace116.connection c ON c.env=l.env AND c.subject=l.subject AND c.expires_at>p_clock
  LEFT JOIN marketplace116a.autonomy_fee_plan(p_clock) fee ON fee.order_id=a.id AND fee.revision=f.revision AND fee.basis=f.order_basis_hash
  LEFT JOIN LATERAL (select marketplace116a.autonomy_ad_document(p_clock,c.subject,l.ref,
      coalesce(fee.document,f.document)) as doc offset 0) ad on true
  WHERE (p_order IS NULL OR a.id=p_order) AND NOT(a.id=any(vanguard_ids)) AND a.sales_channel='EBAY' AND a.currency='GBP' AND a.payment_status='paid' AND coalesce(a.refunded_pence,0)=0
   AND f.document->>'currency'='GBP' AND f.order_basis_hash=public.command63_finance_basis(a)
   AND NOT EXISTS(SELECT 1 FROM marketplace116a.order_archive x WHERE x.order_id=a.id)
   AND NOT EXISTS(SELECT 1 FROM watchtower_b.test_orders t WHERE t.order_id=a.id)
   AND marketplace116a.privacy_order_clear(a.id)
   AND a.status<>'cancelled'
   AND NOT EXISTS(SELECT FROM marketplace116.financial_evidence e WHERE e.env=l.env AND e.subject=l.subject
    AND e.source->>'ref'=l.ref AND (e.attribution_state='conflict' OR e.source->>'kind'='REFUND'
      OR (marketplace116.d4_is_ad(e.source) AND e.source->>'direction'='CREDIT')))
   AND (ad.doc IS NOT NULL OR fee.order_id IS NOT NULL OR EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(f.document->'lines')='array' THEN f.document->'lines' ELSE '[]'::jsonb END) x WHERE x->>'costState'='unknown')
    OR f.document#>>'{costs,shipping,state}'='unknown' OR f.document#>>'{costs,packaging,state}'='unknown')
  ORDER BY (fee.order_id IS NOT NULL OR ad.doc IS NOT NULL) DESC,a.order_date NULLS LAST,a.id LIMIT 100
 LOOP
  candidate:=coalesce(o.ad_document,o.fee_document,o.prior);
  BEGIN
   ev:=public.command63_financial_evidence(o.id);
   IF ev->>'orderBasisHash'=o.bas THEN candidate:=marketplace116a.autonomy_cost_document(candidate,ev);END IF;
  EXCEPTION WHEN OTHERS THEN
   -- Preserve the narrow proven fee plan even when optional cost evidence is unavailable.
   candidate:=coalesce(o.ad_document,o.fee_document,o.prior);
  END;
  IF candidate IS DISTINCT FROM o.prior THEN
   order_id:=o.id;revision:=o.rev;basis:=o.bas;document:=candidate;RETURN NEXT;count_out:=count_out+1;
   IF count_out>=10 THEN RETURN;END IF;
  END IF;
 END LOOP;
END $function$
;

CREATE OR REPLACE FUNCTION marketplace116a.autonomy_cost_document(p_document jsonb, p_evidence jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
DECLARE doc jsonb:=p_document; line jsonb; key text; selected jsonb; w jsonb; e jsonb; count_w int; count_e int; i int:=0; value numeric; state text; source text;
BEGIN
 IF jsonb_typeof(doc->'lines') IS DISTINCT FROM 'array' OR jsonb_array_length(doc->'lines') NOT BETWEEN 1 AND 10 OR jsonb_typeof(p_evidence) IS DISTINCT FROM 'object' THEN RETURN doc;END IF;
 FOR line IN SELECT x FROM jsonb_array_elements(doc->'lines') x LOOP
  IF line->>'costState'='unknown' AND line->>'unitCostMicro' IS NULL AND line->>'id'='line-'||i::text AND (line->'costProvenance' IS NULL OR line->'costProvenance'='null'::jsonb) THEN
   SELECT count(*),min(x::text)::jsonb INTO count_w,w FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_evidence->'weighted')='array' THEN p_evidence->'weighted' ELSE '[]'::jsonb END) x
    WHERE x->>'line_index'=i::text AND x->>'component_id'=line->>'productId' AND x->>'quantity'=line->>'quantity';
   SELECT count(*),min(x::text)::jsonb INTO count_e,e FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_evidence->'estimate')='array' THEN p_evidence->'estimate' ELSE '[]'::jsonb END) x
    WHERE x->>'line_index'=i::text AND x->>'component_id'=line->>'productId' AND x->>'quantity'=line->>'quantity';
   value:=NULL;state:=NULL;source:=NULL;
   IF count_w=1 AND jsonb_typeof(w->'unit_micro')='number' AND w->>'unit_micro'~'^[0-9]{1,13}$' THEN
    value:=(w->>'unit_micro')::numeric;state:='confirmed';source:='IRONCLAD frozen order acquisition evidence';
   ELSIF count_w=0 AND count_e=1 AND e->>'coverage'='full' AND jsonb_typeof(e->'unit_micro')='number' AND e->>'unit_micro'~'^[0-9]{1,13}$' THEN
    value:=(e->>'unit_micro')::numeric;state:='estimated';source:='IRONCLAD current weighted-average estimate; sale-time evidence unavailable';
   END IF;
   IF value BETWEEN 0 AND 1000000000000 THEN
    doc:=jsonb_set(doc,ARRAY['lines',i::text],line||jsonb_build_object('unitCostMicro',value,'costState',state,'costSource',source),false);
   END IF;
  END IF;
  i:=i+1;
 END LOOP;
 IF p_evidence->'fulfilmentIssues'='[]'::jsonb THEN
  FOREACH key IN ARRAY ARRAY['packaging','shipping'] LOOP
   selected:=p_evidence->key;
   IF doc#>>ARRAY['costs',key,'state']='unknown' AND doc#>>ARRAY['costs',key,'minor'] IS NULL AND (selected->>'state'='confirmed' OR (key='packaging' AND selected->>'state'='estimated' AND selected->>'source' LIKE 'QUARTERMASTER historical packaging %'))
    AND jsonb_typeof(selected->'minor')='number' AND selected->>'minor'~'^[0-9]{1,10}$'
    AND (key='packaging' AND selected->>'source' LIKE 'QUARTERMASTER packing %' OR key='packaging' AND selected->>'source' LIKE 'QUARTERMASTER historical packaging %'
     OR key='shipping' AND selected->>'source' LIKE 'QUARTERMASTER postage %' OR key='shipping' AND selected->>'source' LIKE 'QUARTERMASTER historical postage %')
   THEN doc:=jsonb_set(doc,ARRAY['costs',key],selected,false);END IF;
  END LOOP;
 END IF;
 RETURN doc;
END $function$
;

CREATE OR REPLACE FUNCTION marketplace116.d4c_ad_preview(p_order uuid, p_document jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare o public.orders%rowtype; linked marketplace116.link%rowtype; fee jsonb; source text; tx text; ids text[];
 seen text[]:='{}'; e marketplace116.financial_evidence%rowtype; amount bigint; total bigint:=0;
 n int:=0; checked int:=0; reasons text[]:='{}'; detail jsonb:='[]'; reason text; credit_count bigint:=0; credit_linked bigint:=0; credit_minor bigint; credit_unresolved bigint:=0; 
begin
 select * into strict o from public.orders where id=p_order;
 select l.* into linked from marketplace116.link l join marketplace116.connection c on c.env=l.env and c.subject=l.subject
 where l.order_id=p_order and l.env='production' and l.ref=o.external_reference and c.expires_at>now();
 -- Credit observations are evidence for review, never a net fee or implied reversal.
 -- Retained canonical rows are unique by transaction identity. Billing rows cannot establish signed credit identity.
 if linked.order_id is not null then
  select count(*),count(*) filter(where evidence.attribution_state='verified' and evidence.source->>'kind'='NON_SALE_CHARGE'
   and evidence.source->>'type'='Ad fee' and evidence.source->>'feeType' in ('AD_FEE','PROMOTED_LISTING_FEE','PROMOTED_LISTINGS_FEE')
   and evidence.source->>'id'=evidence.transaction_id and coalesce(evidence.source->>'amount','')~'^[1-9][0-9]{0,11}$'),
   sum(case when evidence.attribution_state='verified' and evidence.source->>'kind'='NON_SALE_CHARGE'
   and evidence.source->>'type'='Ad fee' and evidence.source->>'feeType' in ('AD_FEE','PROMOTED_LISTING_FEE','PROMOTED_LISTINGS_FEE')
   and evidence.source->>'id'=evidence.transaction_id and coalesce(evidence.source->>'amount','')~'^[1-9][0-9]{0,11}$' then (evidence.source->>'amount')::bigint end)
   into credit_count,credit_linked,credit_minor
   from marketplace116.financial_evidence evidence where env='production' and subject=linked.subject
    and evidence.source->>'ref'=linked.ref and marketplace116.d4_is_ad(evidence.source) and evidence.source->>'direction'='CREDIT';
  credit_unresolved:=credit_count-credit_linked;
 end if;
 for fee in select value from jsonb_array_elements(coalesce(p_document->'fees','[]'::jsonb))
 where (value->>'category'='advertising' or (value->'includes')?'advertising')
   and value->>'source' like 'Signed eBay%' loop
  n:=n+1;source:=fee->>'source';amount:=0;reason:=null;
  if linked.order_id is null then reason:='seller-link-missing';
  elsif source not like 'Signed eBay Finances evidence · %' then reason:='source-identity-missing';
  elsif fee->>'category' is distinct from 'advertising' or coalesce(jsonb_array_length(fee->'includes'),0)<>0 or fee->>'state' is distinct from 'confirmed'
    or fee->>'direction' is distinct from 'charge' or coalesce(fee->>'actualMinor','')!~'^[0-9]{1,12}$' or fee->>'actualMinor'='0'
    then reason:='amount-or-category-unresolved';
  else
   ids:=array(select trim(x) from regexp_split_to_table(substring(source from length('Signed eBay Finances evidence · ')+1),',') x);
   if cardinality(ids) not between 1 and 50 or cardinality(ids)<>(select count(distinct x) from unnest(ids) x) then reason:='duplicate-or-bounded-identity';
   else
    foreach tx in array ids loop
     if tx!~'^[A-Za-z0-9_-]{1,120}$' or tx=any(seen) then reason:='duplicate-or-invalid-identity';exit;end if;
     seen:=array_append(seen,tx);
     select * into e from marketplace116.financial_evidence where env='production' and subject=linked.subject and transaction_id=tx;
     if not found then reason:='source-not-retained';exit;end if;
     if e.attribution_state='conflict' then reason:='source-conflict';exit;end if;
     if e.attribution_state<>'verified' or e.source->>'ref' is distinct from linked.ref then reason:='attribution-unverified';exit;end if;
     if e.source->>'id' is distinct from tx or e.source->>'kind' is distinct from 'NON_SALE_CHARGE'
       or not marketplace116.d4_is_ad(e.source) or e.source->>'type'='Ad fee (billing)'
       or e.source->>'direction' is distinct from 'DEBIT' or coalesce(e.source->>'amount','')!~'^[0-9]{1,12}$'
       then reason:='source-amount-or-direction-unresolved';exit;end if;
     -- Do not certify the same transaction cited by another saved fee/order.
     if exists(select 1 from public.order_financial_records f cross join lateral jsonb_array_elements(f.document->'fees') other
      where f.order_id<>p_order and other->>'source' like 'Signed eBay Finances evidence · %'
      and tx=any(array(select trim(z) from regexp_split_to_table(substring(other->>'source' from length('Signed eBay Finances evidence · ')+1),',') z)))
      then reason:='source-reused';exit;end if;
     amount:=amount+(e.source->>'amount')::bigint;
    end loop;
    if reason is null and amount<>(fee->>'actualMinor')::bigint then reason:='saved-amount-mismatch';end if;
   end if;
  end if;
  if reason is null then checked:=checked+1;total:=total+amount;else reasons:=array_append(reasons,reason);end if;
  detail:=detail||jsonb_build_array(jsonb_build_object('feeId',fee->>'id','status',coalesce(reason,'linked-amount'),'linkedMinor',case when reason is null then amount end));
 end loop;
 if exists(select from jsonb_array_elements(p_document->'fees') f where f->>'category'='advertising' and f->>'actualMinor'='0' and f->>'state'='confirmed') and exists(
  select from marketplace116.financial_evidence vanguard_evidence join marketplace116.connection c on c.env=vanguard_evidence.env and c.subject=vanguard_evidence.subject
  where vanguard_evidence.env='production' and c.expires_at>now() and vanguard_evidence.source->>'ref'=o.external_reference and marketplace116.d4_is_ad(vanguard_evidence.source)
 ) then reasons:=array_append(reasons,'source-conflict');end if;
 if credit_count>0 then reasons:=array_append(reasons,'credit-relationship-and-completeness-unverified');end if;
 return jsonb_build_object('status',case when cardinality(reasons)>0 then 'review' when n=0 then 'not-applicable' when checked=n then 'linked-amount' else 'review' end,
 'signedFees',n,'linkedFees',checked,'linkedMinor',case when checked>0 then total end,'completeCoverage',false,'reasons',to_jsonb(reasons),'fees',detail,
 'creditEvidence',jsonb_build_object('observations',credit_count,'linkedObservations',credit_linked,'unresolvedObservations',credit_unresolved,'observedCreditMinor',credit_minor,'netFeeMinor',null,'completeCoverage',false));
end $function$
;

CREATE OR REPLACE FUNCTION eclipse_finance.nexus_b1_row(o orders)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
 f public.order_financial_records%rowtype;
 basis text:=public.command63_finance_basis(o);
 classified boolean:=exists(select from watchtower_b.test_orders where order_id=o.id);
 archived boolean:=exists(select from marketplace116a.order_archive where order_id=o.id);
 paired boolean:=false; result jsonb; doc jsonb; calc jsonb; ad_policy text; problems text[]:='{}'; idx int:=0;
 item jsonb; ln jsonb; exact jsonb; frozen jsonb; estimates jsonb; pick jsonb;
 micro numeric; quantity int; pid text; sku text; provenance text; confirmed boolean;
 material boolean; aggregate_trace boolean; material_minor numeric;
 material_total numeric; required_fee text; fee_gaps text[]:='{}'; restricted boolean; traces jsonb:='[]'; a jsonb; key text;
 pack quartermaster79.packing%rowtype; post quartermaster79.postage_evidence%rowtype;
 hist quartermaster79.historical_packaging%rowtype; src jsonb; costs jsonb:='{}';
 blank jsonb:='{"state":"unknown","minor":null,"source":""}';
begin
 select * into f from public.order_financial_records where order_id=o.id;
 result:=jsonb_build_object('orderId',o.id,'reference',o.reference,'currency',o.currency,'channel',o.sales_channel,
 'policyVersion','nexus-b1.1','orderBasisHash',basis,'savedFinanceRevision',coalesce(f.revision,0),
 'savedBasis',f.order_basis_hash,'savedDocument',f.document,'classifiedTest',classified,'archived',archived,
 'payment',o.payment_status,'total',o.total_pence,'refund',o.refunded_pence,'items',(select jsonb_agg(jsonb_build_object('sku',v->'sku','quantity',v->'quantity','lineTotal',v->'lineTotal',
 'productId',coalesce(v->>'productId',v#>>'{snapshot,componentId}',v#>>'{snapshot,assemblyId}')) order by n)
 from jsonb_array_elements(o.items) with ordinality as t(v,n)));
 if o.payment_status is null or o.payment_status not in ('paid','partially_refunded','refunded') or
 (o.sales_channel='WEBSITE' and (o.paid_at is null or o.stripe_payment_intent_id is null)) then
  return (result-'savedDocument'-'items')||'{"kind":"notApplicable","reason":"No verified payment"}'::jsonb;
 end if;
 if o.currency is distinct from 'GBP' or (f.order_id is not null and f.order_basis_hash is distinct from basis) or (classified and (o.sales_channel not in ('DIRECT','WEBSITE')
   or exists(select from marketplace116.link where order_id=o.id) or exists(select from marketplace116a.buyer_links where order_id=o.id))) then
  return result||'{"kind":"review","reason":"Currency, classification or saved basis requires reconciliation"}'::jsonb;
 end if;
 doc:=f.document;
 if doc is null then
  select jsonb_build_object('policyVersion','marketplace-contribution-v2','currency','GBP',
   'lines',jsonb_agg(jsonb_build_object('id','line-'||(i-1),'label',left(x->>'name',500),
    'productId',coalesce(x->>'productId',x#>>'{snapshot,componentId}',x#>>'{snapshot,assemblyId}',''),
    'quantity',x->'quantity','unitPriceMinor',x->'unitPrice','priceBasis','net',
    'discountMinor',case when o.sales_channel='WEBSITE' and (x#>>'{snapshot,pricing,unitDiscount}')::numeric=
    (x#>>'{snapshot,pricing,originalUnitPrice}')::numeric-(x->>'unitPrice')::numeric then
     (x#>>'{snapshot,pricing,unitDiscount}')::numeric*(x->>'quantity')::int else 0 end,
    'unitCostMicro',null,'costState','unknown','costSource','') order by i),
   'discount',jsonb_build_object('kind','none','minor',0,'percentage',''),'postageMinor',o.delivery_pence,
   'actualPaidMinor',o.total_pence,'paymentBreakdownBasis','customer_gross',
   'marketplaceTaxMinor',case when o.sales_channel='WEBSITE' then 0 end,
   'marketplaceTaxState',case when o.sales_channel='WEBSITE' then 'confirmed' else 'unknown' end,
   'marketplaceTaxSource','Website channel only has no marketplace pass-through',
   'fees','[]'::jsonb,'feesComplete',false,'costs',jsonb_build_object('shipping',blank,'packaging',blank,'other',blank,'labour',jsonb_build_object('state','excluded')),
   'tax',jsonb_build_object('state','unreviewed','minor',null,'source',''),
   'adjustments',case when o.refunded_pence>0 then jsonb_build_array(jsonb_build_object('id','recorded-refund','kind','refund',
    'minor',o.refunded_pence,'state','confirmed','source','Recorded order refund')) else '[]'::jsonb end)
  into doc from jsonb_array_elements(o.items) with ordinality t(x,i);
 end if;
 -- Strict service reads. Errors propagate to the unavailable state.
 a:=ironclad69.nexus_acquisition(o,doc);
 doc:=a->'document';traces:=a->'traces';
 problems:=problems||array(select jsonb_array_elements_text(a->'issues'));
 costs:=quartermaster79.nexus_fulfilment(o);
 problems:=problems||array(select jsonb_array_elements_text(costs->'issues'));
 foreach key in array array['packaging','shipping'] loop
  src:=costs->key; a:=doc->'costs'->key;
  if src->>'state' in ('confirmed','estimated') then
   if a->>'state'='unknown' and not(key='packaging' and doc?'fulfilmentSnapshot') then doc:=jsonb_set(doc,array['costs',key],src);
   elsif a->'minor' is distinct from src->'minor' then problems:=array_append(problems,'Saved '||key||' differs from QUARTERMASTER');end if;
  end if;
 end loop;
 -- Every supported channel requires a transaction charge or documented
 -- zero. DIRECT accepts a payment fee or an evidenced marketplace selling fee.
 foreach required_fee in array (case when o.sales_channel='EBAY'
   then array['marketplace','advertising'] else array['payment'] end) loop
  if not exists (
   select from jsonb_array_elements(doc->'fees') fee
   where fee->>'direction'='charge' and fee->>'state' in ('confirmed','estimated')
     and (fee->>'category'=required_fee or (fee->'includes') ? required_fee
      or (o.sales_channel='DIRECT' and required_fee='payment' and fee->>'category'='marketplace'))
     and (coalesce(fee->>'actualMinor',fee->>'amountMinor') is not null
      or (fee->>'method'='percentage' and nullif(fee->>'percentage','') is not null))
  ) then
   fee_gaps:=array_append(fee_gaps,'Missing '||required_fee||' charge coverage');
  end if;
 end loop;
 -- D4C independently reconciles recorded advertising evidence; the calculation policy distinguishes missing proof from contradictions.
 if o.sales_channel='EBAY' then
  a:=marketplace116.d4c_ad_preview(o.id,doc);
  result:=result||jsonb_build_object('advertisingEvidence',a);
  -- Recorded charges remain usable for provisional operational profitability.
  -- Missing independent attribution is not itself a conflicting amount.
  ad_policy:=eclipse_finance.nexus_ad_policy(o.id,doc,a);
  if ad_policy='provisional' and a->>'status'='linked-amount' and doc->'feesComplete'='false'::jsonb
    and o.payment_status='paid' and o.status<>'cancelled' and coalesce(o.refunded_pence,0)=0
    and not archived and not classified and cardinality(fee_gaps)=0 and cardinality(problems)=0 then
   select exists(select from marketplace116.link l join marketplace116.connection c
     on c.env=l.env and c.subject=l.subject and c.expires_at>now()
     where l.order_id=o.id and l.env='production' and l.ref=o.external_reference
      and marketplace116a.privacy_order_clear(o.id)
      and marketplace116a.verified_pair(o.id,l.subject,l.ref,doc)) into paired;
  end if;
  if ad_policy='normal' and cardinality(fee_gaps)=0 and cardinality(problems)=0 and not archived and not classified
      and marketplace116a.vanguard_provider_pair(o.id,doc) then paired:=true;ad_policy:='provisional';end if;
  result:=result||jsonb_build_object('advertisingEvidence',a||jsonb_build_object('calculationPolicy',ad_policy,'observedPair',paired));
  if ad_policy='hold' then
   problems:=array_append(problems,'Advertising evidence conflicts or recorded fee is invalid');
  end if;
 end if;
 -- A calculation-only copy lets ECLIPSE total the two evidenced charges.
 -- The stored and returned document, reconciliation flags and settlement stay unchanged.
 -- Always mark this estimate provisional, even when all other costs are confirmed.
 calc:=eclipse_finance.nexus_b1_calc(case when paired then jsonb_set(doc,'{feesComplete}','true'::jsonb) else doc end,o.items,o.currency);
 if ad_policy='provisional' then calc:=calc||jsonb_build_object('provisional',(calc->'provisional')||jsonb_build_array(case when paired and marketplace116a.vanguard_provider_pair(o.id,doc) then 'Signed transaction fee and explicit non-promoted order evidence. Final coverage pending' when paired then 'Signed transaction and advertising fees matched. Final coverage pending' else 'Recorded eBay advertising fees; independent attribution/coverage pending' end));end if;
 -- Provider evidence of zero needs a verified completeness contract, which
 -- the held provider adapter does not yet supply. Accept audited manual
 -- statement references and preserve generic legacy zeros as unresolved.
 if exists(select from jsonb_array_elements(doc->'fees') fee
   where fee->>'direction'='charge'
     and (fee->>'category'='advertising' or (fee->'includes') ? 'advertising'
          or fee->>'category' in ('payment','marketplace'))
     and (coalesce(fee->>'actualMinor',fee->>'amountMinor')='0' or exists(
      select from jsonb_array_elements(calc->'fees') amount
      where amount->>'id'=fee->>'id' and amount->>'minor'='0'))
     and (fee->>'state' is distinct from 'confirmed' or fee->>'actualMinor' is distinct from '0'
       or not ((doc->>'feesComplete'='true' AND coalesce(fee->>'source','') ~ '^Admin verified zero fee against: [A-Za-z0-9][A-Za-z0-9 /._#-]{5,119}$')
         OR (paired AND fee->>'id'='vanguard-organic-zero' AND marketplace116a.vanguard_provider_pair(o.id,doc)))
       or coalesce(jsonb_array_length(fee->'includes'),0)<>0)) then
  fee_gaps:=array_append(fee_gaps,'Zero fee requires a specific statement or receipt reference');
 end if;
 if (calc->>'refundMinor')::numeric<>coalesce(o.refunded_pence,0) or
    (o.payment_status='refunded' and o.refunded_pence is distinct from o.total_pence) or
    (o.payment_status='partially_refunded' and (coalesce(o.refunded_pence,0)<=0 or o.refunded_pence>=o.total_pence)) or (doc->>'actualPaidMinor')::numeric<>o.total_pence then
  problems:=array_append(problems,'Payment or refund differs from order');end if;
 if cardinality(fee_gaps)>0 then
  calc:=calc||jsonb_build_object('unknown',(calc->'unknown')||to_jsonb(fee_gaps),
   'partialMinor',coalesce(nullif(calc->'partialMinor','null'::jsonb),calc->'contributionMinor'),
   'directCostsMinor',null,'feesMinor',null,'contributionMinor',null,'marginBps',null);
 end if;
 -- Retain a null compatibility member until all clients remove the obsolete diagnostic.
 calc:=calc||jsonb_build_object('materialOnlyMinor',null);
 calc:=calc||jsonb_build_object('transactionMinor',(select case when bool_and(c->>'minor' is not null) then sum((c->>'minor')::bigint) end
   from jsonb_array_elements(calc->'fees') c join jsonb_array_elements(doc->'fees') x on x->>'id'=c->>'id'
   where x->>'category' in ('marketplace','payment')),
  'discountDisplayMinor',case when doc#>>'{discount,kind}'='included' then (doc#>>'{discount,minor}')::bigint
  else (calc->>'orderDiscountMinor')::bigint end + (select sum(coalesce((x->>'discountMinor')::bigint,0)) from jsonb_array_elements(doc->'lines') x));
 if cardinality(problems)>0 then calc:=calc||jsonb_build_object('conflicts',(calc->'conflicts')||to_jsonb(problems),'contributionMinor',null,'partialMinor',null,'marginBps',null);end if;
 return result||jsonb_build_object('document',doc,'calculation',calc,'acquisition',traces,'fulfilment',costs,
 'kind',case when calc->'conflicts'<>'[]' then 'review' when calc->'unknown'<>'[]' then case when calc->>'partialMinor' is null then 'unknown' else 'partial' end
 when calc->'provisional'<>'[]' then 'estimated' else 'complete' end);
exception when insufficient_privilege then raise;
 when others then return result||jsonb_build_object('kind','unavailable','reason','Evidence read or validation failed ('||SQLSTATE||'). Refresh and review source.');
end $function$
;

CREATE OR REPLACE FUNCTION public.marketplace116a_autonomy_finance(p_job uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET lock_timeout TO '1s'
 SET statement_timeout TO '15s'
AS $function$
declare j marketplace116a.jobs%rowtype; actor uuid; seller text; item record; current_item record; receipt jsonb;
 applied integer:=0; deferred integer:=0; examined integer:=0; request_id uuid; stopped boolean:=false; basis_after text; saved public.orders%rowtype;
 reversal jsonb; refunded int:=0; credited bigint:=0; review_count int:=0;
begin
 select * into j from marketplace116a.jobs where id=p_job for update;
 if not found or j.operation<>'Financial reconciliation' or j.status<>'running' or j.lease_until<=clock_timestamp() then
  raise exception 'Active reconciliation lease required' using errcode='42501';
 end if;
 perform 1 from marketplace116.automation a where a.operation=j.operation and a.enabled for share;
 if not found then raise exception 'Reconciliation disabled' using errcode='42501';end if;
 select c.authorizer into actor from marketplace116a.capabilities c join public.admin_members a on a.user_id=c.authorizer where c.operation=j.operation for share of c,a;
 if actor is null then raise exception 'Current capability authorizer required' using errcode='42501';end if;
 select c.subject into seller from marketplace116.connection c where c.env='production' and c.expires_at>clock_timestamp() for share;
 if seller is null then raise exception 'Current seller consent required' using errcode='42501';end if;
 -- Prevent provider evidence, identity and exclusion changes during this short bounded batch.
 lock table marketplace116.financial_evidence,marketplace116.link,marketplace116a.order_archive,watchtower_b.test_orders,marketplace116a.privacy_events in share mode;
 lock table marketplace116a.buyer_links,marketplace116a.vanguard_promotion,marketplace116a.vanguard_history_revision in share mode;
 if not marketplace116a.privacy_scope_ready() then raise exception 'Incomplete privacy identity coverage' using errcode='42501';end if;
 -- Stable read across the bounded cost plan and canonical save; contention defers the job.
 lock table ironclad69.order_average_cost,ironclad69.batches,ironclad69.receipts,ironclad69.purchase_orders,ironclad69.purchase_lines,ironclad69.opening_evidence,public.components,public.assemblies,public.inventory,quartermaster79.packing,quartermaster79.postage_evidence,quartermaster79.historical_packaging in share mode;
 -- Serialize source-identity claims with manual edits. Keep bounded lock timeout.
 lock table public.order_financial_records in share row exclusive mode;
 if exists(select from marketplace116.activity a where a.env='production' and a.action='autonomy-finance-reconciliation' and a.data->>'job'=p_job::text)
 then raise exception 'Reconciliation job already committed' using errcode='PT409';end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 for item in select * from marketplace116a.autonomy_finance_document_plan(clock_timestamp()) loop
  if j.lease_until<=clock_timestamp() then raise exception 'Reconciliation lease expired' using errcode='42501';end if;
  examined:=examined+1;
  begin
   perform 1 from public.orders where id=item.order_id for share;
   perform 1 from public.order_financial_records where order_id=item.order_id for update;
   select * into current_item from marketplace116a.autonomy_finance_document_plan(clock_timestamp(),item.order_id) p where p.order_id=item.order_id;
   if not found or current_item.revision<>item.revision or current_item.basis<>item.basis or current_item.document is distinct from item.document then deferred:=deferred+1;continue;end if;
   request_id:=md5('autonomy-fee:'||p_job::text||':'||item.order_id::text)::uuid;
   receipt:=public.command63_financial_save(item.order_id,item.revision,item.basis,request_id,item.document);
   perform marketplace116a.autonomy_verify_save(item.order_id,item.revision,request_id,item.basis,item.document,receipt);
   if j.lease_until<=clock_timestamp() then raise exception 'Reconciliation expired' using errcode='P7102';end if;
   applied:=applied+1;
  exception when lock_not_available or serialization_failure or deadlock_detected or sqlstate 'PT409' then
   deferred:=deferred+1;
  when sqlstate 'P7102' or integrity_constraint_violation or data_exception then
   deferred:=deferred+1;stopped:=true;exit;
  end;
 end loop;
 -- Only a fully supported first refund can advance automatic accounting.
 -- No payout, physical return, inventory, dispatch or customer email action.
 if not stopped then
  for item in
   select a.id, l.ref, f.revision, f.document, f.order_basis_hash, a.total_pence
   from public.orders a join public.order_financial_records f on f.order_id=a.id
   join marketplace116.link l on l.order_id=a.id and l.ref=a.external_reference and l.env='production' and l.subject=seller
   where a.sales_channel='EBAY' and a.currency='GBP' and a.payment_status='paid' and a.refunded_pence=0
    and a.status='completed' and f.order_basis_hash=public.command63_finance_basis(a)
    and not exists(select from marketplace116a.order_archive x where x.order_id=a.id)
    and not exists(select from watchtower_b.test_orders t where t.order_id=a.id)
    and marketplace116a.privacy_order_clear(a.id)
    and not exists(select from marketplace116.financial_evidence e where e.subject=l.subject and e.env=l.env
     and e.source->>'ref'=l.ref and (e.attribution_state='conflict' or e.source->>'kind'='CREDIT'
      or (marketplace116.d4_is_ad(e.source) and e.source->>'direction'='CREDIT')))
    and exists(select from marketplace116.financial_evidence e where e.subject=l.subject and e.env=l.env
     and e.source->>'ref'=l.ref and e.source->>'kind'='REFUND' and e.observed_at between clock_timestamp()-interval '20 minutes' and clock_timestamp())
   order by a.id limit 10 for update of a,f
  loop
   if j.lease_until<=clock_timestamp() then raise exception 'Reconciliation lease expired' using errcode='42501';end if;
   reversal:=marketplace116a.autonomy_refund_plan(clock_timestamp(),seller,item.ref,item.total_pence,item.document);
   if reversal is null then review_count:=review_count+1;continue;end if;
   examined:=examined+1;
   begin
    update public.orders set refunded_pence=(reversal->>'amount')::bigint,
     latest_refund_at=(reversal->>'at')::timestamptz,
     payment_status=case when total_pence=(reversal->>'amount')::bigint then 'refunded' else 'partially_refunded' end,
     updated_at=clock_timestamp()
    where id=item.id and payment_status='paid' and refunded_pence=0 and public.command63_finance_basis(orders)=item.order_basis_hash
     and paid_at is not null and paid_at<=(reversal->>'at')::timestamptz returning * into saved;
    if not found then raise exception 'Refund basis changed' using errcode='P7102'; end if;
    basis_after:=public.command63_finance_basis(saved);
    request_id:=md5('autonomy-refund:'||item.id::text||':'||(reversal->>'transaction'))::uuid;
    receipt:=public.command63_financial_save(item.id,item.revision,basis_after,request_id,reversal->'document');
    perform marketplace116a.autonomy_verify_save(item.id,item.revision,request_id,basis_after,reversal->'document',receipt);
    if j.lease_until<=clock_timestamp() then raise exception 'Lease expired' using errcode='P7102';end if;
    insert into marketplace116.activity(actor,env,action,data) values(actor,'production','autonomy-refund-reconciled',
     jsonb_build_object('job',p_job,'orderId',item.id,'requestId',request_id,'revision',item.revision+1,
      'refundMinor',reversal->'amount','feeCreditMinor',reversal->'credit'));
    applied:=applied+1;refunded:=refunded+1;credited:=credited+(reversal->>'credit')::bigint;
   exception when lock_not_available or serialization_failure or deadlock_detected or sqlstate 'PT409' then
    deferred:=deferred+1;
   when sqlstate 'P7102' or integrity_constraint_violation or data_exception then
    deferred:=deferred+1;stopped:=true;exit;
   end;
  end loop;
 end if;
 if stopped then perform marketplace116a.autonomy_halt(j.operation,j.id,'receipt');end if;
 insert into marketplace116.activity(actor,env,action,data) values(actor,'production','autonomy-finance-reconciliation',jsonb_build_object('job',p_job,'examined',examined,'applied',applied,'deferred',deferred,'refunds',refunded,'feeCreditMinor',credited,'review',review_count,'stopped',stopped));
 return jsonb_build_object('examined',examined,'applied',applied,'deferred',deferred,'refunds',refunded,'feeCreditMinor',credited,'review',review_count,'stopped',stopped);
end $function$
;
