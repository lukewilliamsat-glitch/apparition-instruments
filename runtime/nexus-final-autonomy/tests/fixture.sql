-- Synthetic PostgreSQL only. One isolated, rolled-back database. No remote dependencies.
begin;
create role anon; create role authenticated; create role service_role;
create schema auth; create schema marketplace116; create schema marketplace116a; create schema ironclad69;
create schema eclipse_finance; create schema quartermaster79; create schema watchtower_b;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.admin_members(user_id uuid primary key);
create table public.orders(id uuid primary key, request_id uuid unique, sales_channel text, currency text, payment_status text,refunded_pence bigint default 0,
 stripe_payment_intent_id text,external_reference text unique, order_date date default current_date, items jsonb, subtotal_pence bigint,delivery_pence bigint,total_pence bigint,
 latest_refund_at timestamptz,paid_at timestamptz default now()-interval '3 days',updated_at timestamptz,status text default 'completed',
 fulfillment_applied_at timestamptz default now());
create table public.order_financial_records(order_id uuid primary key,revision bigint,order_basis_hash text,document jsonb,updated_at timestamptz default now(),updated_by uuid);
create table public.order_financial_requests(actor_id uuid,request_id uuid,order_id uuid,payload_hash text,result jsonb,primary key(actor_id,request_id));
create table public.order_financial_revisions(order_id uuid,revision bigint,actor_id uuid,request_id uuid,before_document jsonb,after_document jsonb,order_basis_hash text,primary key(order_id,revision));
create table marketplace116.connection(env text,subject text,expires_at timestamptz);
create table marketplace116.link(order_id uuid unique,env text,subject text,ref text,primary key(env,subject,ref));
create table marketplace116.financial_evidence(env text,subject text,transaction_id text,source jsonb,observed_at timestamptz default now(),attribution_state text default 'legacy',attributed_at timestamptz,primary key(env,subject,transaction_id));
create table marketplace116.activity(actor uuid not null,env text,action text,data jsonb);
create table marketplace116.automation(operation text primary key,enabled boolean default false,minutes integer default 5,revision int default 1,last_success timestamptz,last_error text,next_due timestamptz,failures int default 0);
create table marketplace116a.jobs(id uuid primary key default gen_random_uuid(),operation text,status text,due_at timestamptz,lease_until timestamptz,code text,started_at timestamptz,finished_at timestamptz,unique(operation,due_at));
create unique index jobs_one on marketplace116a.jobs(operation) where status in ('queued','running');
create table marketplace116a.capabilities(operation text primary key,authorizer uuid);
create table marketplace116a.order_archive(order_id uuid);
create table marketplace116a.buyer_links(order_id uuid,identity_key text);
create table marketplace116a.privacy_events(outcome text,matched_orders uuid[]);
create table marketplace116.catalogue(listing text,sku text);
create table marketplace116.mapping(env text,subject text);
create table marketplace116a.import_attempts(id uuid primary key,actor uuid,subject text,provider_ref text,stock text,state text default 'pending',code text,order_id uuid,order_reference text,created_at timestamptz default now(),finished_at timestamptz);
create table marketplace116a.commercial_tickets(id uuid primary key,proof jsonb,receipt jsonb);
create table watchtower_b.test_orders(order_id uuid);
create table ironclad69.order_average_cost(order_id uuid);
create table ironclad69.batches(id int,component_id text,remaining int,quantity int,origin text,cost_minor int,receipt_id int,line_id int,cost_evidence_date date,evidence text);
create table ironclad69.receipts(id int,po_id int);
create table ironclad69.purchase_orders(id int,state text);
create table ironclad69.purchase_lines(id int,po_id int,component_id text,received int,quantity int);
create table ironclad69.opening_evidence(batch_id int,total_minor int,effective_date date,evidence text);
create table ironclad69.pool_before_change(component_id text,transaction_id xid8,pool jsonb);
create table ironclad69.movements(component_id text,previous int,resulting int,delta int,kind text,created_at timestamptz default now());
create table public.components(id text,sku text);
create table public.assemblies(id text,sku text);
create table public.inventory(component_id text primary key,quantity int,updated_at timestamptz);
create table quartermaster79.packing(order_id uuid);
create table quartermaster79.postage_evidence(order_id uuid);
create table quartermaster79.historical_packaging(order_id uuid);
create table public.fixture_cost_evidence(order_id uuid primary key,evidence jsonb);
create function public.command63_financial_evidence(p uuid) returns jsonb language sql stable as $$select evidence from public.fixture_cost_evidence where order_id=p$$;
create function ironclad69.nexus_stock(p text) returns jsonb language sql stable as $$
 select jsonb_build_object('onHand',quantity,'available',quantity,'balanceDelta',0,'reservationIntegrity','consistent','coverage','full') from public.inventory where component_id=p
$$;
create function public.fixture_check(ok boolean,note text) returns void language plpgsql as $$begin if ok is not true then raise exception 'Acceptance failed - %',note; end if;end$$;

-- Exact readbacks of the canonical validator, ledger, inventory and acquisition routines.
CREATE OR REPLACE FUNCTION public.command63_finance_actor()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare actor uuid:=auth.uid();begin if actor is null or not exists(select 1 from public.admin_members m where m.user_id=actor) then raise exception 'Admin membership required' using errcode='42501';end if;return actor;end;$function$;
CREATE OR REPLACE FUNCTION public.command63_finance_basis(p_order orders)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
 select encode(sha256(convert_to(jsonb_build_object('items',p_order.items,'currency',p_order.currency,'subtotal',p_order.subtotal_pence,'delivery',p_order.delivery_pence,'total',p_order.total_pence,'channel',p_order.sales_channel,'payment',p_order.payment_status,'refund',p_order.refunded_pence,'refund_at',p_order.latest_refund_at)::text,'UTF8')),'hex');
$function$;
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
end;$function$;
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
end;$function$;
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
end;$function$;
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
end;$function$;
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
end $function$;
CREATE OR REPLACE FUNCTION eclipse_finance.check_recorded_costs(p_order uuid, p_document jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare evidence jsonb; prior jsonb; key text; proposed jsonb; current_row jsonb;
begin
 select document into prior from public.order_financial_records where order_id=p_order;
 for key in select unnest(array['packaging','shipping']) loop
  proposed:=p_document->'costs'->key;
  if proposed is not distinct from prior->'costs'->key then continue;end if;
  if (key='packaging' and proposed->>'source' like 'QUARTERMASTER packing %')
    or (key='shipping' and proposed->>'source' like 'QUARTERMASTER postage %')
    or (key='packaging' and proposed->>'source' like 'QUARTERMASTER historical packaging %')
    or (key='shipping' and proposed->>'source' like 'QUARTERMASTER historical postage %') then
   -- Lock the mutable source records through the save to prevent racing corrections.
   perform 1 from quartermaster79.packing where order_id=p_order for share;
   perform 1 from quartermaster79.postage_evidence where order_id=p_order for share;
   perform 1 from quartermaster79.historical_packaging where order_id=p_order for share;
   if evidence is null then evidence:=public.command63_financial_evidence(p_order);end if;
   current_row:=evidence->key;
   if proposed is distinct from current_row then
    raise exception 'Recorded fulfilment evidence changed. Reload before saving.' using errcode='PT409';
   end if;
  end if;
 end loop;
end $function$;
CREATE OR REPLACE FUNCTION public.command63_finance_validate(p_document jsonb, p_items jsonb, p_currency text)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare row jsonb; original jsonb; fee jsonb; cost jsonb; i integer:=0; ids text[]:='{}'; refs text[]:='{}'; ref text; category text; k text; method text; state text; n numeric; q bigint; unit numeric; line_discount numeric; products numeric:=0; cogs numeric:=0; known_cogs boolean:=true; order_discount numeric:=0; postage numeric; actual numeric; pass numeric; seller_gross numeric; fees numeric:=0; fulfilment numeric:=0; refunds numeric:=0; adjustments numeric:=0; return_credit numeric:=0; seller_tax numeric:=0; rate numeric; fee_amount numeric; base numeric; source text; stock_basis text;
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
  if n is null or row->>'costState'='unknown' then known_cogs:=false;else cogs:=cogs+round(n*q/10000);end if;
  if row?'costProvenance' and row->'costProvenance'<>'null'::jsonb then
   cost:=row->'costProvenance';perform public.command63_finance_keys(cost,array['basis','purchaseReference','acquiredAt','originalCurrency','originalUnitCostMicro','gbpPerOriginalRateMicro','exchangeRateSource','notes']);stock_basis:=public.command63_finance_text(cost->'basis',40,true);
   if stock_basis not in ('unknown','current_estimate','assembly_estimate','historical_snapshot','manual_evidenced') or row->>'costState'='confirmed' and stock_basis in ('unknown','current_estimate','assembly_estimate') then raise exception 'Current reference costs cannot be confirmed historical COGS' using errcode='22023';end if;
   perform public.command63_finance_text(cost->'purchaseReference',300,false);perform public.command63_finance_text(cost->'notes',1000,false);source:=public.command63_finance_text(cost->'acquiredAt',10,false);if source is not null and source<>'' then if source!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Invalid acquisition date' using errcode='22023';end if;perform source::date;end if;
   source:=public.command63_finance_text(cost->'originalCurrency',3,false);if source is not null and source not in ('GBP','EUR','USD') then raise exception 'Unsupported historical acquisition currency' using errcode='22023';end if;
   perform public.command63_finance_number(cost->'originalUnitCostMicro',true,false,true);n:=public.command63_finance_number(cost->'gbpPerOriginalRateMicro',true,false,true);
   if source in ('EUR','USD') and (n is null or n<=0) then raise exception 'Historical exchange-rate provenance is required' using errcode='22023';end if;
   perform public.command63_finance_text(cost->'exchangeRateSource',300,source in ('EUR','USD'));
  end if;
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
  perform public.command63_finance_keys(cost,array['minor','state','source']);perform public.command63_finance_evidence(cost->'state',cost->'source');n:=public.command63_finance_number(cost->'minor',true);if n is not null and cost->>'state'<>'unknown' then fulfilment:=fulfilment+n;end if;
 end loop;
 perform public.command63_finance_keys(p_document->'tax',array['state','minor','source']);state:=p_document#>>'{tax,state}';if coalesce(state,'') not in ('unreviewed','not_applicable','confirmed') then raise exception 'Seller tax review is required' using errcode='22023';end if;
 n:=public.command63_finance_number(p_document#>'{tax,minor}',state<>'confirmed');perform public.command63_finance_text(p_document#>'{tax,source}',300,state='confirmed');if state='confirmed' then seller_tax:=n;end if;
 if jsonb_typeof(p_document->'adjustments') is distinct from 'array' or jsonb_array_length(p_document->'adjustments')>50 then raise exception 'Invalid financial adjustments' using errcode='22023';end if;ids:='{}';
 for row in select value from jsonb_array_elements(p_document->'adjustments') loop
  perform public.command63_finance_keys(row,array['id','kind','minor','state','source']);ref:=public.command63_finance_text(row->'id',120,true);if ref=any(ids) then raise exception 'Duplicate adjustment identity' using errcode='22023';end if;ids:=array_append(ids,ref);
  if coalesce(row->>'kind','') not in ('refund','revenue') then raise exception 'Unsupported financial adjustment' using errcode='22023';end if;
  perform public.command63_finance_evidence(row->'state',row->'source');n:=public.command63_finance_number(row->'minor',false,row->>'kind'='revenue');if row->>'state'<>'unknown' then if row->>'kind'='refund' then refunds:=refunds+n;else adjustments:=adjustments+n;end if;end if;
 end loop;
 if p_document?'returnCostCredit' and p_document->'returnCostCredit'<>'null'::jsonb then row:=p_document->'returnCostCredit';perform public.command63_finance_keys(row,array['minor','state','source']);perform public.command63_finance_evidence(row->'state',row->'source');n:=public.command63_finance_number(row->'minor',true);if n is not null and row->>'state'<>'unknown' then return_credit:=n;end if;if known_cogs and return_credit>cogs then raise exception 'Return cost credit exceeds recorded COGS' using errcode='22023';end if;end if;
 if abs(fees)>1000000000000 or fulfilment>1000000000000 or refunds>1000000000000 or abs(adjustments)>1000000000000 or abs(seller_gross-refunds+adjustments-seller_tax)>1000000000000 or abs(cogs-return_credit+fees+fulfilment)>1000000000000 then raise exception 'Financial aggregate exceeds supported bounds' using errcode='22023';end if;
 if p_document?'settlement' and p_document->'settlement'<>'null'::jsonb then row:=p_document->'settlement';perform public.command63_finance_keys(row,array['minor','state','source','adjustmentMinor','adjustmentSource']);n:=public.command63_finance_number(row->'minor',true);if n is not null then perform public.command63_finance_evidence(row->'state',row->'source');base:=public.command63_finance_number(coalesce(row->'adjustmentMinor','0'::jsonb),false,true);perform public.command63_finance_text(row->'adjustmentSource',300,base<>0);if abs(seller_gross-refunds+adjustments-fees+base)>1000000000000 then raise exception 'Settlement exceeds supported bounds' using errcode='22023';end if;end if;end if;
 if p_document?'provenance' and p_document->'provenance'<>'null'::jsonb then row:=p_document->'provenance';perform public.command63_finance_keys(row,array['notes','reconciliationReference']);perform public.command63_finance_text(row->'notes',1000,false);perform public.command63_finance_text(row->'reconciliationReference',300,false);end if;
end;$function$;
CREATE OR REPLACE FUNCTION public.command63_financial_save(p_order_id uuid, p_expected_revision bigint, p_order_basis_hash text, p_request_id uuid, p_document jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET lock_timeout TO '1s'
 SET statement_timeout TO '5s'
AS $function$
declare actor uuid:=public.command63_finance_actor();o public.orders%rowtype;f public.order_financial_records%rowtype;r public.order_financial_requests%rowtype;digest text;basis text;v_result jsonb;prior jsonb;inserted integer;next_revision bigint;
begin
 if p_request_id is null or p_order_id is null or p_expected_revision is null or p_expected_revision not between 0 and 999999999 or p_order_basis_hash is null or p_order_basis_hash!~'^[a-f0-9]{64}$' or p_document is null or octet_length(convert_to(p_document::text,'UTF8'))>32768 then raise exception 'Invalid financial mutation identity or bounds' using errcode='22023';end if;
 digest:=encode(sha256(convert_to(jsonb_build_object('order',p_order_id,'expectedRevision',p_expected_revision,'orderBasis',p_order_basis_hash,'document',p_document)::text,'UTF8')),'hex');
 insert into public.order_financial_requests(actor_id,request_id,order_id,payload_hash) values(actor,p_request_id,p_order_id,digest) on conflict(actor_id,request_id) do nothing;get diagnostics inserted=row_count;
 if inserted=0 then
  select * into r from public.order_financial_requests where actor_id=actor and request_id=p_request_id for update;
  if r.payload_hash is distinct from digest or r.order_id is distinct from p_order_id then raise exception 'Financial request identity was reused with different inputs' using errcode='22023';end if;
  if r.result is null then raise exception 'Financial request outcome is unresolved' using errcode='PT409';end if;
  return r.result||jsonb_build_object('idempotent',true);
 end if;
 select * into o from public.orders where id=p_order_id for share;
 if not found or (o.sales_channel='WEBSITE' and (o.paid_at is null or o.stripe_payment_intent_id is null or o.payment_status not in ('paid','partially_refunded','refunded'))) then raise exception 'A recorded external sale or verified website payment is required' using errcode='22023';end if;
 perform eclipse_finance.check_recorded_costs(p_order_id,p_document);perform public.command63_finance_validate(p_document,o.items,o.currency);basis:=public.command63_finance_basis(o);
 select * into f from public.order_financial_records where order_id=p_order_id for update;
 if basis<>p_order_basis_hash then v_result:=jsonb_build_object('version',1,'outcome','order-conflict','orderId',p_order_id,'requestId',p_request_id,'revision',coalesce(f.revision,0),'orderBasisHash',basis);
 elsif f.order_id is not null and f.revision<>p_expected_revision or f.order_id is null and p_expected_revision<>0 then v_result:=jsonb_build_object('version',1,'outcome','conflict','orderId',p_order_id,'requestId',p_request_id,'revision',coalesce(f.revision,0),'orderBasisHash',basis);
 elsif f.order_id is not null and f.document=p_document and f.order_basis_hash=basis then v_result:=jsonb_build_object('version',1,'outcome','committed','unchanged',true,'orderId',p_order_id,'requestId',p_request_id,'revision',f.revision,'orderBasisHash',basis,'updatedAt',f.updated_at,'updatedBy',actor,'document',f.document);
 else
  if f.order_id is null then
   insert into public.order_financial_records(order_id,revision,document,order_basis_hash,updated_by) values(p_order_id,1,p_document,basis,actor) on conflict(order_id) do nothing returning * into f;get diagnostics inserted=row_count;
   if inserted=0 then select * into f from public.order_financial_records where order_id=p_order_id for update;v_result:=jsonb_build_object('version',1,'outcome','conflict','orderId',p_order_id,'requestId',p_request_id,'revision',f.revision,'orderBasisHash',basis);else next_revision:=1;prior:=null;end if;
  else
   prior:=f.document;next_revision:=f.revision+1;
   update public.order_financial_records set revision=next_revision,document=p_document,order_basis_hash=basis,updated_at=clock_timestamp(),updated_by=actor where order_id=p_order_id and revision=p_expected_revision returning * into f;
   if not found then raise exception 'Financial revision changed' using errcode='PT409';end if;
  end if;
  if v_result is null then
   insert into public.order_financial_revisions(order_id,revision,actor_id,request_id,before_document,after_document,order_basis_hash) values(p_order_id,next_revision,actor,p_request_id,prior,p_document,basis);
   v_result:=jsonb_build_object('version',1,'outcome','committed','unchanged',false,'orderId',p_order_id,'requestId',p_request_id,'revision',next_revision,'orderBasisHash',basis,'updatedAt',f.updated_at,'updatedBy',actor,'document',p_document);
  end if;
 end if;
 update public.order_financial_requests set result=v_result||jsonb_build_object('idempotent',false) where actor_id=actor and request_id=p_request_id;
 return v_result||jsonb_build_object('idempotent',false);
end;$function$;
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
   IF doc#>>ARRAY['costs',key,'state']='unknown' AND doc#>>ARRAY['costs',key,'minor'] IS NULL AND selected->>'state'='confirmed'
    AND jsonb_typeof(selected->'minor')='number' AND selected->>'minor'~'^[0-9]{1,10}$'
    AND (key='packaging' AND selected->>'source' LIKE 'QUARTERMASTER packing %' OR key='packaging' AND selected->>'source' LIKE 'QUARTERMASTER historical packaging %'
     OR key='shipping' AND selected->>'source' LIKE 'QUARTERMASTER postage %' OR key='shipping' AND selected->>'source' LIKE 'QUARTERMASTER historical postage %')
   THEN doc:=jsonb_set(doc,ARRAY['costs',key],selected,false);END IF;
  END LOOP;
 END IF;
 RETURN doc;
END $function$;
CREATE OR REPLACE FUNCTION marketplace116.d4_is_ad(s jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select coalesce(s->>'feeType' in ('AD_FEE','PROMOTED_LISTING_FEE','PROMOTED_LISTINGS_FEE') or s->>'type' in ('Ad fee','Ad fee (billing)'),false)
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
CREATE OR REPLACE FUNCTION public.apply_order_inventory(p_items jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare item jsonb; part jsonb; wanted record; quantity_needed bigint;
 required_stock jsonb:='{}'::jsonb; component_id text; item_quantity bigint;
begin
 for item in select value from jsonb_array_elements(p_items) loop
  if (item->>'quantity') !~ '^[1-9][0-9]*$' then
   raise exception 'Invalid saved Order quantity' using errcode='22023'; end if;
  item_quantity:=(item->>'quantity')::bigint;
  if item->>'type' in ('kit','assembly') then
   if jsonb_typeof(item->'snapshot'->'stockRequirements')<>'array' then
    raise exception 'Kit has no validated physical requirements' using errcode='22023'; end if;
   for part in select value from jsonb_array_elements(item->'snapshot'->'stockRequirements') loop
    component_id:=part->>'componentId';
    if component_id is null or (part->>'quantity') !~ '^[1-9][0-9]*$' then
     raise exception 'Invalid kit physical requirement' using errcode='22023'; end if;
    quantity_needed:=(part->>'quantity')::bigint*item_quantity;
    required_stock:=jsonb_set(required_stock,array[component_id],
     to_jsonb(coalesce((required_stock->>component_id)::bigint,0)+quantity_needed),true);
   end loop;
  elsif item->>'type'='component' then
   component_id:=item->>'productId';
   if component_id is null or component_id='' then
    raise exception 'Component identity is missing from Order' using errcode='22023'; end if;
   required_stock:=jsonb_set(required_stock,array[component_id],
    to_jsonb(coalesce((required_stock->>component_id)::bigint,0)+item_quantity),true);
  else
   raise exception 'Unsupported Order item' using errcode='22023';
  end if;
 end loop;
 if required_stock='{}'::jsonb then raise exception 'Order has no physical requirements' using errcode='22023'; end if;
 -- Conditional UPDATE locks each stock row. A failed update rolls back every prior deduction.
 for wanted in select key,value from jsonb_each_text(required_stock) order by key loop
  update public.inventory inventory_row set quantity=inventory_row.quantity-wanted.value::bigint,updated_at=now()
   where inventory_row.component_id=wanted.key and inventory_row.quantity>=wanted.value::bigint;
  if not found then raise exception 'Insufficient stock for paid Order; manual fulfilment required' using errcode='22023'; end if;
 end loop;
end;
$function$;
CREATE OR REPLACE FUNCTION marketplace116a.import_attempt_result(a marketplace116a.import_attempts)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object('requestId',a.id,'ref',a.provider_ref,'state',a.state,'code',a.code,
   'id',a.order_id,'reference',a.order_reference,'at',coalesce(a.finished_at,a.created_at))
$function$;
CREATE OR REPLACE FUNCTION public.marketplace116c_import_attempts(p_actor uuid, p_subject text, p_action text, p_rows jsonb DEFAULT '[]'::jsonb, p_id uuid DEFAULT NULL::uuid, p_code text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
declare x jsonb; a marketplace116a.import_attempts%rowtype;
begin
 if not exists(select 1 from public.admin_members where user_id=p_actor)
 or not exists(select 1 from marketplace116.connection where env='production' and subject=p_subject and expires_at>now())
 then raise exception 'Verified seller and Admin required' using errcode='42501'; end if;

 if p_action='recent' then
  return coalesce((select jsonb_agg(marketplace116a.import_attempt_result(r) order by r.created_at desc) from (
   select * from marketplace116a.import_attempts where actor=p_actor and subject=p_subject order by created_at desc limit 100
  ) r),'[]'::jsonb);
 end if;

 if p_action='open' then
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 10 then
   raise exception 'Select up to ten orders' using errcode='22023'; end if;
  for x in select value from jsonb_array_elements(p_rows) order by value->>'requestId' loop
   insert into marketplace116a.import_attempts(id,actor,subject,provider_ref,stock)
    values((x->>'requestId')::uuid,p_actor,p_subject,x->>'ref',x->>'stock') on conflict(id) do nothing;
   if not exists(select 1 from marketplace116a.import_attempts where id=(x->>'requestId')::uuid
    and actor=p_actor and subject=p_subject and provider_ref=x->>'ref' and stock=x->>'stock') then
    raise exception 'Import request no longer matches its original selection' using errcode='22023'; end if;
  end loop;
  return (select jsonb_agg(marketplace116a.import_attempt_result(r)) from marketplace116a.import_attempts r
   where r.id in(select (value->>'requestId')::uuid from jsonb_array_elements(p_rows)));
 end if;

 if p_action='fail' and p_code in ('stock-review','provider-unavailable','missing-order','review-changed',
   'staging-failed','retry-after-check') then
  update marketplace116a.import_attempts set state='failed',code=p_code,finished_at=clock_timestamp()
   where id=p_id and actor=p_actor and subject=p_subject and state='pending';
  select * into a from marketplace116a.import_attempts where id=p_id and actor=p_actor and subject=p_subject;
  if found then return marketplace116a.import_attempt_result(a); end if;
 end if;

 raise exception 'Import outcome unavailable' using errcode='22023';
end $function$;
