-- NEXUS RECONCILIATION: strictly allowlisted historical refunds. No stock changes or provider calls.
-- Keep existing service-role-only scheduled lease, actor, consent and privacy checks.
create or replace function marketplace116a.resolution_historical_refund_plan()
returns table(id uuid,reference text,revision bigint,order_basis_hash text,tx_id text,refund_id text,amount bigint,occurred timestamptz,new_document jsonb)
language sql stable set search_path='' as $plan$
with target as (
select o.id, o.reference,o.external_reference,o.total_pence,o.paid_at,o.items,o.currency,f.document,f.revision,f.order_basis_hash
from public.orders o join public.order_financial_records f on f.order_id=o.id
where o.reference in ('AI-010033','AI-010042') and o.sales_channel='EBAY' and o.status='completed'
and o.payment_status='paid' and o.refunded_pence=0 and o.paid_at is not null
and marketplace116a.privacy_order_clear(o.id)
and not exists(select from public.orders n where n.id<>o.id and n.sales_channel='EBAY' and n.external_reference=o.external_reference)
and not exists(select from marketplace116.link l where (l.order_id=o.id or l.env='production' and l.ref=o.external_reference) and (l.order_id<>o.id or l.ref<>o.external_reference or l.env<>'production' or not exists(select from marketplace116.connection c where c.env=l.env and c.subject=l.subject and c.expires_at>clock_timestamp())))
and o.currency='GBP' and f.order_basis_hash=public.command63_finance_basis(o) and f.document->'adjustments'='[]'::jsonb
and not exists(select from marketplace116a.order_archive a where a.order_id=o.id)
and not exists(select from watchtower_b.test_orders t where t.order_id=o.id)
), snapshots as (
select distinct on(t.id) t.*,m.run_id,m.provider
from target t join marketplace116a.manual_sync_orders m on m.order_id=t.id and m.external_ref=t.external_reference
join marketplace116a.manual_sync_runs w on w.id=m.run_id
join marketplace116.connection c on c.env='production' and c.subject=w.subject and c.expires_at>clock_timestamp()
where m.finished_at is not null and w.finished_at is not null and w.finance_next>=w.started_at and cardinality(w.finance_gaps)=0
order by t.id,m.finished_at desc
), corroborated as (
select t.* from snapshots t
join lateral (select m.run_id,m.provider from marketplace116a.manual_sync_orders m
 join marketplace116a.manual_sync_runs w on w.id=m.run_id
 join marketplace116.connection c on c.env='production' and c.subject=w.subject and c.expires_at>clock_timestamp()
 where m.order_id=t.id and m.external_ref=t.external_reference and m.finished_at is not null
 order by m.finished_at desc limit 1) newer on true
where (newer.provider->'refunds',newer.provider->>'payment',newer.provider->>'ref',newer.provider->>'buyerTotal',newer.provider->>'cancellation') is not distinct from
 (t.provider->'refunds',t.provider->>'payment',t.provider->>'ref',t.provider->>'buyerTotal',t.provider->>'cancellation')
 and (select jsonb_agg(jsonb_build_array(e.tx_id,e.evidence->>'kind',e.evidence->>'amount',e.evidence->>'direction',e.evidence->>'feeType',e.evidence->>'feeCreditMinor',e.evidence->>'at',case when e.evidence->>'kind'<>'SALE' then e.evidence->>'status' end) order by e.tx_id)
 from marketplace116a.manual_sync_evidence e where e.run_id=newer.run_id and e.provider_ref=t.external_reference)
 =
 (select jsonb_agg(jsonb_build_array(e.tx_id,e.evidence->>'kind',e.evidence->>'amount',e.evidence->>'direction',e.evidence->>'feeType',e.evidence->>'feeCreditMinor',e.evidence->>'at',case when e.evidence->>'kind'<>'SALE' then e.evidence->>'status' end) order by e.tx_id)
 from marketplace116a.manual_sync_evidence e where e.run_id=t.run_id and e.provider_ref=t.external_reference)
), matched as (
select t.*,r.v refund, e.evidence refund_evidence, s.evidence sale, fee.v fee,
e.tx_id
from corroborated t
cross join lateral jsonb_array_elements(t.provider->'refunds') r(v)
join marketplace116a.manual_sync_evidence e on e.run_id=t.run_id and e.provider_ref=t.external_reference and e.evidence->>'kind'='REFUND'
join marketplace116a.manual_sync_evidence s on s.run_id=t.run_id and s.provider_ref=t.external_reference and s.evidence->>'kind'='SALE'
cross join lateral jsonb_array_elements(t.document->'fees') fee(v)
where t.provider->>'ref'=t.external_reference and t.provider->>'payment'='PARTIALLY_REFUNDED'
and t.provider->>'cancellation'='NONE_REQUESTED' and t.provider->>'buyerTotal'=t.total_pence::text
and (select count(*) from jsonb_array_elements(t.provider->'refunds') z where z->>'status'='REFUNDED')=1 and not exists(select from jsonb_array_elements(t.provider->'refunds') z where z->>'status' is distinct from 'REFUNDED' and not (z->>'status'='UNKNOWN' and coalesce(z->>'id','')='' and z->>'minor' is null)) and r.v->>'status'='REFUNDED'
and r.v->>'id'~'^[A-Za-z0-9_-]{1,100}$' and r.v->>'minor'~'^[1-9][0-9]{0,8}$'
and (r.v->>'minor')::bigint<t.total_pence
and e.evidence->>'amount'=r.v->>'minor' and e.evidence->>'direction'='DEBIT' and e.evidence->>'status'='PAYOUT'
and e.tx_id=e.evidence->>'id' and s.tx_id=s.evidence->>'id'
and e.evidence->>'at'~'^[0-9]{4}-[0-9]{2}-[0-9]{2}T' and (e.evidence->>'at')::timestamptz between t.paid_at and now()
and s.evidence->>'direction'='CREDIT' and s.evidence->>'amount'~'^[0-9]{1,9}$'
and e.evidence->>'feeCreditMinor'~'^[0-9]{1,9}$'
and fee.v->>'category'='marketplace' and fee.v->>'state'='confirmed' and fee.v->>'direction'='charge'
and fee.v->>'source'='Signed eBay Finances evidence · '||s.tx_id||','||e.tx_id
and fee.v->>'actualMinor'=((s.evidence->>'amount')::bigint-(e.evidence->>'feeCreditMinor')::bigint)::text
and exists (
 select from jsonb_array_elements(t.document->'fees') ad(v)
 cross join lateral (select string_agg(a.tx_id,',' order by a.tx_id) ids, sum(case a.evidence->>'direction' when 'DEBIT' then (a.evidence->>'amount')::bigint when 'CREDIT' then -(a.evidence->>'amount')::bigint end) net,
 count(*) n, count(*) filter(where a.evidence->>'direction' in ('DEBIT','CREDIT') and a.evidence->>'amount'~'^[0-9]{1,9}$' and a.evidence->>'status'='PAYOUT') valid
 from marketplace116a.manual_sync_evidence a where a.run_id=t.run_id and a.provider_ref=t.external_reference and a.evidence->>'feeType'='AD_FEE') signed
 where signed.n>0 and signed.n=signed.valid and ad.v->>'category'='advertising' and ad.v->>'state'='confirmed' and ad.v->>'direction'='charge'
 and ad.v->>'source'='Signed eBay Finances evidence · '||signed.ids and ad.v->>'actualMinor'=signed.net::text
)
and not exists(select from public.order_financial_records f cross join lateral jsonb_array_elements(f.document->'adjustments') a where a->>'id'='ebay116-'||(r.v->>'id') or a->>'source'='Verified eBay Fulfillment evidence · '||(r.v->>'id'))
), plans as (
select id,reference,revision,order_basis_hash,items,currency,tx_id,refund->>'id' refund_id,(refund->>'minor')::bigint amount,(refund_evidence->>'at')::timestamptz occurred,
jsonb_set(document,'{adjustments}',jsonb_build_array(jsonb_build_object('id','ebay116-'||(refund->>'id'),'kind','refund','minor',(refund->>'minor')::bigint,'state','confirmed','source','Verified eBay Fulfillment evidence · '||(refund->>'id')))) new_document
from matched
)
select id,reference,revision,order_basis_hash,tx_id,refund_id,amount,occurred,new_document from plans;
$plan$;
revoke all on function marketplace116a.resolution_historical_refund_plan() from public,anon,authenticated;
 and a.evidence->>'status'='PAYOUT') valid
 from marketplace116a.manual_sync_evidence a where a.run_id=t.run_id and a.provider_ref=t.external_reference and a.evidence->>'feeType'='AD_FEE') signed
 where signed.n>0 and signed.n=signed.valid and ad.v->>'category'='advertising' and ad.v->>'state'='confirmed' and ad.v->>'direction'='charge'
 and ad.v->>'source'='Signed eBay Finances evidence · '||signed.ids and ad.v->>'actualMinor'=signed.net::text
)
and not exists(select from public.order_financial_records f cross join lateral jsonb_array_elements(f.document->'adjustments') a where a->>'id'='ebay116-'||(r.v->>'id') or a->>'source'='Verified eBay Fulfillment evidence · '||(r.v->>'id'))
), plans as (
select id,reference,revision,order_basis_hash,items,currency,tx_id,refund->>'id' refund_id,(refund->>'minor')::bigint amount,(refund_evidence->>'at')::timestamptz occurred,
jsonb_set(document,'{adjustments}',jsonb_build_array(jsonb_build_object('id','ebay116-'||(refund->>'id'),'kind','refund','minor',(refund->>'minor')::bigint,'state','confirmed','source','Verified eBay Fulfillment evidence · '||(refund->>'id')))) new_document
from matched
)
select id,reference,revision,order_basis_hash,tx_id,refund_id,amount,occurred,new_document from plans;
$plan$;
revoke all on function marketplace116a.resolution_historical_refund_plan() from public,anon,authenticated;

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
 lock table marketplace116a.buyer_links in share mode;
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
 -- One-time historical corrections: source is a completed signed manual sync, corroborated by
 -- the latest checked order. Existing signed fee credits are retained without reapplying.
 if not stopped then
  begin
   lock table marketplace116a.manual_sync_runs,marketplace116a.manual_sync_orders,marketplace116a.manual_sync_evidence in share mode;
   for item in select p.* from marketplace116a.resolution_historical_refund_plan() p
    where (select count(*) from marketplace116a.resolution_historical_refund_plan() q where q.id=p.id)=1
    order by p.id
   loop
    if j.lease_until<=clock_timestamp() then raise exception 'Reconciliation lease expired' using errcode='42501';end if;
    examined:=examined+1;
    begin
     perform 1 from public.orders where id=item.id for update;
     perform 1 from public.order_financial_records where order_id=item.id for update;
     select * into strict current_item from marketplace116a.resolution_historical_refund_plan() p where p.id=item.id;
     if current_item is distinct from item then deferred:=deferred+1;continue;end if;
     request_id:=md5('resolution-historical-refund:'||item.id::text||':'||item.tx_id)::uuid;
     if exists(select from public.order_financial_requests r where r.request_id=marketplace116a_autonomy_finance.request_id) then raise exception 'Historical refund already recorded' using errcode='P7102';end if;
     update public.orders set refunded_pence=item.amount,latest_refund_at=item.occurred,payment_status='partially_refunded',updated_at=clock_timestamp()
     where id=item.id and payment_status='paid' and refunded_pence=0 and public.command63_finance_basis(orders)=item.order_basis_hash
      and paid_at is not null and paid_at<=item.occurred returning * into saved;
     if not found then raise exception 'Historical refund basis changed' using errcode='P7102';end if;
     basis_after:=public.command63_finance_basis(saved);
     receipt:=public.command63_financial_save(item.id,item.revision,basis_after,request_id,item.new_document);
     perform marketplace116a.autonomy_verify_save(item.id,item.revision,request_id,basis_after,item.new_document,receipt);
     if j.lease_until<=clock_timestamp() then raise exception 'Reconciliation lease expired' using errcode='P7102';end if;
     insert into marketplace116.activity(actor,env,action,data) values(actor,'production','resolution-historical-refund',
      jsonb_build_object('job',p_job,'orderId',item.id,'requestId',request_id,'revision',item.revision+1,'refundMinor',item.amount,'feeCreditMinor',0,'transaction',item.tx_id));
     applied:=applied+1;refunded:=refunded+1;
    exception when lock_not_available or serialization_failure or deadlock_detected or sqlstate 'PT409' or no_data_found or too_many_rows then
     deferred:=deferred+1;
    when sqlstate 'P7102' or integrity_constraint_violation or data_exception then
     deferred:=deferred+1;stopped:=true;exit;
    end;
   end loop;
  exception when lock_not_available or serialization_failure or deadlock_detected then
   deferred:=deferred+1;
  end;
 end if;
 if stopped then perform marketplace116a.autonomy_halt(j.operation,j.id,'receipt');end if;
 insert into marketplace116.activity(actor,env,action,data) values(actor,'production','autonomy-finance-reconciliation',jsonb_build_object('job',p_job,'examined',examined,'applied',applied,'deferred',deferred,'refunds',refunded,'feeCreditMinor',credited,'review',review_count,'stopped',stopped));
 return jsonb_build_object('examined',examined,'applied',applied,'deferred',deferred,'refunds',refunded,'feeCreditMinor',credited,'review',review_count,'stopped',stopped);
end $function$
;

