-- Production target acdxpxvksvdwfajntzfx; single component acquisition pool. No data writes.
set local lock_timeout='2s';set local statement_timeout='30s';set local search_path=public,pg_catalog;
do $gate$ begin
 if current_database()<>'postgres' or (select count(*) from supabase_migrations.schema_migrations)<>98 or (select md5(string_agg(version||':'||coalesce(name,''),',' order by version)) from supabase_migrations.schema_migrations) is distinct from 'f7e7f7e559b30a7fad17114ff5e6c867' then raise exception 'Production migration drift';end if;
 if md5(pg_get_functiondef('ironclad69.weighted_pool(text)'::regprocedure)) is distinct from '98238633f2b08aaee104dd97224a0aee' then raise exception 'Definition drift ironclad69.weighted_pool(text)';end if;
 if md5(pg_get_functiondef('ironclad69.nexus_stock(text)'::regprocedure)) is distinct from '82206e262e53251a157f4e8c7703e45e' then raise exception 'Definition drift ironclad69.nexus_stock(text)';end if;
 if md5(pg_get_functiondef('ironclad69.average_order_lines(jsonb,xid8,boolean)'::regprocedure)) is distinct from '62947388571d52bb74e3b958f4d633f0' then raise exception 'Definition drift ironclad69.average_order_lines(jsonb,xid8,boolean)';end if;
 if md5(pg_get_functiondef('ironclad69.nexus_acquisition(public.orders,jsonb)'::regprocedure)) is distinct from 'c2a075c9fe322f5d85522fd3a343c753' then raise exception 'Definition drift ironclad69.nexus_acquisition(public.orders,jsonb)';end if;
 if md5(pg_get_functiondef('eclipse_finance.nexus_b1_row(public.orders)'::regprocedure)) is distinct from '08441b24246fd6801fb0c7dc97edd5e7' then raise exception 'Definition drift eclipse_finance.nexus_b1_row(public.orders)';end if;
end $gate$;
lock table public.orders,public.order_financial_records,public.inventory,ironclad69.batches,ironclad69.opening_evidence,ironclad69.order_average_cost,ironclad69.cost_snapshots,ironclad69.constituent_snapshots,ironclad69.purchase_orders,ironclad69.purchase_lines,ironclad69.receipts,ironclad69.pool_before_change,marketplace116.financial_evidence,marketplace116.d4_observations in share mode;
create temporary table nexus_pool_before(name text primary key,hash text) on commit drop;
do $capture$ declare t text;h text;begin
 for t in select name from (values ('public.orders'),('public.order_financial_records'),('public.inventory'),('ironclad69.batches'),('ironclad69.opening_evidence'),('ironclad69.order_average_cost'),('ironclad69.cost_snapshots'),('ironclad69.constituent_snapshots'),('ironclad69.purchase_orders'),('ironclad69.purchase_lines'),('ironclad69.receipts'),('ironclad69.pool_before_change'),('marketplace116.financial_evidence'),('marketplace116.d4_observations')) v(name) loop
 execute format('select md5(coalesce(string_agg(to_jsonb(x)::text,'','' order by to_jsonb(x)::text),'''')) from %s x',t::regclass) into h;
 insert into pg_temp.nexus_pool_before values(t,h);
 end loop;
end $capture$;
create temporary table nexus_pool_acl on commit drop as select oid,proacl::text acl,proowner from pg_proc where oid in ('ironclad69.weighted_pool(text)'::regprocedure,'ironclad69.nexus_stock(text)'::regprocedure,'ironclad69.average_order_lines(jsonb,xid8,boolean)'::regprocedure,'ironclad69.nexus_acquisition(public.orders,jsonb)'::regprocedure,'eclipse_finance.nexus_b1_row(public.orders)'::regprocedure);
create temporary table nexus_pool_rates on commit drop as select component_id,ironclad69.weighted_pool(component_id) w,ironclad69.nexus_stock(component_id) n from public.inventory;
CREATE OR REPLACE FUNCTION ironclad69.weighted_pool(p_component text)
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
    'unitMicro',round(sum(remaining::numeric*landed_minor/nullif(quantity,0))*10000 /
      nullif(sum(remaining) filter(where landed_minor is not null),0)))
  from units
$function$;

CREATE OR REPLACE FUNCTION ironclad69.nexus_stock(p_component text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 with pool as (
  select (p->>'units')::bigint units,(p->>'costedUnits')::bigint covered,(p->>'unitMicro')::numeric rate
  from (select ironclad69.weighted_pool(p_component) p) q
 ), stock as (
  select (select quantity from public.inventory where component_id=p_component) physical,
   dominion79.unavailable(p_component) blocked,
   (select coalesce(sum(l.quantity),0) from dominion79.hold_lines l join dominion79.holds h using(order_id)
    where l.component_id=p_component and h.state='held') held,
   (select coalesce(sum(p.quantity),0) from dominion79.provenance p join dominion79.holds h using(order_id)
    where p.component_id=p_component and h.state='consumed') consumed
 )
 , integrity as (
 select
  (select count(*) from dominion79.hold_lines l join dominion79.holds h using(order_id)
   where l.component_id=p_component and h.state='held' and (l.picked_units is null or l.quantity<0 or cardinality(l.picked_units)>l.quantity)) malformed,
  (select count(*) from (
   select u from dominion79.hold_lines l join dominion79.holds h using(order_id)
   cross join lateral unnest(l.picked_units) u where l.component_id=p_component and h.state='held'
   group by u having count(*)>1
  ) duplicates) duplicates,
  (select count(*) from dominion79.hold_lines l join dominion79.holds h using(order_id)
   cross join lateral unnest(l.picked_units) u
   where l.component_id=p_component and h.state='held' and not exists(
    select 1 from dominion79.active_units a join ironclad69.measurements m on m.id=a.unit_id
    join ironclad69.batches b on b.id=m.batch_id
    join ironclad69.set_members sm on sm.unit_id=m.id and sm.active
    join ironclad69.sets st on st.id=sm.set_id and st.state='allocated'
    where a.unit_id=u and a.order_id=l.order_id and b.component_id=p_component
      and st.component_id=p_component and m.quality='accepted'
   )) invalid_picks,
  (select coalesce(sum(cardinality(l.picked_units)),0) from dominion79.hold_lines l join dominion79.holds h using(order_id)
   where l.component_id=p_component and h.state='held') picked
 )
 select jsonb_build_object('componentId',p_component,'units',units,'costedUnits',covered,
  'unitMicro',case when units=physical then rate end,
  'coverage',case when physical is null then 'missing' when units<>physical then 'unreconciled'
   when covered=0 then 'unknown' when covered<units then 'partial' else 'full' end,
  'basis',case when units=physical and covered>0 then 'estimated_landed' else 'unknown' end,
  'onHand',physical,'reserved',held,'protected',blocked-held,'consumedDominion',consumed,
  'available',case when physical>=blocked and held<=blocked and malformed=0 and duplicates=0 and invalid_picks=0 then physical-blocked end,
  'balanceDelta',physical-units,'exactPicked',picked,
  'reservationIntegrity',case when malformed>0 or duplicates>0 or invalid_picks>0 or held>blocked or physical<blocked then 'review' else 'consistent' end,
  'reservationIssues',jsonb_build_object('malformedLines',malformed,'duplicateUnits',duplicates,'invalidPicks',invalid_picks))
  from stock cross join pool cross join integrity
$function$;

CREATE OR REPLACE FUNCTION ironclad69.average_order_lines(p_items jsonb, p_transaction xid8, p_estimate boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare item jsonb; part jsonb; parts jsonb; rate jsonb; ordinal integer:=0; units integer; 
 line_cost numeric; part_units integer; identifier text; component text; complete boolean; partial_pool boolean; result jsonb:='[]';
begin
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)>100 then return result;end if;
 for item in select value from jsonb_array_elements(p_items) loop
  identifier:=coalesce(item->>'productId',item#>>'{snapshot,componentId}',item#>>'{snapshot,assemblyId}');
  units:=case when item->>'quantity' ~ '^[1-9][0-9]{0,3}$' then (item->>'quantity')::int end;
  parts:=item#>'{snapshot,stockRequirements}';
  if parts is null and item->>'type'='component' then
   parts:=jsonb_build_array(jsonb_build_object('componentId',identifier,'quantity',1));
  end if;
  -- The current estimate is bound to the stored component identity or the sold kit BOM.
  -- The sale-time capture path is unchanged and uses its frozen pre-change pool.
  if p_estimate and (
    item->>'currency' is distinct from 'GBP' or
    coalesce((item->'snapshot') ?| array['exactUnitIds','matchedSetId','dominionSetId'],false) or item ?| array['exactUnitIds','matchedSetId','dominionSetId'] or
    not (
     (item->>'type'='component' and item#>'{snapshot,stockRequirements}' is null
      and item#>>'{snapshot,sku}'=item->>'sku'
      and (item#>>'{snapshot,componentId}'=identifier or (item#>>'{snapshot,componentId}' is null and item->>'sku'=identifier))
      and exists(select from public.components c where c.id=identifier and (c.sku=item->>'sku' or c.id=item->>'sku')))
     or (item->>'type' in ('kit','assembly') and jsonb_typeof(item#>'{snapshot,stockRequirements}')='array'
      and exists(select from public.assemblies k where k.id=identifier and k.sku=item->>'sku')
      and coalesce(item#>>'{snapshot,assemblyId}',identifier)=identifier
      and coalesce(item#>>'{snapshot,sku}',item->>'sku')=item->>'sku')
    ) is true
  ) then ordinal:=ordinal+1;continue;end if;
  if units is not null and identifier is not null and jsonb_typeof(parts)='array' and jsonb_array_length(parts) between 1 and 100 then
   line_cost:=0;complete:=true;partial_pool:=false;
   for part in select value from jsonb_array_elements(parts) loop
    component:=part->>'componentId';
    part_units:=case when part->>'quantity' ~ '^[1-9][0-9]{0,3}$' then (part->>'quantity')::int end;
    if p_estimate then
     rate:=ironclad69.nexus_stock(component);
     if rate->>'coverage'='partial' then partial_pool:=true;end if;
    else
     select pool into rate from ironclad69.pool_before_change where transaction_id=p_transaction and component_id=component;
    end if;
    if part_units is null or rate->>'unitMicro' is null or (not p_estimate and rate->>'units'<>rate->>'costedUnits') then
     complete:=false;exit;
    end if;
    line_cost:=line_cost+(rate->>'unitMicro')::numeric*part_units;
   end loop;
   if complete and line_cost between 0 and 1000000000000 then
    result:=result||jsonb_build_array(jsonb_build_object('line_index',ordinal,'component_id',identifier,'quantity',units,'unit_micro',line_cost)||case when p_estimate then jsonb_build_object('coverage',case when partial_pool then 'partial' else 'full' end) else '{}'::jsonb end);
   end if;
  end if;
  ordinal:=ordinal+1;
 end loop;
 return result;
end $function$;

CREATE OR REPLACE FUNCTION ironclad69.nexus_acquisition(o orders, doc jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
 result jsonb; calc jsonb; problems text[]:='{}'; idx int:=0;
 item jsonb; ln jsonb; exact jsonb; frozen jsonb; estimates jsonb; pick jsonb;
 micro numeric; quantity int; pid text; sku text; provenance text; confirmed boolean;
 material boolean; aggregate_trace boolean; material_minor numeric;
 material_total numeric; required_fee text; fee_gaps text[]:='{}'; restricted boolean; traces jsonb:='[]'; a jsonb; key text;

begin
 exact:=public.ironclad69_cost_read(o.id);
 estimates:=ironclad69.average_order_lines(o.items,null,true);
 select w.costs into frozen from ironclad69.order_average_cost w where order_id=o.id and items_hash=sha256(convert_to(o.items::text,'UTF8'));
 if jsonb_typeof(exact) is distinct from 'array' then raise exception 'Missing acquisition response';end if;
 for ln in select value from jsonb_array_elements(doc->'lines') loop
  item:=o.items->idx; pid:=ln->>'productId';sku:=item->>'sku';quantity:=(ln->>'quantity')::int;
  restricted:=coalesce((item->'snapshot') ?| array['exactUnitIds','matchedSetId','dominionSetId'],false) or item ?| array['exactUnitIds','matchedSetId','dominionSetId'];
  confirmed:=false;micro:=null;provenance:=null;
  select jsonb_agg(r) into a from jsonb_array_elements(exact) r where (r->>'line_index')::int=idx;
  pick:=a->0;
  if jsonb_array_length(a)>1 or (pick is not null and ((pick->>'component_id') is distinct from pid or
   (pick->>'quantity')::int is distinct from quantity or coalesce(pick->>'basis','') not in ('allocated_batch','verified_physical_trace'))) then
    problems:=array_append(problems,'Ambiguous allocation '||idx);
  elsif pick is not null then
   micro:=round(coalesce((pick->>'line_cost_minor')::numeric*10000/quantity,
    (pick->>'batch_total_minor')::numeric*10000/(pick->>'batch_quantity')::numeric));
   confirmed:=pick->>'basis'='verified_physical_trace';
   provenance:=pick->>'basis';
   if micro is null then problems:=array_append(problems,'Incomplete allocation '||idx);end if;
  elsif not restricted and ln->>'costState'='unknown' then
   select r into pick from jsonb_array_elements(frozen) r where (r->>'line_index')::int=idx;
   if pick is null then
    select r into pick from jsonb_array_elements(estimates) r where (r->>'line_index')::int=idx;
    provenance:=case when pick->>'coverage'='partial' then 'current weighted estimate (costed pool subset)' else 'current weighted estimate' end;
   else provenance:='frozen weighted estimate';end if;
   if pick is not null and pick->>'component_id'=pid and (pick->>'quantity')::int=quantity then
    micro:=(pick->>'unit_micro')::numeric;
   elsif pick is not null then problems:=array_append(problems,'Weighted identity mismatch '||idx);end if;
  end if;
  -- A constituent digest cannot identify individual source batches. If any
  -- BOM constituent has untyped opening evidence, fail closed on landed cost.
  aggregate_trace:=coalesce(pick->>'batch_id' like 'constituents:%',false);
  -- Documented opening acquisition evidence is part of the same pool. Only
  -- unsupported costed opening batches may invalidate a historical claim.
  material:=coalesce(provenance not like 'current weighted estimate%',true) and exists(
   select from ironclad69.batches b left join ironclad69.opening_evidence e on e.batch_id=b.id
   where b.origin='opening' and b.cost_minor is not null
   and (b.component_id=pid or exists(select from jsonb_array_elements(item#>'{snapshot,stockRequirements}') part where part->>'componentId'=b.component_id))
   and (not confirmed or aggregate_trace or b.id::text=pick->>'batch_id')
   and not coalesce(e.total_minor=b.cost_minor and e.effective_date=b.cost_evidence_date
     and length(btrim(e.evidence))>=8 and e.evidence=b.evidence
     and e.evidence !~* 'material[ -]only|raw[ -]materials?',false));
  if ln->>'costState'='unknown' and micro is not null then
   confirmed:=confirmed and not material;
   if material then provenance:='Opening basis unverified, possibly material only';end if;
   ln:=ln||jsonb_build_object('unitCostMicro',micro,'costState',case when confirmed then 'confirmed' else 'estimated' end,
    'costSource','IRONCLAD '||provenance,'costProvenance',jsonb_build_object('basis',case when confirmed then 'historical_snapshot' else 'current_estimate' end));
  elsif confirmed and micro is distinct from (ln->>'unitCostMicro')::numeric then
   problems:=array_append(problems,'Saved cost differs from exact allocation '||idx);
  end if;
  material_minor:=null;
  if concat_ws(' ',ln->>'costSource',ln#>>'{costProvenance,notes}') ~* 'material[ -]only|raw[ -]materials?' then
   provenance:='Acquisition evidence incomplete; full pool cost required';
  elsif (material and (ln->>'costSource' like 'IRONCLAD %' or aggregate_trace))
    or (aggregate_trace and coalesce(jsonb_array_length(item#>'{snapshot,stockRequirements}'),0)=0) then
   provenance:='Opening or constituent landed provenance unverified';
  end if;
  if provenance in ('Acquisition evidence incomplete; full pool cost required','Opening or constituent landed provenance unverified') then
   ln:=ln||jsonb_build_object('costState','unknown','unitCostMicro',null,'costSource',provenance,
    'costProvenance',jsonb_build_object('basis','unknown'));
  end if;
  traces:=traces||jsonb_build_array(jsonb_build_object('line',idx,'coverage',pick->'coverage','provenance',
    case when ln->>'costState'='confirmed' and confirmed and micro=(ln->>'unitCostMicro')::numeric and not material then 'exact_historical_allocation'
     when ln->>'costState'='confirmed' then 'verified_landed'
     when ln->>'costState'='estimated' then 'estimated_landed' else 'unknown' end,'materialOnlyMinor',material_minor,'source',ln->>'costSource','basis',coalesce(provenance,ln#>>'{costProvenance,basis}','saved or unknown'),'batch',pick->'batch_id','allocationDigest',encode(sha256(convert_to(pick::text,'UTF8')),'hex')));
  doc:=jsonb_set(doc,array['lines',idx::text],ln);idx:=idx+1;
 end loop;
 return jsonb_build_object('document',doc,'traces',traces,'material',null,'issues',problems);
end $function$;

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
 result jsonb; doc jsonb; calc jsonb; problems text[]:='{}'; idx int:=0;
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
 -- D4C preserves the saved financial document, but withholds full contribution
 -- where provider-attributed advertising evidence has not been reconciled.
 if o.sales_channel='EBAY' then
  a:=marketplace116.d4c_ad_preview(o.id,doc);
  result:=result||jsonb_build_object('advertisingEvidence',a);
  if a->>'status'='review' then
   problems:=array_append(problems,'Saved advertising attribution requires reconciliation');
  elsif a->>'status'='linked-amount' then
   fee_gaps:=array_append(fee_gaps,'Advertising provider completeness and credit coverage unverified');
  end if;
 end if;
 calc:=eclipse_finance.nexus_b1_calc(doc,o.items,o.currency);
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
       or doc->>'feesComplete' is distinct from 'true'
       or coalesce(fee->>'source','') !~ '^Admin verified zero fee against: [A-Za-z0-9][A-Za-z0-9 /._#-]{5,119}$'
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
end $function$;
do $verify$ declare b record;h text;begin
 for b in select * from pg_temp.nexus_pool_before loop
 execute format('select md5(coalesce(string_agg(to_jsonb(x)::text,'','' order by to_jsonb(x)::text),'''')) from %s x',b.name::regclass) into h;
 if h is distinct from b.hash then raise exception 'Existing row fingerprint changed: %',b.name;end if;
 end loop;
 if (select count(*) from pg_temp.nexus_pool_acl)<>5 or exists(select from pg_temp.nexus_pool_acl a left join pg_proc p using(oid) where p.oid is null or a.acl is distinct from p.proacl::text or a.proowner is distinct from p.proowner or has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute') or has_function_privilege('service_role',p.oid,'execute')) then raise exception 'Private ACL drift';end if;
 if exists(select from pg_temp.nexus_pool_rates rates where rates.w is distinct from ironclad69.weighted_pool(rates.component_id) or rates.n is distinct from ironclad69.nexus_stock(rates.component_id)) then raise exception 'Existing component pool valuation changed unexpectedly';end if;
 if exists(select from public.inventory i cross join lateral (select ironclad69.weighted_pool(i.component_id) w,ironclad69.nexus_stock(i.component_id) n) p where p.n->>'coverage' in ('full','partial') and p.n->>'unitMicro' is distinct from p.w->>'unitMicro') then raise exception 'Canonical pool disagreement';end if;
 perform ironclad69.average_order_lines(o.items,null,true) from public.orders o;
 if ironclad69.average_order_lines('[{"type":"component","productId":"fixture-absent","sku":"fixture-absent","quantity":1,"currency":"GBP","snapshot":{"sku":"fixture-absent","componentId":"fixture-absent"}}]'::jsonb,null,true)<>'[]'::jsonb then raise exception 'Unmapped item cost accepted';end if;
end $verify$;
