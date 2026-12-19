-- Execute as a single transaction. No new grants, external calls or configuration secrets.
set local lock_timeout='2s';
set local statement_timeout='15s';
do $guard$
declare target bigint;
begin
 if not pg_try_advisory_xact_lock(hashtextextended('marketplace116a-schedule',0))
   or exists(select from marketplace116a.jobs where status in ('queued','running')) then
  raise exception 'Wait for the current worker to finish' using errcode='55P03';
 end if;
 if (select md5(prosrc) from pg_proc where oid='marketplace116a.claim_due(timestamptz)'::regprocedure) is distinct from '32b97a04ffbff2ffc2db1c67861bebaa'
  or (select md5(prosrc) from pg_proc where oid='public.marketplace116a_job(uuid,text,text)'::regprocedure) is distinct from 'a244cda0826809193d61f5f45d82af13'
  or (select md5(prosrc) from pg_proc where oid='marketplace116a.autonomy_halt(text,uuid,text)'::regprocedure) is distinct from 'c7529cba13d37563b6bec80abdeddf75'
  or exists(select from pg_proc where oid in ('marketplace116a.claim_due(timestamptz)'::regprocedure,'public.marketplace116a_job(uuid,text,text)'::regprocedure)
      and (has_function_privilege('anon',oid,'execute') or has_function_privilege('authenticated',oid,'execute')))
 then raise exception 'Unexpected scheduler definition or access'; end if;
 select jobid into strict target from cron.job where jobname='marketplace116a-due'
   and command='select marketplace116a.tick()' and username=current_user and active and schedule='* * * * *';
end $guard$;
CREATE OR REPLACE FUNCTION marketplace116a.claim_due(clock_at timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare found_job uuid; due marketplace116.automation%rowtype; stale record;
begin
 if not pg_try_advisory_xact_lock(hashtextextended('marketplace116a-schedule',0)) then return null;end if;
 -- A lost delivery before begin has no write outcome. A running lease is
 -- different: it can have committed work, even when its response was lost.
 for stale in
   select j.id,j.operation,j.status,j.started_at from marketplace116a.jobs j
   where j.status in ('queued','running') and j.lease_until<=clock_at
   order by j.lease_until,j.id for update of j
 loop
  update marketplace116a.jobs set status='retry',finished_at=clock_at,code='Lease expired' where id=stale.id;
  select a.* into due from marketplace116.automation a where a.operation=stale.operation for update;
  if not found or not due.enabled then continue; end if;
  if stale.operation in ('Order import','Financial reconciliation') then
   if stale.status='queued' and stale.started_at is null and due.failures<2
       and not exists(select from marketplace116.activity x where x.env='production' and x.data->>'job'=stale.id::text)
       and not exists(select from marketplace116a.provider_intent i where i.job=stale.id) then
    -- New due key and new UUID. A delayed callback for the old UUID cannot begin.
    update marketplace116.automation a set failures=a.failures+1,
     last_error='Unstarted job expired. Retry scheduled',
     next_due=clock_at+make_interval(mins=>greatest(a.minutes,5*(1<<a.failures)))
     where a.operation=stale.operation and a.enabled;
   else
    perform marketplace116a.autonomy_halt(stale.operation,stale.id,'lease');
   end if;
   continue;
  end if;
  update marketplace116.automation a set last_error='Work lease expired',failures=a.failures+1,
   next_due=clock_at+make_interval(mins=>greatest(a.minutes,least(60,5*(1<<least(4,a.failures)))))
   where a.operation=stale.operation and a.enabled;
 end loop;
 -- At most one in-flight provider job. A tick never reclaims a live lease.
 if exists(select from marketplace116a.jobs j where j.status in ('queued','running')) then return null; end if;
 select a.* into due from marketplace116.automation a
  join marketplace116a.capabilities c using(operation)
  where a.enabled and a.operation in ('Order retrieval','Financial retrieval','Financial reconciliation','Order import','Dispatch','Listing stock') and a.next_due<=clock_at
   and exists(select 1 from marketplace116.connection where env='production' and expires_at>clock_at)
   and exists(select 1 from public.admin_members where user_id=c.authorizer)
   -- Do not spin on an unavailable importer. The outbound RPC retains
   -- its independent checks for permission, freshness and seller identity.
   and (a.operation not in ('Listing stock','Dispatch') or exists(
     select from marketplace116.automation importer where importer.operation='Order import'
      and importer.enabled and importer.failures=0
      and importer.last_success>clock_at-interval '20 minutes' and importer.last_success<=clock_at))
  order by a.next_due,a.operation limit 1 for update of a skip locked;
 if not found then return null;end if;
 insert into marketplace116a.jobs(operation,due_at,lease_until,status)
 values(due.operation,due.next_due,clock_at+interval '3 minutes','queued') on conflict do nothing returning id into found_job;
 return found_job;
end $function$;
CREATE OR REPLACE FUNCTION public.marketplace116a_job(p_job uuid, p_action text, p_code text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare j marketplace116a.jobs%rowtype; pref marketplace116.automation%rowtype; approver uuid; success boolean;
begin
 select * into j from marketplace116a.jobs where id=p_job for update;
 if not found then return null;end if;
 select * into pref from marketplace116.automation where operation=j.operation for update;
 if p_action='begin' then
  if j.status<>'queued' or j.lease_until<=clock_timestamp() then return null;end if;
  select c.authorizer into approver from marketplace116a.capabilities c join public.admin_members a on a.user_id=c.authorizer where c.operation=j.operation;
  if j.operation in ('Order import','Financial reconciliation') and pref.enabled and
     not marketplace116a.privacy_scope_ready() then
   perform marketplace116a.autonomy_halt(j.operation,j.id,'privacy');
   update marketplace116a.jobs set status='cancelled',finished_at=now(),code='Privacy review pending' where id=j.id;
   return null;
  end if;
  if not pref.enabled or approver is null or not exists(select 1 from marketplace116.connection where env='production' and expires_at>now()) then
   if j.operation in ('Order import','Financial reconciliation') then
    perform marketplace116a.autonomy_halt(j.operation,j.id,'authority');
   end if;
   update marketplace116a.jobs set status='cancelled',finished_at=now(),code='Eligibility changed' where id=p_job;
   return null;
  end if;
  update marketplace116a.jobs set status='running',started_at=now() where id=p_job;
  return jsonb_build_object('operation',j.operation,'actor',approver);
 elsif p_action='finish' then
  if j.status<>'running' then return null;end if;
  if j.operation in ('Order import','Financial reconciliation') then
   if not pref.enabled then
    p_code:='Writer disabled';
   elsif j.lease_until<=clock_timestamp() then
    perform marketplace116a.autonomy_halt(j.operation,j.id,'lease');p_code:='Expired lease';
   elsif p_code='OK' and j.operation='Financial reconciliation' and not exists(
     select from marketplace116.activity a where a.env='production' and a.action='autonomy-finance-reconciliation'
      and a.data->>'job'=j.id::text and (a.data->>'examined')::int=(a.data->>'deferred')::int+(a.data->>'applied')::int) then
    perform marketplace116a.autonomy_halt(j.operation,j.id,'receipt');p_code:='Missing reconciliation receipt';
   elsif p_code is null or p_code not in ('OK','Provider temporarily unavailable','Provider rate limited') then
    perform marketplace116a.autonomy_halt(j.operation,j.id,'integrity');
   elsif p_code<>'OK' and pref.failures>=2 then
    perform marketplace116a.autonomy_halt(j.operation,j.id,'repeated-failure');
   end if;
   if not exists(select from marketplace116.automation a where a.operation=j.operation and a.enabled) then
    update marketplace116a.jobs set status='cancelled',finished_at=now(),code=left(coalesce(p_code,'Missing outcome'),80) where id=j.id;
    return 'true';
   end if;
  end if;
  success:=p_code='OK';
  update marketplace116a.jobs set status=case when success then 'succeeded' else 'retry' end,
    finished_at=now(),code=left(p_code,80) where id=p_job;
  update marketplace116.automation set last_success=case when success then now() else last_success end,
    last_error=case when not success then left(p_code,80) end,failures=case when success then 0 else failures+1 end,
    -- Anchor all six successful jobs to their actual start slot. A late
    -- completion cannot accumulate a backlog of catch-up jobs.
    next_due=case
     when enabled and success then greatest(
       date_bin(interval '30 seconds',clock_timestamp(),timestamptz '2000-01-01 00:00:00+00')+interval '30 seconds',
       date_bin(interval '30 seconds',j.started_at,timestamptz '2000-01-01 00:00:00+00')+make_interval(mins=>minutes))
     when enabled then now()+make_interval(mins=>greatest(minutes,least(60,5*(1<<least(4,failures)))))
    end
   where operation=j.operation;
  return 'true';
 end if;
 raise exception 'Unsupported job action';
end $function$;
select cron.alter_job(jobid, schedule => '30 seconds') from cron.job where jobname='marketplace116a-due';
do $guard$
declare target bigint;
begin
 if not pg_try_advisory_xact_lock(hashtextextended('marketplace116a-schedule',0))
   or exists(select from marketplace116a.jobs where status in ('queued','running')) then
  raise exception 'Wait for the current worker to finish' using errcode='55P03';
 end if;
 if (select md5(prosrc) from pg_proc where oid='marketplace116a.claim_due(timestamptz)'::regprocedure) is distinct from 'bbc244407c749ad1b08c42efd7823fe5'
  or (select md5(prosrc) from pg_proc where oid='public.marketplace116a_job(uuid,text,text)'::regprocedure) is distinct from '1d4d485bf32beffcf42887d0cf93ea66'
  or (select md5(prosrc) from pg_proc where oid='marketplace116a.autonomy_halt(text,uuid,text)'::regprocedure) is distinct from 'c7529cba13d37563b6bec80abdeddf75'
  or exists(select from pg_proc where oid in ('marketplace116a.claim_due(timestamptz)'::regprocedure,'public.marketplace116a_job(uuid,text,text)'::regprocedure)
      and (has_function_privilege('anon',oid,'execute') or has_function_privilege('authenticated',oid,'execute')))
 then raise exception 'Unexpected scheduler definition or access'; end if;
 select jobid into strict target from cron.job where jobname='marketplace116a-due'
   and command='select marketplace116a.tick()' and username=current_user and active and schedule='30 seconds';
end $guard$;
