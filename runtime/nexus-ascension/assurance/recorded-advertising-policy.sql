-- Owner direction: use recorded eBay fees automatically; no historical rewrites.
set local lock_timeout='2s';set local statement_timeout='45s';set local search_path=public,pg_catalog;
do $gate$ begin
 if (select count(*) from supabase_migrations.schema_migrations)<>99 or (select md5(string_agg(version||':'||coalesce(name,''),',' order by version)) from supabase_migrations.schema_migrations) is distinct from 'b1f045726742b580b38676e5c4c8d7da' or md5(pg_get_functiondef('eclipse_finance.nexus_b1_row(public.orders)'::regprocedure)) is distinct from '495affa22d2ef4ab78da217686527342' or to_regprocedure('eclipse_finance.nexus_ad_policy(uuid,jsonb,jsonb)') is not null then raise exception 'Production baseline drift';end if;
end $gate$;
lock table public.orders,public.order_financial_records,public.order_financial_revisions,public.inventory,ironclad69.batches,marketplace116.financial_evidence,marketplace116.d4_observations,marketplace116.link,marketplace116.automation in share mode;
create temporary table ad_before(name text primary key,hash text) on commit drop;
do $capture$ declare t text;h text;begin for t in select name from (values ('public.orders'),('public.order_financial_records'),('public.order_financial_revisions'),('public.inventory'),('ironclad69.batches'),('marketplace116.financial_evidence'),('marketplace116.d4_observations'),('marketplace116.link'),('marketplace116.automation')) v(name) loop execute format('select md5(coalesce(string_agg(to_jsonb(x)::text,'','' order by to_jsonb(x)::text),'''')) from %s x',t::regclass) into h;insert into pg_temp.ad_before values(t,h);end loop;end $capture$;
create temporary table ad_acl on commit drop as select oid,proacl::text acl,proowner from pg_proc where oid='eclipse_finance.nexus_b1_row(public.orders)'::regprocedure;
create function eclipse_finance.nexus_ad_policy(p_order uuid,p_document jsonb,p_preview jsonb) returns text
language plpgsql stable set search_path='' as $policy$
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
end $policy$;
revoke all on function eclipse_finance.nexus_ad_policy(uuid,jsonb,jsonb) from public,anon,authenticated,service_role;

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
 result jsonb; doc jsonb; calc jsonb; ad_policy text; problems text[]:='{}'; idx int:=0;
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
  result:=result||jsonb_build_object('advertisingEvidence',a||jsonb_build_object('calculationPolicy',ad_policy));
  if ad_policy='hold' then
   problems:=array_append(problems,'Advertising evidence conflicts or recorded fee is invalid');
  end if;
 end if;
 calc:=eclipse_finance.nexus_b1_calc(doc,o.items,o.currency);
 if ad_policy='provisional' then calc:=calc||jsonb_build_object('provisional',(calc->'provisional')||jsonb_build_array('Recorded eBay advertising fees; independent attribution/coverage pending'));end if;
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
do $verify$ declare b record;h text;d jsonb;id uuid;pv jsonb;v jsonb;begin
 for b in select * from pg_temp.ad_before loop execute format('select md5(coalesce(string_agg(to_jsonb(x)::text,'','' order by to_jsonb(x)::text),'''')) from %s x',b.name::regclass) into h;if h is distinct from b.hash then raise exception 'Business data changed %',b.name;end if;end loop;
 if exists(select from pg_temp.ad_acl a join pg_proc p using(oid) where a.acl is distinct from p.proacl::text or a.proowner is distinct from p.proowner) or has_function_privilege('anon','eclipse_finance.nexus_ad_policy(uuid,jsonb,jsonb)','execute') or has_function_privilege('authenticated','eclipse_finance.nexus_ad_policy(uuid,jsonb,jsonb)','execute') or has_function_privilege('service_role','eclipse_finance.nexus_ad_policy(uuid,jsonb,jsonb)','execute') then raise exception 'ACL changed';end if;
 select f.order_id,f.document,marketplace116.d4c_ad_preview(f.order_id,f.document) into id,d,pv from public.order_financial_records f join public.orders o on o.id=f.order_id where o.sales_channel='EBAY' and marketplace116.d4c_ad_preview(f.order_id,f.document)->>'status'='review' limit 1;
 if id is null or eclipse_finance.nexus_ad_policy(id,d,pv)<>'provisional' then raise exception 'Recorded fee regression';end if;
 if eclipse_finance.nexus_ad_policy(id,d,pv||'{"reasons":["saved-amount-mismatch"]}')<>'hold' or eclipse_finance.nexus_ad_policy(id,d,pv||'{"reasons":["source-conflict"]}')<>'hold' or eclipse_finance.nexus_ad_policy(id,d,pv||'{"creditEvidence":{"observations":1}}')<>'hold' then raise exception 'Conflict guard regression';end if;
 select jsonb_set(d,'{fees}',jsonb_agg(case when x->>'category'='advertising' then x||'{"actualMinor":0}' else x end)) into v from jsonb_array_elements(d->'fees') x;
 if eclipse_finance.nexus_ad_policy(id,v,pv)<>'hold' then raise exception 'Zero accepted without evidence';end if;
end $verify$;
