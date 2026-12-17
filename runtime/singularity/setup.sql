-- Disposable GitHub runner only, extending the pooled packing and order fixtures.
alter table marketplace116a.buyer_links add column order_id uuid;
alter table public.orders add column order_date date, add column created_at timestamptz;
alter table quartermaster79.postage_evidence add column minor bigint, add column id uuid;
create table public.admin_members(user_id uuid primary key);
insert into public.admin_members values(public.command63_finance_actor());
create table marketplace116.automation(operation text primary key,enabled boolean,minutes int,last_success timestamptz,last_error text,failures int,next_due timestamptz);
insert into marketplace116.automation select unnest(array['Listing stock','Order import','Financial reconciliation','Order retrieval','Financial retrieval','Dispatch']),true,5,now(),null,0,now()+interval '5 minutes';
create table marketplace116a.capabilities(operation text,authorizer uuid,evidence text);
insert into marketplace116a.capabilities select operation,public.command63_finance_actor(),'NEXUS verified seller scope '||md5('fixture') from marketplace116.automation;
create table marketplace116a.jobs(id uuid primary key,operation text, status text,lease_until timestamptz);
alter table marketplace116a.provider_intent alter column id set default gen_random_uuid(),add column operation text, add column subject text,add column item text,add column revision text,add column quantity int,add column attempted_at timestamptz default clock_timestamp(),add column confirmed_at timestamptz,add column receipt text,add column job uuid;
create unique index pending_test on marketplace116a.provider_intent(operation,subject,item) where confirmed_at is null;
alter table marketplace116.activity add column at timestamptz default clock_timestamp();
create function marketplace116a.privacy_scope_ready() returns boolean language sql as 'select true';
create table marketplace116.financial_evidence(env text,subject text,transaction_id text,source jsonb, attribution_state text, attributed_at timestamptz);
create function ironclad69.nexus_acquisition(o public.orders,doc jsonb) returns jsonb language sql as $$select jsonb_build_object('document',doc,'traces','[]'::jsonb,'issues','[]'::jsonb)$$;
create function omniscience92_scope(date,date) returns jsonb language sql as $$select jsonb_build_object('orders',count(*),'revision','ledger') from public.orders where order_date between $1 and $2$$;
create function omniscience74_orders(date,date,date,uuid) returns jsonb language sql as $$select '{"rows":[]}'::jsonb$$;
CREATE OR REPLACE FUNCTION public.command63_finance_keys(p_object jsonb, p_allowed text[])
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
begin
 if jsonb_typeof(p_object) is distinct from 'object' or exists(select 1 from jsonb_object_keys(p_object) k where not(k=any(p_allowed))) then
  raise exception 'Unsupported financial object or field' using errcode='22023';
 end if;
end;$function$

;
CREATE OR REPLACE FUNCTION public.command63_finance_text(p_value jsonb, p_max integer, p_required boolean DEFAULT false)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare v text; units integer;
begin
 if p_value is null or p_value='null'::jsonb then if p_required then raise exception 'Financial evidence text is required' using errcode='22023';end if;return null;end if;
 if jsonb_typeof(p_value)<>'string' then raise exception 'Financial text must be a string' using errcode='22023';end if;
 v:=p_value#>>'{}';
 -- Match JavaScript/HTML UTF-16 length, including supplementary characters.
 units:=length(v)+length(regexp_replace(v,U&'[^\+010000-\+10FFFF]','','g'));
 if units>p_max or p_required and length(btrim(v))=0 then raise exception 'Financial text exceeds its limit or is blank' using errcode='22023';end if;
 return v;
end;$function$

;
CREATE OR REPLACE FUNCTION public.command63_finance_number(p_value jsonb, p_nullable boolean DEFAULT false, p_signed boolean DEFAULT false, p_micro boolean DEFAULT false)
 RETURNS bigint
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare v numeric; ceiling numeric:=case when p_micro then 100000000000000 else 1000000000000 end;
begin
 if p_value is null or p_value='null'::jsonb then if p_nullable then return null;end if;raise exception 'Financial amount is required' using errcode='22023';end if;
 if jsonb_typeof(p_value)<>'number' or (p_value#>>'{}')!~'^-?[0-9]+$' then raise exception 'Financial amounts require integer minor units' using errcode='22023';end if;
 v:=(p_value#>>'{}')::numeric;
 if v>ceiling or v<(case when p_signed then -ceiling else 0 end) then raise exception 'Financial amount outside supported range' using errcode='22023';end if;
 return v::bigint;
end;$function$

;
CREATE OR REPLACE FUNCTION public.command63_finance_evidence(p_state jsonb, p_source jsonb, p_excluded boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare state text:=public.command63_finance_text(p_state,30,true);
begin
 if p_excluded and state='excluded' then return;end if;
 if state not in ('unknown','estimated','confirmed') then raise exception 'Unsupported financial evidence state' using errcode='22023';end if;
 perform public.command63_finance_text(p_source,300,state='confirmed');
end;$function$

;
CREATE OR REPLACE FUNCTION eclipse_finance.valid_snapshot(p_document jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare snap jsonb:=p_document->'fulfilmentSnapshot'; item jsonb; total bigint:=0; ids text[]:='{}'; key text;
begin
 if snap is null then return;end if;
 perform public.command63_finance_keys(snap,array['presetId','presetName','libraryRevision','items']);
 if not eclipse_finance.item_id(snap->>'presetId') then raise exception 'Invalid preset snapshot' using errcode='22023';end if;
 perform public.command63_finance_text(snap->'presetName',60,true);
 perform eclipse_finance.whole(snap->'libraryRevision',0,99999999);
 if jsonb_typeof(snap->'items') is distinct from 'array' or jsonb_array_length(snap->'items') not between 1 and 20 then
  raise exception 'Invalid snapshot item count' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(snap->'items') loop
  perform public.command63_finance_keys(item,array['id','name','unitMinor','quantity']);
  key:=item->>'id';if not eclipse_finance.item_id(key) or key=any(ids) then
   raise exception 'Invalid or duplicate snapshot item' using errcode='22023';end if;
  ids:=array_append(ids,key);perform public.command63_finance_text(item->'name',60,true);
  total:=total+eclipse_finance.whole(item->'unitMinor',0,99999)::bigint*eclipse_finance.whole(item->'quantity',1,99);
 end loop;
 if total is distinct from public.command63_finance_number(p_document#>'{costs,packaging,minor}',true)
  or coalesce(p_document#>>'{costs,packaging,state}','') not in ('estimated','confirmed') then
  raise exception 'Packaging total and evidence must match the snapshot' using errcode='22023';end if;
end $function$

;
CREATE OR REPLACE FUNCTION eclipse_finance.nexus_b1_calc(p_document jsonb, p_items jsonb, p_currency text)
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
end;$function$

;
CREATE OR REPLACE FUNCTION marketplace116.d4_is_ad(s jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select coalesce(s->>'feeType' in ('AD_FEE','PROMOTED_LISTING_FEE','PROMOTED_LISTINGS_FEE') or s->>'type' in ('Ad fee','Ad fee (billing)'),false)
$function$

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
 if credit_count>0 then reasons:=array_append(reasons,'credit-relationship-and-completeness-unverified');end if;
 return jsonb_build_object('status',case when credit_count>0 then 'review' when n=0 then 'not-applicable' when checked=n then 'linked-amount' else 'review' end,
 'signedFees',n,'linkedFees',checked,'linkedMinor',case when checked>0 then total end,'completeCoverage',false,'reasons',to_jsonb(reasons),'fees',detail,
 'creditEvidence',jsonb_build_object('observations',credit_count,'linkedObservations',credit_linked,'unresolvedObservations',credit_unresolved,'observedCreditMinor',credit_minor,'netFeeMinor',null,'completeCoverage',false));
end $function$

;
CREATE OR REPLACE FUNCTION eclipse_finance.nexus_ad_policy(p_order uuid, p_document jsonb, p_preview jsonb)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare f jsonb; ref text; seen text[]:='{}'; ids text[]; n int:=0;
begin
 if p_preview->>'status'='not-applicable' then return 'normal';end if;
 if p_preview->>'status' not in ('review','linked-amount') or p_preview->>'status' is null then return 'hold';end if;
 if jsonb_typeof(p_preview->'reasons') is distinct from 'array' then return 'hold';end if;
 if exists(select from jsonb_array_elements_text(p_preview->'reasons') r where r not in ('seller-link-missing','source-not-retained','source-identity-missing','attribution-unverified')) then return 'hold';end if;
 if coalesce((p_preview#>>'{creditEvidence,observations}')::bigint,0)>0 then return 'hold';end if;
 for f in select value from jsonb_array_elements(p_document->'fees') where (value->>'category'='advertising' or (value->'includes')?'advertising') and value->>'source' like 'Signed eBay%' loop
  n:=n+1;
  if f->>'category' is distinct from 'advertising' or f->>'direction' is distinct from 'charge' or f->>'state' is distinct from 'confirmed'
    or coalesce(f->>'actualMinor','')!~'^[1-9][0-9]{0,11}$' or f->>'source' not like 'Signed eBay Finances evidence · %' or coalesce(jsonb_array_length(f->'includes'),0)<>0 then return 'hold';end if;
  ids:=array(select trim(z) from regexp_split_to_table(substring(f->>'source' from length('Signed eBay Finances evidence · ')+1),',') z);
  if cardinality(ids) not between 1 and 50 then return 'hold';end if;
  foreach ref in array ids loop
   if ref!~'^[A-Za-z0-9_-]{1,120}$' or ref=any(seen) then return 'hold';end if;
   seen:=array_append(seen,ref);
   if exists(select from public.order_financial_records s cross join lateral jsonb_array_elements(s.document->'fees') other where s.order_id<>p_order and other->>'source' like 'Signed eBay Finances evidence · %' and ref=any(array(select trim(z) from regexp_split_to_table(substring(other->>'source' from length('Signed eBay Finances evidence · ')+1),',') z))) then return 'hold';end if;
  end loop;
 end loop;
 if n=0 then return 'hold';end if;
 return 'provisional';
end $function$

;
CREATE OR REPLACE FUNCTION quartermaster79.nexus_fulfilment(o orders)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
 problems text[]:='{}';
 pack quartermaster79.packing%rowtype; post quartermaster79.postage_evidence%rowtype;
 hist quartermaster79.historical_packaging%rowtype; src jsonb; costs jsonb:='{}';
 blank jsonb:='{"state":"unknown","minor":null,"source":""}';

begin
 select * into pack from quartermaster79.packing where order_id=o.id and state='packed';
 select * into post from quartermaster79.postage_evidence where order_id=o.id;
 select * into hist from quartermaster79.historical_packaging where order_id=o.id;
 costs:=jsonb_build_object('packaging',case when pack.actual_material_minor is not null then
   jsonb_build_object('minor',pack.actual_material_minor,'state','confirmed','source','QUARTERMASTER packing '||o.id||' batch '||pack.purchase_id)
  when hist.packaging_minor is not null then jsonb_build_object('minor',hist.packaging_minor,'state',hist.cost_state,'source','QUARTERMASTER historical packaging '||o.id) end,
 'shipping',case when post.minor is not null then jsonb_build_object('minor',post.minor,'state','confirmed','source','QUARTERMASTER postage '||post.id)
  when hist.postage_minor is not null then jsonb_build_object('minor',hist.postage_minor,'state','confirmed','source','QUARTERMASTER historical postage '||o.id) end);
 if (pack.actual_material_minor is not null and hist.packaging_minor is not null and pack.actual_material_minor<>hist.packaging_minor)
   or (post.minor is not null and hist.postage_minor is not null and post.minor<>hist.postage_minor) then
   problems:=array_append(problems,'Conflicting QUARTERMASTER sources');
 end if;
 return costs||jsonb_build_object('orderId',o.id,'issues',problems,'orderStatus',o.status,
  'payment',o.payment_status,'trackingRecorded',nullif(trim(pack.tracking),'') is not null,
  'revision',encode(sha256(convert_to(jsonb_build_array(o.id,o.status,o.payment_status,o.refunded_pence,
    to_jsonb(pack),to_jsonb(post),to_jsonb(hist))::text,'UTF8')),'hex'));
end $function$

;
