-- HORIZON refund recognition. Atomic schema change only.
set local lock_timeout='2s';
set local statement_timeout='15s';
do $guard$
begin
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116a_autonomy_finance(uuid)'::regprocedure),'UTF8')),'hex') is distinct from '715e4bda96f0b97a7e3a519ce910182b6769bf40c415d87ec3f15f144c599645'
 then raise exception 'HORIZON definition mismatch for public.marketplace116a_autonomy_finance(uuid)';end if;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.autonomy_refund_plan(timestamptz,text,text,bigint,jsonb)'::regprocedure),'UTF8')),'hex') is distinct from '92ecacad6d7962f0c2683f1d4a9cc093b3fdb90f2922ec0bcc450567b0208f37'
 then raise exception 'HORIZON definition mismatch for marketplace116a.autonomy_refund_plan(timestamptz,text,text,bigint,jsonb)';end if;
end $guard$;
do $guard$
begin
 if to_regprocedure('marketplace116a.horizon_full_refund(timestamptz,uuid,text,text,bigint,jsonb)') is not null or
    to_regprocedure('marketplace116a.horizon_label_cost(timestamptz,uuid,text,text,jsonb)') is null
 then raise exception 'Expected HORIZON label baseline';end if;
end $guard$;
CREATE OR REPLACE FUNCTION marketplace116a.horizon_full_refund(p_clock timestamp with time zone, p_order uuid, p_seller text, p_ref text, p_total bigint, p_prior jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
 SET join_collapse_limit TO '1'
 SET jit TO 'off'
AS $function$
-- Full order only. The Fulfillment line did not carry a usable refund ID.
-- Use the signed transaction's identity for the ledger adjustment. Never
-- construct a provider refund ID. A credit in the net fee is already booked.
with synced as materialized (
 select o.id,o.paid_at,o.order_date,m.run_id,m.provider,r.before_document,w.started_at,
  quartermaster79.nexus_fulfilment(o) as qm
 from public.orders o
 join marketplace116.link l on l.order_id=o.id and l.ref=o.external_reference and l.env='production' and l.subject=p_seller
 join marketplace116.connection c on c.subject=l.subject and c.env=l.env and c.expires_at>p_clock
 join public.order_financial_records f on f.order_id=o.id and f.order_basis_hash=public.command63_finance_basis(o) and f.document=p_prior
 join public.order_financial_revisions r on r.order_id=o.id and r.revision=f.revision and r.order_basis_hash=f.order_basis_hash and r.after_document=f.document
 join public.order_financial_requests q on q.order_id=o.id and q.actor_id=r.actor_id and q.request_id=r.request_id
 join marketplace116a.manual_sync_orders m on m.order_id=o.id and m.request_id=r.request_id and m.external_ref=l.ref
 join marketplace116a.manual_sync_runs w on w.id=m.run_id and w.actor=r.actor_id and w.subject=l.subject
 join public.admin_members a on a.user_id=w.actor
 where o.id=p_order and o.external_reference=p_ref and o.total_pence=p_total and o.subtotal_pence=p_total
  and p_total between 1 and 999999999 and o.delivery_pence=0 and o.sales_channel='EBAY' and o.currency='GBP'
  and o.status='completed' and o.payment_status='paid' and o.refunded_pence=0 and o.latest_refund_at is null
  and o.paid_at is not null and o.order_date is not null
  and q.result->>'outcome'='committed' and q.result->'document'=f.document and q.result->>'revision'=r.revision::text
  and q.result->>'requestId'=r.request_id::text and q.result->>'orderId'=o.id::text
  and w.started_at between p_clock-interval '24 hours' and p_clock and w.finance_next>=w.started_at
  and w.finance_from<=(o.order_date::timestamp at time zone 'Europe/London') and cardinality(w.finance_gaps)=0
  and w.finished_at between w.started_at and p_clock and m.finished_at between w.started_at and w.finished_at
  and r.recorded_at between w.started_at and w.finished_at
  and not exists(select from marketplace116a.manual_sync_orders n join marketplace116a.manual_sync_runs z on n.run_id=z.id
    where n.order_id=o.id and z.subject=p_seller and n.run_id<>w.id and z.started_at>=w.started_at
     and (n.provider->>'payment',n.provider->>'ref',n.provider->'refunds',n.provider->'buyerTotal',n.provider->>'cancellation')
      is distinct from (m.provider->>'payment',m.provider->>'ref',m.provider->'refunds',m.provider->'buyerTotal',m.provider->>'cancellation'))
  and m.provider->>'ref'=p_ref and m.provider->>'payment'='FULLY_REFUNDED'
  and m.provider->>'fulfilment'='FULFILLED' and m.provider->>'cancellation'='NONE_REQUESTED'
  and m.provider->'refunds'='[{"id":"","minor":null,"status":"UNKNOWN"}]'::jsonb
  and m.provider->'buyerTotal'=to_jsonb(p_total) and m.provider->'subtotal'=to_jsonb(p_total)
  and m.provider->'customerPostage'='0' and m.provider->'hasAdditionalTax'='false'
  and m.provider->'marketplaceTax' in ('null'::jsonb,'0'::jsonb) and m.provider->'discount' in ('null'::jsonb,'0'::jsonb)
  and jsonb_array_length(m.provider->'lines')=1 and jsonb_array_length(o.items)=1
  and m.provider#>>'{lines,0,id}'~'^[A-Za-z0-9_-]{1,100}$'
  and m.provider#>>'{lines,0,mappedSku}'=o.items#>>'{0,sku}' and m.provider#>>'{lines,0,mappingIssue}' is null
  and m.provider#>'{lines,0,quantity}'=o.items#>'{0,quantity}' and m.provider#>'{lines,0,discounted}'=to_jsonb(p_total)
  and o.items#>'{0,lineTotal}'=to_jsonb(p_total)
  and marketplace116a.privacy_scope_ready() and marketplace116a.privacy_order_clear(o.id)
  and not exists(select from public.orders d where d.sales_channel='EBAY' and d.external_reference=p_ref and d.id<>o.id)
  and not exists(select from marketplace116a.order_archive x where x.order_id=o.id)
  and not exists(select from watchtower_b.test_orders x where x.order_id=o.id)
  and p_prior->>'currency'='GBP' and p_prior->>'paymentBreakdownBasis'='customer_gross' and p_prior->'actualPaidMinor'=to_jsonb(p_total)
  and p_prior->'postageMinor'='0' and p_prior#>'{discount,minor}'='0' and p_prior->'feesComplete'='true'
  and (p_prior->'marketplaceTaxMinor'='0' or (p_prior->'marketplaceTaxMinor'='null' and p_prior->>'marketplaceTaxState'='unknown'))
  and p_prior->'adjustments'='[]' and r.before_document->'adjustments'='[]'
  and coalesce(p_prior->'settlement','null'::jsonb)='null' and coalesce(p_prior->'returnCostCredit','null'::jsonb)='null'
  and jsonb_array_length(p_prior->'fees')=2 and jsonb_array_length(r.before_document->'fees')=2
  and exists(select from marketplace116a.vanguard_promotion v where v.subject=p_seller and v.ref=p_ref
    and v.order_day=o.order_date and v.organic and v.origin='owner-report')
), matched as materialized (
 select t.*,s.evidence sale,d.evidence debit,s.tx_id sale_id,d.tx_id refund_tx,
  t.provider#>>'{lines,0,id}' as line_id, net.v fee, orig.v original,
  case when d.evidence->>'at'~'^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$'
   then (d.evidence->>'at')::timestamptz end occurred
 from synced t
 join marketplace116a.manual_sync_evidence d on d.run_id=t.run_id and d.provider_ref=p_ref and d.evidence->>'kind'='REFUND'
 join marketplace116a.manual_sync_evidence s on s.run_id=t.run_id and s.provider_ref=p_ref and s.evidence->>'kind'='SALE'
 cross join lateral jsonb_array_elements(p_prior->'fees') net(v)
 cross join lateral jsonb_array_elements(t.before_document->'fees') orig(v)
 where net.v->>'category'='marketplace' and orig.v->>'category'='marketplace'
  and exists(select from jsonb_array_elements(p_prior->'fees') ad where ad->>'id'='vanguard-organic-zero'
   and ad->>'category'='advertising' and ad->>'state'='confirmed' and ad->'actualMinor'='0'
   and t.before_document->'fees' @> jsonb_build_array(ad))
  and t.qm->'issues'='[]' and t.qm->'shipping'='null'
  and (select count(*) from marketplace116a.manual_sync_evidence x where x.run_id=t.run_id and x.provider_ref=p_ref)=3
  and (select count(*) from marketplace116.financial_evidence x where x.env='production' and x.subject=p_seller and x.source->>'ref'=p_ref)=3
  and (select count(*) from marketplace116a.manual_sync_evidence x join marketplace116.financial_evidence y
   on y.transaction_id=x.tx_id and y.env='production' and y.subject=p_seller and y.source->>'ref'=p_ref
    where x.run_id=t.run_id and x.provider_ref=p_ref and x.evidence->>'id'=x.tx_id and x.evidence->>'ref'=p_ref
    and y.attribution_state in ('legacy','verified') and y.source->>'id'=y.transaction_id
    and y.source->>'kind'=x.evidence->>'kind' and y.source->>'type'=x.evidence->>'type'
    and y.source->>'amount'=x.evidence->>'amount' and y.source->>'at'=x.evidence->>'at'
    and y.source->>'direction'=x.evidence->>'direction'
    and y.source->>'status' in ('FUNDS_AVAILABLE_FOR_PAYOUT','COMPLETED','PAYOUT')
    and x.evidence->>'status' in ('FUNDS_AVAILABLE_FOR_PAYOUT','COMPLETED','PAYOUT')
    and (y.source->>'kind'<>'REFUND' or (y.observed_at between p_clock-interval '20 minutes' and p_clock and not (y.source?'autonomyRefund'))))=3
  and exists(select from marketplace116a.manual_sync_evidence z where z.run_id=t.run_id and z.provider_ref=p_ref
    and z.evidence->>'kind'='SHIPPING_LABEL' and z.evidence->>'type'='Postage' and z.evidence->>'direction'='DEBIT'
    and p_prior#>>'{costs,shipping,source}'='Signed eBay Finances evidence · '||z.tx_id
    and p_prior#>'{costs,shipping,minor}'=z.evidence->'amount' and p_prior#>>'{costs,shipping,state}'='confirmed')
  and d.tx_id~'^[A-Za-z0-9_-]{1,100}$' and s.tx_id~'^[A-Za-z0-9_-]{1,100}$' and d.tx_id<>s.tx_id
  and d.evidence->>'type'='Refund' and d.evidence->>'direction'='DEBIT' and d.evidence->>'refundId'=''
  and s.evidence->>'type'='Transaction fees' and s.evidence->>'direction'='CREDIT'
  and d.evidence->>'amount'~'^[1-9][0-9]{0,8}$' and d.evidence->>'feeCreditMinor'~'^[1-9][0-9]{0,8}$'
  and s.evidence->>'amount'~'^[1-9][0-9]{0,8}$'
), validated as (
 select x.*,case when p_prior#>'{costs,packaging}'='{"state":"unknown","minor":null,"source":""}'::jsonb
  and qm#>>'{packaging,state}'='estimated' and qm#>>'{packaging,source}'='QUARTERMASTER historical packaging '||x.id
  and jsonb_typeof(qm#>'{packaging,minor}')='number' and qm#>>'{packaging,minor}'~'^[1-9][0-9]{0,8}$'
  then jsonb_set(p_prior,'{costs,packaging}',qm->'packaging',false) else p_prior end doc
 from matched x where occurred between greatest(p_clock-interval '7 days',paid_at) and started_at
 and debit->'aggregateFeeMinor'=debit->'feeCreditMinor' and sale->'aggregateFeeMinor'=sale->'amount'
 and (debit->>'amount')::numeric+(debit->>'feeCreditMinor')::numeric=p_total
 and (sale->>'amount')::numeric-(debit->>'feeCreditMinor')::numeric>0
 and jsonb_array_length(debit->'components')=2 and jsonb_array_length(sale->'components')=3
 and sale->'components' @> (debit->'components')
 and (select count(distinct v->>'kind')=2 and sum((v->>'minor')::numeric)=(debit->>'feeCreditMinor')::numeric
  from jsonb_array_elements(debit->'components') v where v->>'line'=line_id and v->>'kind' in ('FINAL_VALUE_FEE','REGULATORY_OPERATING_FEE')
   and jsonb_typeof(v->'minor')='number' and v->>'minor'~'^[1-9][0-9]{0,8}$')
 and exists(select from jsonb_array_elements(sale->'components') v where v->>'kind'='FINAL_VALUE_FEE_FIXED_PER_ORDER'
  and v->>'line'=line_id and v->'minor'=fee->'actualMinor')
 and original->>'source'='Signed eBay Finances evidence · '||sale_id and original->'actualMinor'=sale->'amount'
 and original->>'state'='confirmed' and original->>'direction'='charge' and original->'includes'='[]'
 and fee->>'state'='confirmed' and fee->>'direction'='charge' and fee->'includes'='[]' and fee->>'method'='fixed'
 and fee->'actualMinor'=to_jsonb((sale->>'amount')::numeric-(debit->>'feeCreditMinor')::numeric)
 and fee->>'source'='Signed eBay Finances evidence · '||least(sale_id collate "C",refund_tx collate "C")||','||greatest(sale_id collate "C",refund_tx collate "C")
 and fee->>'chargeReference'='ebay116:marketplace:'||split_part(fee->>'source',' · ',2)
 and not exists(select from public.order_financial_records f cross join lateral jsonb_array_elements(f.document->'adjustments') a
   where a->>'id'='ebay116-full-'||refund_tx or strpos(a->>'source',refund_tx)>0)
 and not exists(select from public.order_financial_records f cross join lateral jsonb_array_elements(f.document->'fees') k
   where f.order_id<>x.id and (refund_tx=any(string_to_array(split_part(k->>'source',' · ',2),',')) or strpos(k->>'chargeReference',refund_tx)>0))
 and not exists(select from public.order_financial_requests q where q.request_id=md5('autonomy-refund:'||x.id::text||':'||refund_tx)::uuid)
)
select jsonb_build_object('document',jsonb_set(doc,'{adjustments}',jsonb_build_array(jsonb_build_object(
 'id','ebay116-full-'||refund_tx,'kind','refund','minor',p_total,'state','confirmed',
 'source','eBay full order refund · signed transaction '||refund_tx)),false),
 'amount',p_total,'at',occurred,'transaction',refund_tx,'credit',0)
from validated where (select count(*) from validated)=1
$function$
;
revoke all on function marketplace116a.horizon_full_refund(timestamptz,uuid,text,text,bigint,jsonb) from public,anon,authenticated,service_role;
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
   -- The original proof always has priority. An already-netted full order
   -- may also have a signed receipt from an authorised seller sync.
   if reversal is null and item.document->'feesComplete'='true'::jsonb then
    begin
     lock table marketplace116a.manual_sync_orders,marketplace116a.manual_sync_runs,marketplace116a.manual_sync_evidence in share mode nowait;
     reversal:=marketplace116a.horizon_full_refund(clock_timestamp(),item.id,seller,item.ref,item.total_pence,item.document);
    exception when lock_not_available or data_exception then
     reversal:=null;
    end;
   end if;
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
do $guard$
begin
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.horizon_full_refund(timestamptz,uuid,text,text,bigint,jsonb)'::regprocedure),'UTF8')),'hex') is distinct from 'cce8ff0227b90dca6274c4776e9811b6d498de7cb0d1a95622234d00339eee53'
 then raise exception 'HORIZON definition mismatch for marketplace116a.horizon_full_refund(timestamptz,uuid,text,text,bigint,jsonb)';end if;
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116a_autonomy_finance(uuid)'::regprocedure),'UTF8')),'hex') is distinct from '26338fd8b6e44cea7df7d3281445852cc6a493068352880643031c9e561397e4'
 then raise exception 'HORIZON definition mismatch for public.marketplace116a_autonomy_finance(uuid)';end if;
end $guard$;
