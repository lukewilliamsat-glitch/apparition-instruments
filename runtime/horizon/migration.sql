-- HORIZON. Apply atomically. No settings or commercial row changes.
set local lock_timeout='2s';
set local statement_timeout='15s';
do $guard$
begin
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.privacy_scope_ready()'::regprocedure),'UTF8')),'hex') is distinct from 'e54d076aac3e88fdc8c1158bb59e0444dca890b0f4c47df14ab64d2fbf6ae134'
 then raise exception 'HORIZON definition mismatch for marketplace116a.privacy_scope_ready()';end if;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.privacy_keys_clear(text[])'::regprocedure),'UTF8')),'hex') is distinct from '2c41ad2e43a0cdd2d370aa75144e0ba9b3e79a77ca18e2ab3d4f5b34c816e176'
 then raise exception 'HORIZON definition mismatch for marketplace116a.privacy_keys_clear(text[])';end if;
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116a_job(uuid,text,text)'::regprocedure),'UTF8')),'hex') is distinct from '4ff227847f8081a883594d51d13fb7b9f1007c901afd518dfefa06fe5397e931'
 then raise exception 'HORIZON definition mismatch for public.marketplace116a_job(uuid,text,text)';end if;
 if encode(sha256(convert_to(pg_get_functiondef('public.marketplace116a_autonomy_finance(uuid)'::regprocedure),'UTF8')),'hex') is distinct from '715e4bda96f0b97a7e3a519ce910182b6769bf40c415d87ec3f15f144c599645'
 then raise exception 'HORIZON definition mismatch for public.marketplace116a_autonomy_finance(uuid)';end if;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.autonomy_finance_document_plan(timestamptz,uuid)'::regprocedure),'UTF8')),'hex') is distinct from 'b334109c77f808d6b71d75f0298586fa5e98130346ccaa3e2d1565f21a295574'
 then raise exception 'HORIZON definition mismatch for marketplace116a.autonomy_finance_document_plan(timestamptz,uuid)';end if;
 if encode(sha256(convert_to(pg_get_functiondef('marketplace116a.privacy_order_clear(uuid)'::regprocedure),'UTF8')),'hex') is distinct from 'f84336c4bbbed0543e866bc868920314a5d312312bcf2c3d89d8cc89a009b2e1'
 then raise exception 'HORIZON definition mismatch for marketplace116a.privacy_order_clear(uuid)';end if;
end $guard$;
do $guard$ begin
 if to_regprocedure('marketplace116a.horizon_bad_keys(text[])') is not null or
   (select count(*) from pg_index i join pg_class c on c.oid=i.indexrelid
    where i.indrelid='marketplace116a.privacy_events'::regclass and i.indisvalid
      and c.relname in ('nexus_privacy_identity_overlap','nexus_privacy_order_overlap'))<>2
 then raise exception 'Unexpected HORIZON index baseline';end if;
end $guard$;
CREATE OR REPLACE FUNCTION marketplace116a.horizon_bad_keys(keys text[])
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select cardinality(keys) is distinct from 3
    or exists(select from unnest(keys) k where k is null or k!~'^[0-9a-f]{64}$')
    or (select count(distinct k) from unnest(keys) k)<>3
$function$
;
revoke all on function marketplace116a.horizon_bad_keys(text[]) from public,anon,authenticated;
grant execute on function marketplace116a.horizon_bad_keys(text[]) to service_role;
-- Index the exact blocking predicate. INSERT, UPDATE and DELETE maintain
-- coverage within the same transaction, including transitions to resolved.
create index horizon_privacy_blocker on marketplace116a.privacy_events(event_hash)
 where (outcome is null or outcome='pending_review') and
   (outcome is null or schema_version is distinct from '1.0' or identity_secret is null
    or marketplace116a.horizon_bad_keys(identity_keys));
create index horizon_financial_ref on marketplace116.financial_evidence(env,subject,(source->>'ref'));
create index horizon_finance_job on marketplace116.activity((data->>'job'))
 where env='production' and action='autonomy-finance-reconciliation';
-- Restrict planner preferences to two small, indexed predicates. Do not
-- modify the worker session, evidence rules, statement or lease deadlines.
CREATE OR REPLACE FUNCTION marketplace116a.privacy_scope_ready()
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
 SET enable_seqscan TO 'off'
AS $function$
 select count(*)=0 from marketplace116a.privacy_events
  where (outcome is null or outcome='pending_review') and
   (outcome is null or schema_version is distinct from '1.0' or identity_secret is null
    or marketplace116a.horizon_bad_keys(identity_keys))
$function$
;
CREATE OR REPLACE FUNCTION marketplace116a.privacy_keys_clear(keys text[])
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
 SET enable_seqscan TO 'off'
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
 saved bigint; distinct_orders bigint; verified boolean;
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
  -- The writer and the finisher lock the same job row. On a lost response,
  -- the subsequent statements see committed work or no work at all.
  -- Never recover a rate limit, integrity error, partial batch or refund.
  if j.operation='Financial reconciliation' and p_code='Provider temporarily unavailable'
    and pref.enabled and j.lease_until>clock_timestamp() and j.started_at is not null
    and exists(select from marketplace116.connection where env='production' and expires_at>clock_timestamp())
    and marketplace116a.privacy_scope_ready() then
   select c.authorizer into approver from marketplace116a.capabilities c
    join public.admin_members m on m.user_id=c.authorizer where c.operation=j.operation;
   if approver is not null then
    select count(*),count(distinct r.order_id),coalesce(bool_and(
      (r.actor_id=approver and r.recorded_at>=j.started_at and r.recorded_at<j.lease_until
       and f.revision=r.revision and f.order_basis_hash=r.order_basis_hash and f.document=r.after_document
       and q.result->>'outcome'='committed' and q.result->>'orderId'=r.order_id::text
       and q.result->>'requestId'=r.request_id::text and q.result->>'revision'=r.revision::text
       and q.result->>'orderBasisHash'=r.order_basis_hash and q.result->'document'=r.after_document
       and marketplace116a.privacy_order_clear(r.order_id)) is true),true)
     into saved,distinct_orders,verified
     from public.order_financial_revisions r
     left join public.order_financial_requests q on q.actor_id=r.actor_id and q.request_id=r.request_id and q.order_id=r.order_id
     left join public.order_financial_records f on f.order_id=r.order_id
     where r.request_id=md5('autonomy-fee:'||j.id::text||':'||r.order_id::text)::uuid;
    if verified and saved=distinct_orders and saved between 0 and 2 and
     (select count(*)=1 and bool_and((a.actor=approver and a.at>=j.started_at and a.at<j.lease_until and
       a.data=jsonb_build_object('job',j.id,'examined',saved,'applied',saved,'deferred',0,
        'refunds',0,'feeCreditMinor',0,'review',0,'stopped',false)) is true)
      from marketplace116.activity a where a.env='production' and a.action='autonomy-finance-reconciliation'
       and a.data->>'job'=j.id::text) and j.lease_until>clock_timestamp() then
     p_code:='OK';
     insert into marketplace116.activity(actor,env,action,data)
      values(approver,'production','autonomy-finance-acknowledged',jsonb_build_object('job',j.id,'verified',saved));
    end if;
   end if;
  end if;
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
