-- Apply as one transaction. Abort on drift in any protected entry point.
set local lock_timeout='2s';
do $guard$
declare src text;
begin
 select pg_get_functiondef('public.marketplace116a_admin'::regproc) into src;
 if encode(sha256(convert_to(src,'UTF8')),'hex') is distinct from '35f04e1ce1b3606498cda51ed612c732d70c93c2e011629050461e4c38443845'
 then raise exception 'SENTINEL baseline mismatch for public.marketplace116a_admin';end if;
 src:=replace(src,$before$   on conflict(env,subject,issue_key) do update set seen_at=now(),detail=excluded.detail,
    ref=case when excluded.kind='local-order' then excluded.ref else marketplace116a.issues.ref end,
    closed_at=case when marketplace116a.issues.resolution='Resolved by provider recheck'
      or (marketplace116a.issues.closed_by is null and marketplace116a.issues.resolution like 'SENTINEL / %')
      or (excluded.kind='local-order' and (marketplace116a.issues.ref,marketplace116a.issues.detail)
          is distinct from (excluded.ref,excluded.detail)) then null else marketplace116a.issues.closed_at end;
  -- Remove obsolete closure metadata only on newly opened rows.
  update marketplace116a.issues set resolution=null,closed_by=null
   where env=p_env and subject=subject_key and closed_at is null and (resolution is not null or closed_by is not null)
   and issue_key in (select x->>'key' from jsonb_array_elements(p_data->'rows') x);$before$,$after$   on conflict(env,subject,issue_key) do update set seen_at=now(),detail=excluded.detail,
    closed_at=case when marketplace116a.issues.resolution='Resolved by provider recheck' then null else marketplace116a.issues.closed_at end;$after$);
 src:=replace(src,$before$(select value from jsonb_array_elements_text(coalesce(p_data->'keys','[]'::jsonb))))
    and (closed_at is null or (closed_by is null and resolution like 'SENTINEL / %'));$before$,$after$(select value from jsonb_array_elements_text(coalesce(p_data->'keys','[]'::jsonb)))) and closed_at is null;$after$);
 execute src;
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116a_admin'::regproc),'UTF8')),'hex') is distinct from 'a234e21c591e2b8d21385f1538606b1d0d5397239078eb6a26b47ded3c532e1f'
 then raise exception 'SENTINEL replacement mismatch for public.marketplace116a_admin';end if;
 select pg_get_functiondef('public.marketplace116a_job'::regproc) into src;
 if encode(sha256(convert_to(src,'UTF8')),'hex') is distinct from '68f27eb01466d2347ca2d0d023716b3b98e2388c261f7bce7df6d4977b47999a'
 then raise exception 'SENTINEL baseline mismatch for public.marketplace116a_job';end if;
 src:=replace(src,$before$   where operation=j.operation;
  if success and j.operation='Financial reconciliation' then
   perform marketplace116a.sentinel_refresh(c.authorizer,s.subject,'finance',j.id)
    from marketplace116a.capabilities c cross join marketplace116.connection s
    where c.operation=j.operation and s.env='production';
  end if;
  return 'true';$before$,$after$   where operation=j.operation;
  return 'true';$after$);
 execute src;
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116a_job'::regproc),'UTF8')),'hex') is distinct from '675e140fa2a6feb90c50de9b2f6d9ad394a4ad98c7cfb612a351fe2578058aa0'
 then raise exception 'SENTINEL replacement mismatch for public.marketplace116a_job';end if;
 select pg_get_functiondef('public.marketplace116b_manual_sync'::regproc) into src;
 if encode(sha256(convert_to(src,'UTF8')),'hex') is distinct from '123888140d5941074121d3d86a798702a9f6f24597e9bf5103f735ec1d5310b9'
 then raise exception 'SENTINEL baseline mismatch for public.marketplace116b_manual_sync';end if;
 src:=replace(src,$before$  perform marketplace116a.sentinel_refresh(p_actor,seller,'sync',p_run);
  return jsonb_build_object('stage','done');$before$,$after$  return jsonb_build_object('stage','done');$after$);
 src:=replace(src,$before$t.order_id,t.finished_at,
      marketplace116a.sentinel_outcome(seller,t.order_id,t.finished_at,t.outcome) as outcome from marketplace116a.manual_sync_orders t$before$,$after$t.order_id,t.finished_at,t.outcome from marketplace116a.manual_sync_orders t$after$);
 execute src;
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116b_manual_sync'::regproc),'UTF8')),'hex') is distinct from '9faea334dc8c4403dbf3bef50a1b1090f708c9b715ae8b9e450acbe9b087d008'
 then raise exception 'SENTINEL replacement mismatch for public.marketplace116b_manual_sync';end if;
 select pg_get_functiondef('marketplace116a.manual_sync_scope'::regproc) into src;
 if encode(sha256(convert_to(src,'UTF8')),'hex') is distinct from '7b2526d580df60e3a8c39656410ab014078a9d241972959c89896fe50393afc3'
 then raise exception 'SENTINEL baseline mismatch for marketplace116a.manual_sync_scope';end if;
 src:=replace(src,$before$select marketplace116a.sentinel_outcome(p_subject,t.order_id,t.finished_at,t.outcome) as outcome,t.finished_at
    from marketplace116a.manual_sync_orders t$before$,$after$select t.outcome,t.finished_at from marketplace116a.manual_sync_orders t$after$);
 src:=replace(src,$before$  where o.sales_channel='EBAY'
    and not exists(select from marketplace116a.order_archive a where a.order_id=o.id)
    and (not$before$,$after$  where o.sales_channel='EBAY'
    and (not$after$);
 execute src;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.manual_sync_scope'::regproc),'UTF8')),'hex') is distinct from '7419c50bfa085d6872304334fd4cfedb4b8952742a8e834df6e7e60221928bf7'
 then raise exception 'SENTINEL replacement mismatch for marketplace116a.manual_sync_scope';end if;
 select pg_get_functiondef('marketplace116a.autonomy_finance_document_plan'::regproc) into src;
 if encode(sha256(convert_to(src,'UTF8')),'hex') is distinct from '3815a18f9275917c593d4c198578bba6acdb7a5d79f146cc72c20cbdd58eb158'
 then raise exception 'SENTINEL baseline mismatch for marketplace116a.autonomy_finance_document_plan';end if;
 src:=replace(src,$before$ RETURN QUERY SELECT * FROM marketplace116a.sentinel_discount(p_clock,p_order);
 IF FOUND THEN RETURN;END IF;
 FOR o IN SELECT * FROM marketplace116a.vanguard_evidence_plan(p_clock,p_order) LIMIT 1 LOOP$before$,$after$ FOR o IN SELECT * FROM marketplace116a.vanguard_evidence_plan(p_clock,p_order) LIMIT 1 LOOP$after$);
 execute src;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.autonomy_finance_document_plan'::regproc),'UTF8')),'hex') is distinct from 'f5b3d3bf3834d5708de22112f8ff93756e17f5b2fb384b55629d8d96b1d20fee'
 then raise exception 'SENTINEL replacement mismatch for marketplace116a.autonomy_finance_document_plan';end if;
 select pg_get_functiondef('public.marketplace116a_autonomy_finance'::regproc) into src;
 if encode(sha256(convert_to(src,'UTF8')),'hex') is distinct from 'ef6351951fb09d6ad9755ebcc319b605bf290c579f5c8658964a07685a8ec19a'
 then raise exception 'SENTINEL baseline mismatch for public.marketplace116a_autonomy_finance';end if;
 src:=replace(src,$before$   perform 1 from public.order_financial_records where order_id=item.order_id for update;
   -- Only this transition depends on extra evidence. Contention uses the
   -- existing deferred branch. Re-read the proposal under the same locks.
   if item.document->>'paymentBreakdownBasis'='customer_gross' and exists(
    select from public.order_financial_records f where f.order_id=item.order_id and f.document->>'paymentBreakdownBasis'='seller_net') then
    lock table marketplace116a.manual_sync_orders,marketplace116a.manual_sync_runs,marketplace116a.manual_sync_evidence,marketplace116a.issues in share mode nowait;
   end if;$before$,$after$   perform 1 from public.order_financial_records where order_id=item.order_id for update;$after$);
 execute src;
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116a_autonomy_finance'::regproc),'UTF8')),'hex') is distinct from '26338fd8b6e44cea7df7d3281445852cc6a493068352880643031c9e561397e4'
 then raise exception 'SENTINEL replacement mismatch for public.marketplace116a_autonomy_finance';end if;
end $guard$;

-- Restore automatic closures to the queue. Human decisions and receipts survive.
update marketplace116a.issues set closed_at=null,resolution=null
 where env='production' and closed_by is null and closed_at is not null and resolution like 'SENTINEL / %';
drop function marketplace116a.sentinel_outcome(text,uuid,timestamptz,jsonb);
drop function marketplace116a.sentinel_refresh(uuid,text,text,uuid);
drop function marketplace116a.sentinel_plan(text);
drop function marketplace116a.sentinel_discount(timestamptz,uuid);
