-- Compare the pre-release behaviour in the same database and transaction.
select public.seed_scheduler();
do $$declare k uuid;begin
 update marketplace116.automation set next_due=now()+interval '1 day' where operation<>'Order import';
 k:=marketplace116a.claim_due(now());
 assert k is not null;
 perform marketplace116a.claim_due(now()+interval '4 minutes');
 assert (select not enabled from marketplace116.automation where operation='Order import');
 raise notice 'PASS prior incident reproduced without starting a worker';
end$$;
\i runtime/sentinel/migration.sql
select public.seed_scheduler();
do $$
declare op text; k uuid; k2 uuid; at_time timestamptz; i int; attempt int; state text; reason text; j record;
begin
 -- Six tasks fit in five minutes. Preserve a single lease for the whole service.
 at_time:=date_bin('30 seconds',now(),timestamptz '2000-01-01')+interval '30 seconds';
 for i in 1..10 loop
  k:=marketplace116a.claim_due(at_time);
  if i<=6 then
   assert k is not null;
   assert marketplace116a.claim_due(at_time) is null;
   assert public.marketplace116a_job(k,'begin') is not null;
   assert public.marketplace116a_job(k,'begin') is null;
   update marketplace116a.jobs set started_at=at_time where id=k returning * into j;
   if j.operation='Financial reconciliation' then
    insert into marketplace116.activity(env,action,data) values('production','autonomy-finance-reconciliation',jsonb_build_object('job',k,'examined',2,'applied',1,'deferred',1));
   end if;
   assert public.marketplace116a_job(k,'finish','OK')='true'::jsonb;
   assert public.marketplace116a_job(k,'finish','OK') is null;
   assert (select enabled and failures=0 and next_due=at_time+interval '5 minutes' from marketplace116.automation where operation=j.operation);
  else assert k is null; end if;
  at_time:=at_time+interval '30 seconds';
 end loop;
 assert (select count(distinct operation)=6 from marketplace116a.jobs where status='succeeded');
 assert marketplace116a.claim_due(at_time) is not null;
 raise notice 'PASS six operations, ten slots, anchored recurrence, no overlap or repeated begin/finish';
 foreach op in array array['Order import','Financial reconciliation'] loop
  perform public.seed_scheduler();
  update marketplace116.automation set next_due=now()+interval '1 day' where operation<>op;
  at_time:=now();
  for attempt in 1..3 loop
   k:=marketplace116a.claim_due(at_time);
   assert k is not null;
   assert marketplace116a.claim_due(at_time+interval '3 minutes') is null;
   assert public.marketplace116a_job(k,'begin') is null;
   assert public.marketplace116a_job(k,'finish','OK') is null;
   assert (select count(*)=attempt from marketplace116a.jobs where status='retry' and started_at is null);
   if attempt<3 then
    at_time:=at_time+interval '3 minutes'+make_interval(mins=>attempt*5);
    assert (select enabled and failures=attempt and next_due=at_time and revision=4 from marketplace116.automation where operation=op);
    assert marketplace116a.claim_due(at_time-interval '1 second') is null;
   else
    assert (select not enabled and revision=5 and next_due is null from marketplace116.automation where operation=op);
    assert (select count(*)=1 from marketplace116.activity where action='autonomy-safety-stop');
   end if;
  end loop;
  raise notice 'PASS % unstarted retries, increasing delay, old callbacks rejected and bounded stop',op;
  foreach state in array array['started','running','receipt','provider','disabled','privacy','untrusted','error','expired'] loop
   perform public.seed_scheduler();
   update marketplace116.automation set next_due=now()+interval '1 day' where operation<>op;
   k:=marketplace116a.claim_due(now());assert k is not null;
   case state
    when 'started' then update marketplace116a.jobs set started_at=now() where id=k;
    when 'running' then perform public.marketplace116a_job(k,'begin');
    when 'receipt' then insert into marketplace116.activity(env,action,data) values('production','evidence',jsonb_build_object('job',k));
    when 'provider' then insert into marketplace116a.provider_intent values(k,now());
    when 'disabled' then update marketplace116.automation set enabled=false,next_due=null where operation=op;
    when 'privacy' then insert into marketplace116a.privacy_events values(true);perform public.marketplace116a_job(k,'begin');
    when 'untrusted' then delete from marketplace116a.capabilities where operation=op;perform public.marketplace116a_job(k,'begin');
    when 'error' then perform public.marketplace116a_job(k,'begin');perform public.marketplace116a_job(k,'finish','Integrity failure');
    when 'expired' then
     update marketplace116a.jobs set lease_until=now()-interval '1 second' where id=k;
     assert public.marketplace116a_job(k,'begin') is null;
     update marketplace116a.jobs set status='running',started_at=now()-interval '1 minute' where id=k;
     perform public.marketplace116a_job(k,'finish','OK');
   end case;
   assert marketplace116a.claim_due(now()+interval '5 minutes') is null;
   assert (select not enabled and next_due is null from marketplace116.automation where operation=op),state;
  end loop;
  raise notice 'PASS % expired writers, privacy, receipt, authority and disabled-state protections',op;
 end loop;
 perform public.seed_scheduler();
 update marketplace116.automation set next_due=now()+interval '1 day' where operation<>'Financial reconciliation';
 k:=marketplace116a.claim_due(now());
 perform public.marketplace116a_job(k,'begin');
 perform public.marketplace116a_job(k,'finish','OK');
 assert (select not enabled and last_error like '%receipt' from marketplace116.automation where operation='Financial reconciliation');
 perform public.seed_scheduler();
 update marketplace116.automation set next_due=now()+interval '1 day' where operation not in ('Listing stock','Dispatch');
 update marketplace116.automation set failures=1 where operation='Order import';
 assert marketplace116a.claim_due(now()) is null;
 update marketplace116.automation set failures=0,last_success=now()-interval '20 minutes' where operation='Order import';
 assert marketplace116a.claim_due(now()) is null;
 update marketplace116.automation set last_success=now() where operation='Order import';
 assert marketplace116a.claim_due(now()) is not null;
 perform public.seed_scheduler();
 update marketplace116.connection set expires_at=now();
 assert marketplace116a.claim_due(now()) is null;
 assert (select schedule='* * * * *' from cron.job where jobid=2);
 raise notice 'PASS missing finance receipt, stale importer, seller expiry and unrelated schedule';
end$$;
