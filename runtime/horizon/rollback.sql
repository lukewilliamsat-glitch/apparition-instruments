-- HORIZON. Apply atomically. No settings or commercial row changes.
set local lock_timeout='2s';
set local statement_timeout='15s';
do $guard$
begin
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.privacy_scope_ready()'::regprocedure),'UTF8')),'hex') is distinct from '8fab5a45b5b4aaeda2d114b93cae047815a9875ec2d3e885e9eaba35f28c3190'
 then raise exception 'HORIZON definition mismatch for marketplace116a.privacy_scope_ready()';end if;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.privacy_keys_clear(text[])'::regprocedure),'UTF8')),'hex') is distinct from '974b2242025e32647429bef606a34c43a9931f36a705f71ad2bd9a50e299ffca'
 then raise exception 'HORIZON definition mismatch for marketplace116a.privacy_keys_clear(text[])';end if;
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116a_job(uuid,text,text)'::regprocedure),'UTF8')),'hex') is distinct from '675e140fa2a6feb90c50de9b2f6d9ad394a4ad98c7cfb612a351fe2578058aa0'
 then raise exception 'HORIZON definition mismatch for public.marketplace116a_job(uuid,text,text)';end if;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.horizon_bad_keys(text[])'::regprocedure),'UTF8')),'hex') is distinct from 'ce055ecbda25c6159b47bb00a0181781647bc4475932cd2b2f5a6d888f88cf4d'
 then raise exception 'HORIZON definition mismatch for marketplace116a.horizon_bad_keys(text[])';end if;
end $guard$;
CREATE OR REPLACE FUNCTION marketplace116a.privacy_scope_ready()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select not exists(select from marketplace116a.privacy_events e
  where (e.outcome is null or e.outcome='pending_review') and
   (e.outcome is null or e.schema_version is distinct from '1.0' or e.identity_secret is null
    or cardinality(e.identity_keys) is distinct from 3
    or exists(select from unnest(e.identity_keys) k where k is null or k!~'^[0-9a-f]{64}$')
    or (select count(distinct k) from unnest(e.identity_keys) k)<>3))
$function$
;
CREATE OR REPLACE FUNCTION marketplace116a.privacy_keys_clear(keys text[])
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select coalesce(cardinality(keys) between 2 and 3 and (select count(distinct k) from unnest(keys) k)=cardinality(keys)
  and not exists(select from unnest(keys) k where k is null or k!~'^[0-9a-f]{64}$')
  and not exists(select from marketplace116a.privacy_events e where e.identity_keys && keys),false)
$function$
;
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
end $function$
;
drop index marketplace116a.horizon_privacy_blocker;
drop index marketplace116.horizon_financial_ref;
drop index marketplace116.horizon_finance_job;
drop function marketplace116a.horizon_bad_keys(text[]);
do $guard$
begin
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.privacy_scope_ready()'::regprocedure),'UTF8')),'hex') is distinct from 'e54d076aac3e88fdc8c1158bb59e0444dca890b0f4c47df14ab64d2fbf6ae134'
 then raise exception 'HORIZON definition mismatch for marketplace116a.privacy_scope_ready()';end if;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.privacy_keys_clear(text[])'::regprocedure),'UTF8')),'hex') is distinct from '2c41ad2e43a0cdd2d370aa75144e0ba9b3e79a77ca18e2ab3d4f5b34c816e176'
 then raise exception 'HORIZON definition mismatch for marketplace116a.privacy_keys_clear(text[])';end if;
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116a_job(uuid,text,text)'::regprocedure),'UTF8')),'hex') is distinct from '4ff227847f8081a883594d51d13fb7b9f1007c901afd518dfefa06fe5397e931'
 then raise exception 'HORIZON definition mismatch for public.marketplace116a_job(uuid,text,text)';end if;
end $guard$;
