-- Target: acdxpxvksvdwfajntzfx only. Automated gate 49508904592 passed.
-- Owner waived full backup; no business-row mutations or provider activation.
set local lock_timeout='2s';
set local statement_timeout='25s';
set local search_path=public,pg_catalog;
do $gate$
begin
 if current_database()<>'postgres' or (select count(*) from supabase_migrations.schema_migrations)<>93 or (select md5(string_agg(version||':'||coalesce(name,''),',' order by version)) from supabase_migrations.schema_migrations) is distinct from '410c7efab76e8a062a4d9bc1a0aba7d3' then raise exception 'Production ledger drift';end if;
 if md5(pg_get_functiondef('public.command63_financial_save(uuid,bigint,text,uuid,jsonb)'::regprocedure)) is distinct from '5e3572f44263c1438c9982ac0f4b50c3' or md5(pg_get_functiondef('eclipse_finance.check_recorded_costs(uuid,jsonb)'::regprocedure)) is distinct from '4afe5589361e9544950fb809007d7c16' or md5(pg_get_functiondef('public.watchtower_b_test_orders(text,uuid,text)'::regprocedure)) is distinct from 'c41951d23256c668d1146407e801c91d' or md5(pg_get_functiondef('public.ironclad69_cost_read(uuid)'::regprocedure)) is distinct from '02707b061ea7557e9a04ecbe45ba19db' then raise exception 'Production definition drift';end if;
 if to_regprocedure('public.command63_financial_nexus(uuid[],date,date,text,date,uuid)') is not null or to_regprocedure('eclipse_finance.nexus_b1_row(public.orders)') is not null or to_regprocedure('eclipse_finance.nexus_b1_calc(jsonb,jsonb,text)') is not null then raise exception 'Existing NEXUS objects';end if;
end $gate$;
lock table public.orders,public.order_financial_records in share mode;
create temporary table nexus_release_baseline on commit drop as
select (select md5(string_agg(to_jsonb(o)::text,',' order by id)) from public.orders o) orders_hash,
(select md5(string_agg(to_jsonb(f)::text,',' order by order_id)) from public.order_financial_records f) finance_hash;
-- runtime/nexus-b1/eligibility.sql
create or replace function public.watchtower_b_test_orders(p_action text,p_order uuid default null,p_confirmation text default null)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='6s' set lock_timeout='2s' as $$
declare actor_id uuid:=auth.uid(); o public.orders%rowtype; changed boolean;
begin
 if actor_id is null or not exists(select 1 from public.admin_members where user_id=actor_id)
 then raise exception 'Admin required' using errcode='42501'; end if;
 if p_action='list' then
  return coalesce((select jsonb_agg(order_id order by order_id) from watchtower_b.test_orders),'[]'::jsonb);
 end if;
 if p_action is null or p_action not in ('mark','unmark') then
  raise exception 'Unsupported action' using errcode='22023'; end if;
 select * into o from public.orders where id=p_order for update;
 if not found then raise exception 'Order unavailable' using errcode='22023'; end if;
 if p_confirmation is distinct from o.reference then raise exception 'Confirm the exact order reference' using errcode='22023'; end if;
 if p_action='mark' then
  if o.sales_channel is null or o.sales_channel::text not in ('DIRECT','WEBSITE') or exists(select 1 from marketplace116.link where order_id=o.id)
   or exists(select 1 from marketplace116a.buyer_links where order_id=o.id) then
   raise exception 'External commercial orders cannot be classified as tests' using errcode='22023'; end if;
  insert into watchtower_b.test_orders(order_id,actor) values(o.id,actor_id) on conflict do nothing;
  changed:=found;
 else
  delete from watchtower_b.test_orders where order_id=o.id;
  changed:=found;
 end if;
 if changed then
  insert into watchtower_b.test_order_audit(order_id,order_reference,actor,action)
  values(o.id,o.reference,actor_id,p_action);
 end if;
 return jsonb_build_object('test',p_action='mark','changed',changed);
end $$;
revoke all on function public.watchtower_b_test_orders(text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.watchtower_b_test_orders(text,uuid,text) to authenticated;

-- runtime/nexus-b1/candidate.sql
CREATE FUNCTION eclipse_finance.nexus_b1_calc(p_document jsonb, p_items jsonb, p_currency text)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare row jsonb; original jsonb; fee jsonb; cost jsonb; i integer:=0; ids text[]:='{}'; refs text[]:='{}'; ref text; category text; k text; method text; state text; n numeric; q bigint; unit numeric; line_discount numeric; products numeric:=0; cogs numeric:=0; known_cogs boolean:=true; order_discount numeric:=0; postage numeric; actual numeric; pass numeric; seller_gross numeric; fees numeric:=0; fulfilment numeric:=0; refunds numeric:=0; adjustments numeric:=0; return_credit numeric:=0; seller_tax numeric:=0; rate numeric; fee_amount numeric; base numeric; source text; stock_basis text;
 missing text[]:='{}'; estimates text[]:='{}'; conflicts text[]:='{}';
 categories jsonb:='{}'; charges jsonb:='[]'; components jsonb:='{}';
 gross numeric; revenue numeric; direct numeric; profit numeric; delta numeric; settlement_expected numeric;
 fee_known boolean:=true; revenue_known boolean:=true; credit_known boolean:=true;
begin
 perform public.command63_finance_keys(p_document,array['policyVersion','currency','paymentBreakdownBasis','actualPaidMinor','postageMinor','marketplaceTaxMinor','marketplaceTaxState','marketplaceTaxSource','discount','lines','fees','feesComplete','costs','tax','adjustments','settlement','returnCostCredit','provenance','fulfilmentSnapshot']);
 perform eclipse_finance.valid_snapshot(p_document);
 if octet_length(convert_to(p_document::text,'UTF8'))>32768 or p_document->>'policyVersion' is distinct from 'marketplace-contribution-v2' or p_document->>'currency' is distinct from p_currency or p_currency<>'GBP' or coalesce(p_document->>'paymentBreakdownBasis','') not in ('customer_gross','seller_net','unreviewed') then raise exception 'Financial version, currency, amount basis or size mismatch' using errcode='22023';end if;
 if jsonb_typeof(p_document->'lines') is distinct from 'array' or jsonb_array_length(p_document->'lines') not between 1 and 10 or jsonb_array_length(p_document->'lines')<>jsonb_array_length(p_items) then raise exception 'Financial lines must retain the existing order identities' using errcode='22023';end if;
 for row in select value from jsonb_array_elements(p_document->'lines') loop
  perform public.command63_finance_keys(row,array['id','label','productId','quantity','unitPriceMinor','priceBasis','discountMinor','unitCostMicro','costState','costSource','costProvenance']);original:=p_items->i;
  if row->>'id' is distinct from 'line-'||i::text or row->>'productId' is distinct from coalesce(original->>'productId',original#>>'{snapshot,componentId}',original#>>'{snapshot,assemblyId}','') then raise exception 'Financial line identity changed' using errcode='22023';end if;
  perform public.command63_finance_text(row->'label',500,false);q:=public.command63_finance_number(row->'quantity');
  if q not between 1 and 99 or q::text is distinct from original->>'quantity' then raise exception 'Financial edits cannot change sold stock quantities' using errcode='22023';end if;
  unit:=public.command63_finance_number(row->'unitPriceMinor');line_discount:=public.command63_finance_number(coalesce(row->'discountMinor','0'::jsonb));
  if coalesce(row->>'priceBasis','') not in ('net','before_discount') or unit*q>1000000000000 or row->>'priceBasis'='before_discount' and line_discount>unit*q then raise exception 'Invalid financial selling-price basis' using errcode='22023';end if;
  products:=products+unit*q-case when row->>'priceBasis'='before_discount' then line_discount else 0 end;
  perform public.command63_finance_evidence(row->'costState',row->'costSource');n:=public.command63_finance_number(row->'unitCostMicro',true,false,true);
  if n is null or row->>'costState'='unknown' then known_cogs:=false;missing:=array_append(missing,'Acquisition '||i);else cogs:=cogs+round(n*q/10000);end if;
  if row?'costProvenance' and row->'costProvenance'<>'null'::jsonb then
   cost:=row->'costProvenance';perform public.command63_finance_keys(cost,array['basis','purchaseReference','acquiredAt','originalCurrency','originalUnitCostMicro','gbpPerOriginalRateMicro','exchangeRateSource','notes']);stock_basis:=public.command63_finance_text(cost->'basis',40,true);
   if stock_basis not in ('unknown','current_estimate','assembly_estimate','historical_snapshot','manual_evidenced') or row->>'costState'='confirmed' and stock_basis in ('unknown','current_estimate','assembly_estimate') then raise exception 'Current reference costs cannot be confirmed historical COGS' using errcode='22023';end if;
   perform public.command63_finance_text(cost->'purchaseReference',300,false);perform public.command63_finance_text(cost->'notes',1000,false);source:=public.command63_finance_text(cost->'acquiredAt',10,false);if source is not null and source<>'' then if source!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Invalid acquisition date' using errcode='22023';end if;perform source::date;end if;
   source:=public.command63_finance_text(cost->'originalCurrency',3,false);if source is not null and source not in ('GBP','EUR','USD') then raise exception 'Unsupported historical acquisition currency' using errcode='22023';end if;
   perform public.command63_finance_number(cost->'originalUnitCostMicro',true,false,true);n:=public.command63_finance_number(cost->'gbpPerOriginalRateMicro',true,false,true);
   if source in ('EUR','USD') and (n is null or n<=0) then raise exception 'Historical exchange-rate provenance is required' using errcode='22023';end if;
   perform public.command63_finance_text(cost->'exchangeRateSource',300,source in ('EUR','USD'));
  end if;
  if row->>'costState'='estimated' then estimates:=array_append(estimates,'Acquisition '||i);end if;
  i:=i+1;
 end loop;
 perform public.command63_finance_keys(p_document->'discount',array['kind','minor','percentage']);method:=p_document#>>'{discount,kind}';
 if method not in ('none','manual','percent','included') or method is null then raise exception 'Unsupported order discount' using errcode='22023';end if;
 if method in ('manual','included') then n:=public.command63_finance_number(coalesce(p_document#>'{discount,minor}','0'::jsonb));if method='manual' then order_discount:=n;end if;end if;
 if method='percent' then source:=public.command63_finance_text(p_document#>'{discount,percentage}',24,true);if source!~'^[0-9]+([.][0-9]{1,4})?$' or source::numeric>100 then raise exception 'Invalid discount percentage' using errcode='22023';end if;order_discount:=round(products*source::numeric/100);end if;
 if order_discount>products or products>1000000000000 or cogs>1000000000000 then raise exception 'Financial line totals exceed supported bounds' using errcode='22023';end if;products:=products-order_discount;
 postage:=public.command63_finance_number(p_document->'postageMinor');actual:=public.command63_finance_number(p_document->'actualPaidMinor',true);pass:=public.command63_finance_number(p_document->'marketplaceTaxMinor',true);perform public.command63_finance_evidence(p_document->'marketplaceTaxState',p_document->'marketplaceTaxSource');
 if products+postage>1000000000000 or pass>actual or p_document->>'paymentBreakdownBasis'='customer_gross' and pass>products+postage then raise exception 'Invalid gross payment/pass-through amounts' using errcode='22023';end if;
 seller_gross:=case when actual is not null then actual-coalesce(pass,0) when p_document->>'paymentBreakdownBasis'='customer_gross' then products+postage-coalesce(pass,0) else products+postage end;
 gross:=case p_document->>'paymentBreakdownBasis' when 'customer_gross' then products+postage when 'seller_net' then products+postage+pass end;
 if actual is null or gross is null then estimates:=array_append(estimates,'Payment basis');end if;
 if actual<>gross then conflicts:=array_append(conflicts,'Payment breakdown differs');end if;
 if pass is null and actual=gross and p_document->>'paymentBreakdownBasis'='customer_gross' then
  estimates:=array_append(estimates,'Assumes no unrecorded pass-through');
 elsif pass is null or p_document->>'marketplaceTaxState'='unknown' then
  revenue_known:=false; missing:=array_append(missing,'Marketplace pass-through');
 elsif p_document->>'marketplaceTaxState'='estimated' then estimates:=array_append(estimates,'Estimated pass-through'); end if;
 if p_document->>'feesComplete' is distinct from 'true' then fee_known:=false;missing:=array_append(missing,'Incomplete fees');end if;
 if jsonb_typeof(p_document->'fees') is distinct from 'array' or jsonb_array_length(p_document->'fees')>50 or jsonb_typeof(p_document->'feesComplete') is distinct from 'boolean' then raise exception 'Invalid financial fee collection' using errcode='22023';end if;
 for fee in select value from jsonb_array_elements(p_document->'fees') loop
  perform public.command63_finance_keys(fee,array['id','category','direction','method','actualMinor','amountMinor','percentage','base','baseMinor','state','source','chargeReference','includes','reverses']);ref:=public.command63_finance_text(fee->'id',120,true);
  if ref=any(ids) then raise exception 'Duplicate financial fee identity' using errcode='22023';end if;ids:=array_append(ids,ref);
  category:=public.command63_finance_text(fee->'category',30,true);method:=public.command63_finance_text(fee->'method',20,true);
  if category not in ('marketplace','payment','advertising','conversion','regulatory','other') or coalesce(fee->>'direction','') not in ('charge','credit') or method not in ('fixed','percentage') then raise exception 'Unsupported financial fee type' using errcode='22023';end if;
  perform public.command63_finance_evidence(fee->'state',fee->'source');fee_amount:=public.command63_finance_number(fee->'actualMinor',true);n:=public.command63_finance_number(fee->'amountMinor',true);base:=public.command63_finance_number(fee->'baseMinor',true);
  source:=public.command63_finance_text(fee->'percentage',24,false);if source is not null and source<>'' and (source!~'^[0-9]+([.][0-9]{1,4})?$' or source::numeric>1000) then raise exception 'Invalid fee estimate percentage' using errcode='22023';end if;
  if fee_amount is null and method='fixed' then fee_amount:=n;end if;
  if fee_amount is null and method='percentage' and source is not null and source<>'' then
   if coalesce(fee->>'base','') not in ('products','seller_gross','custom') then raise exception 'Choose an explicit fee percentage base' using errcode='22023';end if;
   base:=case fee->>'base' when 'products' then products when 'seller_gross' then seller_gross else base end;if base is null then raise exception 'Custom fee base is missing' using errcode='22023';end if;fee_amount:=round(base*source::numeric/100);
  end if;
  if fee_amount>1000000000000 then raise exception 'Fee estimate exceeds supported bounds' using errcode='22023';end if;
  if fee->>'state'<>'unknown' and fee_amount is not null then fees:=fees+fee_amount*case when fee->>'direction'='credit' then -1 else 1 end;end if;
  if fee->>'state'='unknown' or fee_amount is null then
   fee_known:=false;missing:=array_append(missing,'Fee '||ref);fee_amount:=null;
  else
   if fee->>'state'='estimated' or (method='percentage' and fee->>'actualMinor' is null) then estimates:=array_append(estimates,'Fee '||ref);end if;
   if fee->>'direction'='credit' then fee_amount:=-fee_amount;end if;
   categories:=categories||jsonb_build_object(category,coalesce((categories->>category)::numeric,0)+fee_amount);
  end if;
  charges:=charges||jsonb_build_array(jsonb_build_object('id',ref,'minor',fee_amount));
  ref:=public.command63_finance_text(fee->'chargeReference',150,false);if ref is not null and ref<>'' then ref:=lower(btrim(ref));if ref='' or ref=any(refs) then raise exception 'Duplicate marketplace charge reference' using errcode='22023';end if;refs:=array_append(refs,ref);end if;
  if fee?'includes' then if jsonb_typeof(fee->'includes')<>'array' or jsonb_array_length(fee->'includes')>5 then raise exception 'Invalid combined fee inclusions' using errcode='22023';end if;
   if (select count(*) from jsonb_array_elements_text(fee->'includes'))<>(select count(distinct value) from jsonb_array_elements_text(fee->'includes')) then raise exception 'Duplicate combined fee inclusion' using errcode='22023';end if;
   for k in select value from jsonb_array_elements_text(fee->'includes') loop
    if k=category or k not in ('marketplace','payment','advertising','conversion','regulatory','other') or exists(select 1 from jsonb_array_elements(p_document->'fees') other where other->>'id'<>fee->>'id' and other->>'category'=k and other->>'direction'='charge') then raise exception 'Combined marketplace fee would double-count a charge' using errcode='22023';end if;
   end loop;
  end if;
  ref:=public.command63_finance_text(fee->'reverses',120,false);if ref is not null and ref<>'' and (fee->>'direction'<>'credit' or not exists(select 1 from jsonb_array_elements(p_document->'fees') other where other->>'id'=ref and other->>'direction'='charge')) then raise exception 'Fee reversal must identify its original charge' using errcode='22023';end if;
 end loop;
 perform public.command63_finance_keys(p_document->'costs',array['shipping','packaging','other','labour']);
 foreach k in array array['shipping','packaging','other','labour'] loop
  cost:=p_document->'costs'->k;if k='labour' and (cost is null or cost->>'state'='excluded') then continue;end if;
  perform public.command63_finance_keys(cost,array['minor','state','source']);perform public.command63_finance_evidence(cost->'state',cost->'source');n:=public.command63_finance_number(cost->'minor',true);if n is not null and cost->>'state'<>'unknown' then fulfilment:=fulfilment+n;
   if cost->>'state'='estimated' then estimates:=array_append(estimates,k);end if;
  elsif k='other' and n is null and coalesce(cost->>'source','')='' then n:=0;
  else missing:=array_append(missing,k);n:=null;end if;
  components:=components||jsonb_build_object(k,n);
 end loop;
 perform public.command63_finance_keys(p_document->'tax',array['state','minor','source']);state:=p_document#>>'{tax,state}';if coalesce(state,'') not in ('unreviewed','not_applicable','confirmed') then raise exception 'Seller tax review is required' using errcode='22023';end if;
 n:=public.command63_finance_number(p_document#>'{tax,minor}',state<>'confirmed');perform public.command63_finance_text(p_document#>'{tax,source}',300,state='confirmed');if state='confirmed' then seller_tax:=n;elsif state='unreviewed' then estimates:=array_append(estimates,'Tax unreviewed');end if;
 if jsonb_typeof(p_document->'adjustments') is distinct from 'array' or jsonb_array_length(p_document->'adjustments')>50 then raise exception 'Invalid financial adjustments' using errcode='22023';end if;ids:='{}';
 for row in select value from jsonb_array_elements(p_document->'adjustments') loop
  perform public.command63_finance_keys(row,array['id','kind','minor','state','source']);ref:=public.command63_finance_text(row->'id',120,true);if ref=any(ids) then raise exception 'Duplicate adjustment identity' using errcode='22023';end if;ids:=array_append(ids,ref);
  if coalesce(row->>'kind','') not in ('refund','revenue') then raise exception 'Unsupported financial adjustment' using errcode='22023';end if;
  perform public.command63_finance_evidence(row->'state',row->'source');n:=public.command63_finance_number(row->'minor',false,row->>'kind'='revenue');if row->>'state'<>'unknown' then if row->>'state'='estimated' then estimates:=array_append(estimates,'Adjustment');end if;
  if row->>'kind'='refund' then refunds:=refunds+n;else adjustments:=adjustments+n;end if;else revenue_known:=false;missing:=array_append(missing,'Adjustment');end if;
 end loop;
 if p_document?'returnCostCredit' and p_document->'returnCostCredit'<>'null'::jsonb then row:=p_document->'returnCostCredit';perform public.command63_finance_keys(row,array['minor','state','source']);perform public.command63_finance_evidence(row->'state',row->'source');n:=public.command63_finance_number(row->'minor',true);if n is not null and row->>'state'<>'unknown' then return_credit:=n;if row->>'state'='estimated' then estimates:=array_append(estimates,'Return');end if;
 else credit_known:=false;missing:=array_append(missing,'Return credit');end if;if known_cogs and return_credit>cogs then raise exception 'Return cost credit exceeds recorded COGS' using errcode='22023';end if;end if;
 if abs(fees)>1000000000000 or fulfilment>1000000000000 or refunds>1000000000000 or abs(adjustments)>1000000000000 or abs(seller_gross-refunds+adjustments-seller_tax)>1000000000000 or abs(cogs-return_credit+fees+fulfilment)>1000000000000 then raise exception 'Financial aggregate exceeds supported bounds' using errcode='22023';end if;
 if p_document?'settlement' and p_document->'settlement'<>'null'::jsonb then row:=p_document->'settlement';perform public.command63_finance_keys(row,array['minor','state','source','adjustmentMinor','adjustmentSource']);n:=public.command63_finance_number(row->'minor',true);if n is not null then perform public.command63_finance_evidence(row->'state',row->'source');base:=public.command63_finance_number(coalesce(row->'adjustmentMinor','0'::jsonb),false,true);perform public.command63_finance_text(row->'adjustmentSource',300,base<>0);if row->>'state'<>'confirmed' then estimates:=array_append(estimates,'Settlement');end if;
 if fee_known and revenue_known then
  settlement_expected:=seller_gross-refunds+adjustments-fees+base;
  delta:=n-settlement_expected;
  if delta<>0 then conflicts:=array_append(conflicts,'Settlement differs');end if;
 end if;
 if abs(seller_gross-refunds+adjustments-fees+base)>1000000000000 then raise exception 'Settlement exceeds supported bounds' using errcode='22023';end if;end if;end if;
 if p_document?'provenance' and p_document->'provenance'<>'null'::jsonb then row:=p_document->'provenance';perform public.command63_finance_keys(row,array['notes','reconciliationReference']);perform public.command63_finance_text(row->'notes',1000,false);perform public.command63_finance_text(row->'reconciliationReference',300,false);end if;
if revenue_known then revenue:=seller_gross-refunds+adjustments-seller_tax;end if;
 direct:=cogs-return_credit+fees+fulfilment;
 if cardinality(missing)=0 and cardinality(conflicts)=0 then profit:=revenue-direct;end if;
 return jsonb_build_object('productRevenueMinor',products,'orderDiscountMinor',order_discount,'grossCustomerPaymentMinor',actual,
 'expectedGrossMinor',gross,'marketplaceTaxMinor',pass,'sellerRevenueMinor',revenue+seller_tax,'netRevenueMinor',revenue,
 'settlementExpectedMinor',settlement_expected,'settlementDifferenceMinor',delta,'settlementActualMinor',p_document#>'{settlement,minor}',
 'refundMinor',refunds,'fees',charges,'knownFeesMinor',fees,'feesByCategory',categories,'feesMinor',case when fee_known then fees end,
 'fulfilmentCosts',components,'cogsMinor',case when known_cogs and credit_known then cogs-return_credit end,
 'directCostsMinor',case when cardinality(missing)=0 then direct end,
 'contributionMinor',profit,'marginBps',case when revenue>0 then round(profit*10000/revenue) end,
 'partialMinor',case when cardinality(missing)>0 and cardinality(conflicts)=0 then revenue-direct end,
 'unknown',missing,'provisional',estimates,'conflicts',conflicts);
end;$function$;
-- Internal functions run only within the authenticated read facade.
revoke all on function eclipse_finance.nexus_b1_calc(jsonb,jsonb,text) from public, anon, authenticated, service_role;

create function eclipse_finance.nexus_b1_row(o public.orders) returns jsonb
language plpgsql stable set search_path='' as $$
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
 exact:=public.ironclad69_cost_read(o.id);
 select w.costs into frozen from ironclad69.order_average_cost w where order_id=o.id and items_hash=sha256(convert_to(o.items::text,'UTF8'));
 if jsonb_typeof(exact) is distinct from 'array' then raise exception 'Missing acquisition response';end if;
 for ln in select value from jsonb_array_elements(doc->'lines') loop
  item:=o.items->idx; pid:=ln->>'productId';sku:=item->>'sku';quantity:=(ln->>'quantity')::int;
  restricted:=coalesce((item->'snapshot') ?| array['exactUnitIds','matchedSetId'],false) or item ?| array['exactUnitIds','matchedSetId'];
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
   if pick is null and item->>'type'='component' and item->>'currency'='GBP'
    and item#>>'{snapshot,sku}'=sku and item#>>'{snapshot,componentId}'=pid and item#>'{snapshot,stockRequirements}' is null
    and (sku ~ '^AI-[A-Z0-9-]+-S01$' or (pid=sku and pid in ('bleed-cap','bleed-duncan','bleed-premium','bleed-prs','cde-022','cde-047','cde-715p-600'))
     or ('{"AI-TB-CLASSIC-1NF":"bleed-cap","AI-TB-DUNCAN-1NF-150K":"bleed-duncan","AI-TB-PREMIUM-225P-1NF-150K":"bleed-premium","AI-TB-PRS-180PF":"bleed-prs"}'::jsonb->>sku)=pid) then
    estimates:=coalesce(estimates,ironclad69.average_order_lines(o.items,null,true));
    select r into pick from jsonb_array_elements(estimates) r where (r->>'line_index')::int=idx;
    provenance:='current weighted estimate';
   else provenance:='frozen weighted estimate';end if;
   if pick is not null and pick->>'component_id'=pid and (pick->>'quantity')::int=quantity then
    micro:=(pick->>'unit_micro')::numeric;
   elsif pick is not null then problems:=array_append(problems,'Weighted identity mismatch '||idx);end if;
  end if;
  -- A constituent digest cannot identify individual source batches. If any
  -- BOM constituent has untyped opening evidence, fail closed on landed cost.
  aggregate_trace:=coalesce(pick->>'batch_id' like 'constituents:%',false);
  material:=exists(select from ironclad69.opening_evidence e join ironclad69.batches b on b.id=e.batch_id
   where (b.component_id=pid or exists(select from jsonb_array_elements(item#>'{snapshot,stockRequirements}') part where part->>'componentId'=b.component_id))
   and (not confirmed or aggregate_trace or b.id::text=pick->>'batch_id'));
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
   material_minor:=round((ln->>'unitCostMicro')::numeric*quantity/10000);
   if material_minor is not null then material_total:=coalesce(material_total,0)+material_minor;end if;
   provenance:='Material only; full landed acquisition unknown';
  elsif (material and (ln->>'costSource' like 'IRONCLAD %' or aggregate_trace))
    or (aggregate_trace and coalesce(jsonb_array_length(item#>'{snapshot,stockRequirements}'),0)=0) then
   provenance:='Opening or constituent landed provenance unverified';
  end if;
  if provenance in ('Material only; full landed acquisition unknown','Opening or constituent landed provenance unverified') then
   ln:=ln||jsonb_build_object('costState','unknown','unitCostMicro',null,'costSource',provenance,
    'costProvenance',jsonb_build_object('basis','unknown'));
  end if;
  traces:=traces||jsonb_build_array(jsonb_build_object('line',idx,'materialOnlyMinor',material_minor,'source',ln->>'costSource','basis',coalesce(provenance,ln#>>'{costProvenance,basis}','saved or unknown'),'batch',pick->'batch_id','allocationDigest',encode(sha256(convert_to(pick::text,'UTF8')),'hex')));
  doc:=jsonb_set(doc,array['lines',idx::text],ln);idx:=idx+1;
 end loop;
 select * into pack from quartermaster79.packing where order_id=o.id and state='packed';
 select * into post from quartermaster79.postage_evidence where order_id=o.id;
 select * into hist from quartermaster79.historical_packaging where order_id=o.id;
 costs:=jsonb_build_object('packaging',case when pack.actual_material_minor is not null then
   jsonb_build_object('minor',pack.actual_material_minor,'state','confirmed','source','QUARTERMASTER packing '||o.id||' batch '||pack.purchase_id)
  when hist.packaging_minor is not null then jsonb_build_object('minor',hist.packaging_minor,'state',hist.cost_state,'source','QUARTERMASTER historical packaging '||o.id) end,
 'shipping',case when post.minor is not null then jsonb_build_object('minor',post.minor,'state','confirmed','source','QUARTERMASTER postage '||post.id)
  when hist.postage_minor is not null then jsonb_build_object('minor',hist.postage_minor,'state','confirmed','source','QUARTERMASTER historical postage '||o.id) end);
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
 calc:=calc||jsonb_build_object('materialOnlyMinor',material_total);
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
end $$;
revoke all on function eclipse_finance.nexus_b1_row(public.orders) from public,anon,authenticated,service_role;

create function public.command63_financial_nexus(p_order_ids uuid[] default null,p_from date default null,
 p_to date default null,p_expected text default null,p_cursor_day date default null,p_cursor_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' set statement_timeout='8s' as $$
declare
 actor uuid:=public.command63_finance_actor(); report boolean:=p_order_ids is null;
 scope jsonb; rec jsonb; digest text; rows jsonb:='[]'; revision text; groups jsonb; used int:=0;
begin
 if report then
  if p_from is null or p_to is null then raise exception 'Choose a reporting period' using errcode='22023';end if;
  scope:=public.omniscience92_scope(p_from,p_to);
  if (scope->>'orders')::int>500 then raise exception 'Reduce period to 500 sales' using errcode='54000';end if;
 elsif p_from is not null or p_to is not null or cardinality(p_order_ids) not between 1 and 100
 or cardinality(p_order_ids)<>(select count(distinct id) from unnest(p_order_ids) id) then
  raise exception 'Choose 1–100 distinct orders' using errcode='22023';
 end if;
 for rec in select eclipse_finance.nexus_b1_row(o) from public.orders o
 where (not report and o.id=any(p_order_ids)) or (report and o.payment_status in ('paid','partially_refunded','refunded')
 and case when o.sales_channel='WEBSITE' then (o.paid_at at time zone 'Europe/London')::date
 else coalesce(o.order_date,(o.created_at at time zone 'Europe/London')::date) end between p_from and p_to)
 order by o.id limit 501 loop
  digest:=encode(sha256(convert_to(rec::text,'UTF8')),'hex');
  if report then
   rec:=(rec-'savedDocument'-'items'-'document'-'acquisition'-'fulfilment'-'calculation')||jsonb_build_object(
    'contribution',rec#>'{calculation,contributionMinor}','partial',rec#>'{calculation,partialMinor}',
    'acquisition',rec#>'{calculation,cogsMinor}','estimatedCost',exists(select from jsonb_array_elements(rec#>'{document,lines}') l where l->>'costState'='estimated'));
  end if;
  rec:=rec||jsonb_build_object('evidenceVersion',digest);
  used:=used+octet_length(rec::text);
  if used>4194304 then raise exception 'Reduce order scope' using errcode='54000';end if;
  rows:=rows||jsonb_build_array(rec);
 end loop;
 if jsonb_array_length(rows)<>coalesce(cardinality(p_order_ids),(scope->>'orders')::int) then raise exception 'Order scope changed. Reload' using errcode='40001';end if;
 revision:=encode(sha256(convert_to(coalesce(scope::text,'')||rows::text,'UTF8')),'hex');
 if p_expected is not null and revision<>p_expected then raise exception 'Evidence changed. Reload' using errcode='40001';end if;
 if report then
  select coalesce(jsonb_agg(to_jsonb(g) order by currency),'[]') into groups from (
   select r->>'currency' currency,count(*) orders,count(r->>'acquisition') "acquisitionKnown",
    count(*) filter(where (r->>'estimatedCost')::boolean and r->>'acquisition' is not null) "acquisitionEstimated",
    sum((r->>'acquisition')::bigint) "acquisitionMinor",
    count(*) filter(where r->>'kind'='complete') complete,count(*) filter(where r->>'kind'='estimated') estimated,
    count(*) filter(where r->>'kind'='partial') partial,count(*) filter(where r->>'kind'='review') review,
    count(*) filter(where r->>'kind'='unavailable') unavailable,count(*) filter(where r->>'kind' in ('notApplicable','unknown')) "unknown",
    sum((r->>'contribution')::bigint) filter(where r->>'kind'='complete') "completeMinor",
    sum((r->>'contribution')::bigint) filter(where r->>'kind'='estimated') "estimatedMinor"
   from jsonb_array_elements(rows) r where r->>'classifiedTest'='false' group by 1) g;
 end if;
 return jsonb_build_object('version',1,'observedAt',statement_timestamp(),'scopeRevision',revision,
  'page',case when report then public.omniscience74_orders(p_from,p_to,p_cursor_day,p_cursor_id) end,'ledgerRevision',scope->'revision','records',rows,'groups',groups);
end $$;
revoke all on function public.command63_financial_nexus(uuid[],date,date,text,date,uuid) from public,anon,authenticated,service_role;
grant execute on function public.command63_financial_nexus(uuid[],date,date,text,date,uuid) to authenticated;

-- runtime/nexus-ascension/conflicts.sql
do $body$
declare target record; src text; needle text; n integer;
begin
 for target in select * from (values
 ('public.command63_financial_nexus(uuid[],date,date,text,date,uuid)',array['Order scope changed. Reload','Evidence changed. Reload']),
 ('public.command63_financial_save(uuid,bigint,text,uuid,jsonb)',array['Financial request outcome is unresolved','Financial revision changed']),
 ('eclipse_finance.check_recorded_costs(uuid,jsonb)',array['Recorded fulfilment evidence changed. Reload before saving.'])
 ) t(signature,messages) loop
 src:=pg_get_functiondef(target.signature::regprocedure);
 foreach needle in array target.messages loop
  needle:='raise exception '||quote_literal(needle)||' using errcode=''40001''';
  if array_length(string_to_array(src,needle),1)<>2 then raise exception 'Conflict patch source mismatch: %',target.signature; end if;
  src:=replace(src,needle,replace(needle,'''40001''','''PT409'''));
 end loop;
 execute src;
 end loop;
end $body$;

-- First-wave safety overlay. Does not modify any saved financial record.
-- Remove only through a separately accepted provider evidence replacement.
do $hold$
declare src text; anchor text:=' calc:=eclipse_finance.nexus_b1_calc(doc,o.items,o.currency);';
 replacement text:=$patch$ if exists(select from jsonb_array_elements(doc->'fees') fee
   where (fee->>'category'='advertising' or (fee->'includes') ? 'advertising')
   and coalesce(fee->>'source','') like 'Signed eBay Finances evidence%') then
  problems:=array_append(problems,'Signed advertising attribution requires reconciliation');
 end if;
 calc:=eclipse_finance.nexus_b1_calc(doc,o.items,o.currency);$patch$;
begin
 src:=pg_get_functiondef('eclipse_finance.nexus_b1_row(public.orders)'::regprocedure);
 if array_length(string_to_array(src,anchor),1)<>2 then raise exception 'First-wave provider hold source mismatch';end if;
 execute replace(src,anchor,replacement);
end $hold$;


do $checks$
begin
 if (select orders_hash from pg_temp.nexus_release_baseline) is distinct from (select md5(string_agg(to_jsonb(o)::text,',' order by id)) from public.orders o) or (select finance_hash from pg_temp.nexus_release_baseline) is distinct from (select md5(string_agg(to_jsonb(f)::text,',' order by order_id)) from public.order_financial_records f) then raise exception 'Business row fingerprint changed';end if;
 if has_function_privilege('anon','public.command63_financial_nexus(uuid[],date,date,text,date,uuid)','execute') or has_function_privilege('service_role','public.command63_financial_nexus(uuid[],date,date,text,date,uuid)','execute') or not has_function_privilege('authenticated','public.command63_financial_nexus(uuid[],date,date,text,date,uuid)','execute') then raise exception 'Facade ACL mismatch';end if;
 if exists(select 1 from pg_proc p where p.oid in ('eclipse_finance.nexus_b1_calc(jsonb,jsonb,text)'::regprocedure,'eclipse_finance.nexus_b1_row(public.orders)'::regprocedure) and (has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute') or has_function_privilege('service_role',p.oid,'execute'))) then raise exception 'Private ACL mismatch';end if;
 if position('PT409' in pg_get_functiondef('public.command63_financial_save(uuid,bigint,text,uuid,jsonb)'::regprocedure))=0 or position('Signed advertising attribution requires reconciliation' in pg_get_functiondef('eclipse_finance.nexus_b1_row(public.orders)'::regprocedure))=0 then raise exception 'Expected corrections absent';end if;
end $checks$;
