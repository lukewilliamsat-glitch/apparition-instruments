-- Disposable test dependencies from the current private schema. No live data.
CREATE OR REPLACE FUNCTION marketplace116a.privacy_order_clear(p_order uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select marketplace116a.privacy_keys_clear(array(select b.identity_key from marketplace116a.buyer_links b where b.order_id=p_order))
 and not exists(select from marketplace116a.privacy_events e where e.matched_orders @> array[p_order])
$function$
;
CREATE OR REPLACE FUNCTION marketplace116a.autonomy_halt(op text, job_id uuid, reason text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare approver uuid;
begin
 if op is null or op not in ('Order import','Financial reconciliation')
    or reason is null or reason not in ('integrity','privacy','receipt','lease','authority','repeated-failure')
    or not exists(select from marketplace116a.jobs j where j.id=job_id and j.operation=op)
 then raise exception 'Invalid automation stop' using errcode='22023'; end if;
 select c.authorizer into approver from marketplace116a.capabilities c where c.operation=op;
 update marketplace116.automation a set enabled=false,next_due=null,revision=a.revision+1,
   last_error='Automation stopped for review - '||reason,failures=greatest(a.failures,1)
 where a.operation=op and a.enabled;
 if found and approver is not null then
  insert into marketplace116.activity(actor,env,action,data)
   values(approver,'production','autonomy-safety-stop',jsonb_build_object('operation',op,'job',job_id,'reason',reason));
 end if;
end $function$
;
CREATE OR REPLACE FUNCTION marketplace116a.autonomy_verify_save(p_order uuid, old_revision bigint, request_id uuid, basis text, doc jsonb, receipt jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if receipt->>'outcome' is distinct from 'committed' or receipt->>'orderId' is distinct from p_order::text
  or receipt->>'requestId' is distinct from request_id::text or receipt->>'revision' is distinct from (old_revision+1)::text
  or receipt->>'orderBasisHash' is distinct from basis or receipt->'document' is distinct from doc
  or not exists(
   select from public.order_financial_records f
    join public.order_financial_revisions r on r.order_id=f.order_id and r.revision=f.revision
    join public.order_financial_requests q on q.actor_id=r.actor_id and q.request_id=r.request_id and q.order_id=f.order_id
    where f.order_id=p_order and f.revision=old_revision+1 and f.document=doc and f.order_basis_hash=basis
    and r.request_id=autonomy_verify_save.request_id and r.after_document=doc and r.order_basis_hash=basis
    and q.result->>'outcome'='committed' and q.result->'document'=doc)
 then raise exception 'Unverified financial receipt' using errcode='P7102'; end if;
end $function$
;
CREATE OR REPLACE FUNCTION marketplace116a.autonomy_claimed(tx text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select exists(
  select from public.order_financial_records f
   cross join lateral jsonb_array_elements(f.document->'fees') fee
   where (fee->>'source' like 'Signed eBay Finances evidence · %'
     and tx=any(array(select btrim(id) from regexp_split_to_table(split_part(fee->>'source',' · ',2),',') id)))
   or lower(fee->>'chargeReference') in (lower('ebay116:advertising:'||tx),lower('ebay116:marketplace:'||tx),lower('ebay116:credit:'||tx))
 )
$function$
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
CREATE OR REPLACE FUNCTION marketplace116a.autonomy_fee_plan(p_clock timestamp with time zone)
 RETURNS TABLE(order_id uuid, revision bigint, basis text, transaction_id text, amount bigint, document jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select o.id,f.revision,f.order_basis_hash,e.transaction_id,(e.source->>'amount')::bigint,
  jsonb_set(f.document,array['fees',(fee.ordinality-1)::text],
   jsonb_build_object('id',fee.value->>'id','category','marketplace','direction','charge','method','fixed','state','confirmed',
   'actualMinor',(e.source->>'amount')::bigint,'amountMinor',null,'source','Signed eBay Finances evidence · '||e.transaction_id,
   'includes','[]'::jsonb,'base','seller_gross','baseMinor',null,'percentage','','chargeReference','ebay116:marketplace:'||e.transaction_id))
 from public.orders o
 join public.order_financial_records f on f.order_id=o.id
 join marketplace116.link l on l.order_id=o.id and l.env='production' and l.ref=o.external_reference
 join marketplace116.connection c on c.env=l.env and c.subject=l.subject and c.expires_at>p_clock
 join marketplace116.financial_evidence e on e.env=l.env and e.subject=l.subject and e.source->>'ref'=l.ref
 cross join lateral jsonb_array_elements(case when jsonb_typeof(f.document->'fees')='array' then f.document->'fees' else '[]'::jsonb end) with ordinality fee(value,ordinality)
 where o.sales_channel='EBAY' and o.currency='GBP' and o.payment_status='paid' and coalesce(o.refunded_pence,0)=0
 and f.document->>'currency'='GBP' and f.order_basis_hash=public.command63_finance_basis(o)
 and not exists(select from marketplace116a.order_archive a where a.order_id=o.id)
 and not exists(select from watchtower_b.test_orders t where t.order_id=o.id)
 and (select marketplace116a.privacy_scope_ready()) and marketplace116a.privacy_order_clear(o.id)
 and fee.value->>'category'='marketplace' and fee.value->>'state'='unknown'
 and fee.value->>'direction'='charge' and fee.value->>'method'='fixed'
 and fee.value->>'actualMinor' is null and fee.value->>'amountMinor' is null
 and coalesce(fee.value->>'source','')='' and coalesce(fee.value->>'chargeReference','')=''
 and coalesce(fee.value->>'reverses','')='' and not marketplace116a.autonomy_claimed(e.transaction_id)
 and f.document->'feesComplete'='false'::jsonb
 and fee.value->'includes'='[]'::jsonb and coalesce(fee.value->>'id','')<>''
 and (select count(*) from jsonb_array_elements(f.document->'fees') x where x->>'category'='marketplace')=1
 and not exists(select from jsonb_array_elements(f.document->'fees') x where x->>'category'='payment' or (x->'includes')?'marketplace' or (x->'includes')?'payment')
 and e.source->>'type'='Transaction fees' and e.source->>'kind'='SALE' and e.source->>'direction'='CREDIT'
 and e.source->>'id'=e.transaction_id and e.transaction_id~'^[A-Za-z0-9_.:-]{1,120}$'
 and e.attribution_state in ('legacy','verified') and e.observed_at between p_clock-interval '20 minutes' and p_clock
 and case when jsonb_typeof(e.source->'amount')='number' and e.source->>'amount'~'^[0-9]{1,9}$' then (e.source->>'amount')::numeric<=999999999 else false end
 and (select count(*) from marketplace116.financial_evidence v where v.env=e.env and v.subject=e.subject and v.source->>'ref'=l.ref and (v.source->>'type'='Transaction fees' or v.source->>'kind'='SALE'))=1
 order by o.order_date nulls last,o.id
 limit 10;
$function$
;
