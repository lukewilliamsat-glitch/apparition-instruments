"""Generate an isolated psql test script using the exact deployment files."""
from pathlib import Path
folder=Path(__file__).parent
def read(name):return (folder/(name+'.sql')).read_text()
def run():
 prior=read('rollback')
 original=prior[prior.index('CREATE OR REPLACE FUNCTION'):prior.index('select cron.alter_job')]
 print('begin; set local plpgsql.check_asserts = on;')
 print(read('fixture'),read('prior-halt'),original,sep='\n')
 print("""revoke all on function marketplace116a.claim_due(timestamptz), public.marketplace116a_job(uuid,text,text) from public,anon,authenticated;""")
 print(read('scheduler-tests').replace(r'\i runtime/sentinel/migration.sql',read('migration')))
 print("""
 select public.seed_scheduler();
 insert into marketplace116a.jobs(operation,due_at,lease_until,status,started_at,finished_at,code)
   select operation,now()-interval '4 minutes',now()-interval '1 minute','succeeded',
          now()-interval '3 minutes',last_success,'OK' from marketplace116.automation where operation like '%retrieval';
 update marketplace116.automation set revision=2,failures=5,next_due=now()+interval '40 minutes',
   last_error='Provider or local prerequisite failed' where operation in ('Dispatch','Listing stock');
 insert into marketplace116.activity(actor,env,action,data,at)
   select authorizer,'production','automation-setting',jsonb_build_object('operation',operation,'revision',4,'enabled',true),timestamptz '2026-12-17 14:00:00+00'
   from marketplace116a.capabilities where operation in ('Order import','Financial reconciliation');
 insert into marketplace116a.jobs(operation,due_at,lease_until,status,finished_at,code)
   select operation,timestamptz '2026-12-19 05:49:00+00',timestamptz '2026-12-19 05:53:00+00','retry',
    timestamptz '2026-12-19 05:53:02+00','Lease expired' from marketplace116.automation
    where operation in ('Order import','Financial reconciliation');
 select marketplace116a.autonomy_halt(operation,id,'lease') from marketplace116a.jobs where status='retry';
 """)
 resume=read('resume')
 # Use nested exception blocks so each refusal must be deliberate and atomic.
 body=resume.split('$resume$')[1].strip()+';'
 def reject(what,setup,expected):
  print(f"""savepoint attempt;
   {setup}
   do $test$
   declare refused boolean:=false;
   begin
    begin
     {body}
    exception when raise_exception then
     if sqlerrm not like '{expected}%' then raise;end if;
     refused:=true;
    end;
    assert refused;
    raise notice 'PASS {what}';
   end $test$;
   rollback to attempt;release attempt;""")
 reject('no resume while missing receipts',"insert into marketplace116a.provider_intent values(gen_random_uuid(),null);",'Review credentials')
 reject('privacy prerequisite',"insert into marketplace116a.privacy_events values(true);",'Review credentials')
 reject('seller authority',"update marketplace116.connection set expires_at=now();",'Review credentials')
 reject('stale reader',"update marketplace116.automation set last_success=now()-interval '16 minutes' where operation='Order retrieval';",'Fresh retrieval')
 reject('stale settings revision',"update marketplace116.automation set revision=7 where operation='Order import';",'Automation settings changed')
 reject('post-start expiry',"update marketplace116a.jobs set started_at=now() where operation='Financial reconciliation';",'Only verified')
 reject('extra evidence',"insert into marketplace116.activity(env,data) select 'production',jsonb_build_object('job',id) from marketplace116a.jobs where operation='Order import';",'Only verified')
 print(resume)
 print("""do $$begin
  assert (select count(*)=6 from marketplace116.automation where enabled);
  assert (select count(*)=2 from marketplace116.automation where failures=1 and revision=6 and next_due is not null and last_error like '%lease');
  assert (select count(*)=2 from marketplace116.automation where failures=5 and revision=2 and next_due<=clock_timestamp()+interval '1 minute');
  assert (select count(*)=4 from marketplace116a.jobs);
  assert (select count(*)=0 from marketplace116a.provider_intent);
  raise notice 'PASS recovery via settings, failure history retained, no jobs or intents generated';
 end$$;""")
 reject('duplicate recovery',"select 1;",'Automation settings changed')
 print(read('rollback'))
 print("""do $$begin
  assert (select schedule='* * * * *' from cron.job where jobid=1);
  assert (select count(*)=4 from marketplace116a.jobs);
  raise notice 'PASS exact previous routine bodies and scheduler interval restored';
 end$$;rollback;""")
if __name__=='__main__':run()
