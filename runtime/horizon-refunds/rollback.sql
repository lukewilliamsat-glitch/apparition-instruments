-- HORIZON refund recognition. Atomic schema change only.
set local lock_timeout='2s';
set local statement_timeout='15s';
do $guard$
begin
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.horizon_full_refund(timestamptz,uuid,text,text,bigint,jsonb)'::regprocedure),'UTF8')),'hex') is distinct from 'cce8ff0227b90dca6274c4776e9811b6d498de7cb0d1a95622234d00339eee53'
 then raise exception 'HORIZON definition mismatch for marketplace116a.horizon_full_refund(timestamptz,uuid,text,text,bigint,jsonb)';end if;
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116a_autonomy_finance(uuid)'::regprocedure),'UTF8')),'hex') is distinct from '26338fd8b6e44cea7df7d3281445852cc6a493068352880643031c9e561397e4'
 then raise exception 'HORIZON definition mismatch for public.marketplace116a_autonomy_finance(uuid)';end if;
end $guard$;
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
drop function marketplace116a.horizon_full_refund(timestamptz,uuid,text,text,bigint,jsonb);
do $guard$
begin
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116a_autonomy_finance(uuid)'::regprocedure),'UTF8')),'hex') is distinct from '715e4bda96f0b97a7e3a519ce910182b6769bf40c415d87ec3f15f144c599645'
 then raise exception 'HORIZON definition mismatch for public.marketplace116a_autonomy_finance(uuid)';end if;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.autonomy_refund_plan(timestamptz,text,text,bigint,jsonb)'::regprocedure),'UTF8')),'hex') is distinct from '92ecacad6d7962f0c2683f1d4a9cc093b3fdb90f2922ec0bcc450567b0208f37'
 then raise exception 'HORIZON definition mismatch for marketplace116a.autonomy_refund_plan(timestamptz,text,text,bigint,jsonb)';end if;
end $guard$;
