-- One-time, owner-gated recovery. Use only after migration.sql has passed verification.
-- Keep every existing error and failure count until an actual worker succeeds.
set local lock_timeout='2s';
set local statement_timeout='12s';
do $resume$
declare
 a marketplace116.automation%rowtype;
 j marketplace116a.jobs%rowtype;
 approved_by uuid;
 changed jsonb;
 n int:=0;
begin
 if not pg_try_advisory_xact_lock(hashtextextended('marketplace116a-schedule',0)) then
  raise exception 'Retry between scheduler ticks' using errcode='55P03';
 end if;
 if not exists(select from cron.job where jobname='marketplace116a-due' and active
   and command='select marketplace116a.tick()' and schedule='30 seconds')
  or (select md5(prosrc) from pg_proc where oid='marketplace116a.claim_due(timestamptz)'::regprocedure)<>'bbc244407c749ad1b08c42efd7823fe5'
  or (select md5(prosrc) from pg_proc where oid='public.marketplace116a_job(uuid,text,text)'::regprocedure)<>'1d4d485bf32beffcf42887d0cf93ea66'
 then raise exception 'Scheduler verification required'; end if;
 lock table marketplace116a.privacy_events in share mode;
 perform 1 from marketplace116.automation order by operation for update;
 perform 1 from marketplace116a.capabilities order by operation for share;
 perform 1 from marketplace116.connection where env='production' for share;
 if marketplace116a.privacy_scope_ready() is not true
  or (select count(*) from marketplace116.connection where env='production' and expires_at>clock_timestamp())<>1
  or exists(select from marketplace116a.jobs where status in ('running','queued'))
  or exists(select from marketplace116a.provider_intent where confirmed_at is null)
  or exists(select from marketplace116.financial_evidence where attribution_state='conflict')
  or exists(select from marketplace116a.import_attempts where state not in ('imported','failed'))
  or (select count(*) from marketplace116a.capabilities c join public.admin_members m on m.user_id=c.authorizer
      where c.provider_verified_at is not null and c.operation in ('Order retrieval','Financial retrieval','Order import','Financial reconciliation','Listing stock','Dispatch'))<>6
 then raise exception 'Review credentials, privacy, active jobs and unresolved receipts'; end if;
 if (select count(*) from marketplace116.automation r where r.operation in ('Order retrieval','Financial retrieval')
     and r.enabled and r.failures=0 and r.minutes=5 and r.last_success between now()-interval '15 minutes' and now()
     and exists(select from marketplace116a.jobs t where t.operation=r.operation and t.status='succeeded'
       and t.code='OK' and t.finished_at=r.last_success and t.started_at is not null))<>2
  or (select count(*) from marketplace116.automation r join marketplace116a.capabilities c using(operation)
    join marketplace116.connection s on s.env='production' and c.evidence='NEXUS verified seller scope '||md5(s.subject)
    where r.operation in ('Listing stock','Dispatch') and r.enabled and r.minutes=5 and r.revision=2)<>2
 then raise exception 'Fresh retrieval receipts and unchanged outbound authority required'; end if;
 for a in select * from marketplace116.automation where operation in ('Order import','Financial reconciliation') order by operation desc loop
  if a.enabled or a.revision<>5 or a.minutes<>5 or a.failures<>1 or a.next_due is not null
   or a.last_error is distinct from 'Automation stopped for review - lease'
  then raise exception 'Automation settings changed. No recovery applied'; end if;
  select authorizer into strict approved_by from marketplace116a.capabilities where operation=a.operation;
  select * into strict j from marketplace116a.jobs t where t.operation=a.operation order by t.due_at desc limit 1 for update;
  if j.started_at is not null or j.status is distinct from 'retry' or j.code is distinct from 'Lease expired'
   or j.finished_at is null or j.finished_at<j.lease_until
   or (j.due_at at time zone 'UTC')::date<>date '2026-12-19'
   or not exists(select from marketplace116.activity x where x.actor=approved_by and x.env='production'
      and x.action='automation-setting' and x.data->>'operation'=a.operation and x.data->>'revision'='4'
      and x.data->>'enabled'='true' and x.at<j.due_at)
   or (select count(*) from marketplace116.activity x where x.env='production' and x.data->>'job'=j.id::text)<>1
   or not exists(select from marketplace116.activity x where x.actor=approved_by and x.env='production'
      and x.action='autonomy-safety-stop' and x.data->>'operation'=a.operation
      and x.data->>'job'=j.id::text and x.data->>'reason'='lease')
   or exists(select from marketplace116a.provider_intent i where i.job=j.id)
  then raise exception 'Only verified unstarted lease stops may be resumed'; end if;
  -- The existing settings routine enforces its own admin, consent, revision and privacy checks.
  changed:=public.marketplace116a_admin(approved_by,'production','settings',
    jsonb_build_object('operation',a.operation,'enabled',true,'minutes',a.minutes,'revision',a.revision));
  if changed->>'enabled' is distinct from 'true' or changed->>'revision' is distinct from '6' then
   raise exception 'Existing settings receipt missing';
  end if;
  update marketplace116.automation set next_due=clock_timestamp() where operation=a.operation and revision=6 and enabled;
  if not found then raise exception 'Expected an enabled operation';end if;
  n:=n+1;
 end loop;
 if n<>2 then raise exception 'Both preconditions must still hold';end if;
 -- Clear only the importer-dependent delay. No outbound write can run before a fresh successful import.
 update marketplace116.automation set next_due=least(next_due,clock_timestamp()+interval '1 minute')
 where enabled and operation in ('Listing stock','Dispatch') and revision=2
   and last_error='Provider or local prerequisite failed' and failures>0;
end $resume$;
