begin;
set local lock_timeout='3s';

create or replace function public.marketplace116b_progress(p_actor uuid,p_run uuid)
returns jsonb language sql stable security definer set search_path='' set statement_timeout='5s' as $progress$
 select jsonb_build_object('run',j.id,'done',j.finished_at is not null,'expired',j.finished_at is null and j.started_at<=now()-interval '2 hours',
  'leaseUntil',j.lease_until,'financeThrough',j.finance_next,'financeStarted',j.finance_from,
  'phase',case when j.finished_at is not null then 'Complete'
   when j.started_at<=now()-interval '2 hours' then 'Run expired'
   when totals.observed<totals.orders then 'Checking eBay orders'
   when j.finance_next<j.started_at or (j.finance_next is null and totals.matched>0) then 'Checking signed Finance evidence'
   else 'Applying verified changes' end,
  'orders',totals.orders,'observed',totals.observed,'checked',totals.checked,'matched',totals.matched,'updated',totals.updated,
  'unchanged',totals.unchanged,'attention',totals.attention,'unavailable',totals.unavailable,'failed',totals.failed,'fields',totals.fields)
 from marketplace116a.manual_sync_runs j
 join marketplace116.connection c on c.env='production' and c.subject=j.subject and c.expires_at>now()
 join public.admin_members m on m.user_id=p_actor
 cross join lateral (select count(*) orders,
   count(*) filter(where t.provider is not null) observed,
   count(*) filter(where t.finished_at is not null) checked,
   count(*) filter(where t.provider?'ref') matched,
   count(*) filter(where t.outcome->>'state'='updated') updated,
   count(*) filter(where t.outcome->>'state'='current') unchanged,
   count(*) filter(where jsonb_array_length(coalesce(t.outcome->'issues','[]'))>0) attention,
   count(*) filter(where t.outcome->>'unavailable'='true') unavailable,
   count(*) filter(where t.outcome->>'failure'='true') failed,
   coalesce(sum((t.outcome->>'fields')::int),0) fields
   from marketplace116a.manual_sync_orders t where t.run_id=j.id) totals
 where j.actor=p_actor and (j.id=p_run or (p_run is null and j.finished_at is null and j.started_at>now()-interval '2 hours'))
 order by j.started_at desc,j.id desc limit 1
 $progress$;
revoke all on function public.marketplace116b_progress(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116b_progress(uuid,uuid) to service_role;
notify pgrst,'reload schema';
commit;
