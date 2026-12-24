"""Exercise two concurrent tabs against the genuine WELCOME claim trigger in CI."""
from concurrent.futures import ThreadPoolExecutor
from subprocess import run
from threading import Barrier
from os import environ

if environ.get("GITHUB_ACTIONS") != 'true' or environ.get('RUNNER_ENVIRONMENT') != 'github-hosted':
    raise SystemExit('Use the isolated CI runner')

def sql(statement,strict=True):
    return run(['sudo','-u','postgres','psql','-XqAt','-v','ON_ERROR_STOP=1','-v',
                'VERBOSITY=verbose','-d','welcome_qa'],input=statement,
               text=True,capture_output=True,check=strict,timeout=12)

check = sql("SELECT position('fixture.admin' in pg_get_functiondef('coronation122b.admin_actor()'::regprocedure))>0")
if check.stdout.strip()!='t':
    raise SystemExit('Disposable checkout database required')

rule='00000000-0000-4000-8000-000000000001'
orders=['20000000-0000-4000-8000-000000000041','20000000-0000-4000-8000-000000000042']
for idx,oid in enumerate(orders):
    owner=oid.replace('20000000','10000000')
    email=['concurrent@example.test','Concurrent@EXAMPLE.test'][idx]
    sql(f"""
      BEGIN;
      INSERT INTO auth.users VALUES ('{owner}','{email}',now());
      INSERT INTO public.orders VALUES ('{oid}','WEBSITE','{owner}','unpaid','{{}}',558,0,NULL);
      INSERT INTO coronation122b.checkout_quotes VALUES ('{oid}',40,jsonb_build_array(jsonb_build_object('id','{rule}','discountMinor',40)));
      COMMIT;
    """)
barrier=Barrier(2,timeout=5)
def claim(oid):
    barrier.wait()
    return sql(f"""BEGIN;
      SET LOCAL lock_timeout = '6s';
      INSERT INTO coronation122b.claims(order_id,rule_id,rule_revision) VALUES ('{oid}','{rule}',3);
      SELECT pg_sleep(0.45);
      COMMIT;""",False)

with ThreadPoolExecutor(2) as executor:
    outcomes=list(executor.map(claim,orders))
failed=[r for r in outcomes if r.returncode]
if len(failed)!=1 or 'PT409' not in failed[0].stderr:
    raise SystemExit('Expected exactly one duplicate offer rejection')
count=sql(f"select count(*) from coronation122b.claims where order_id in ('{orders[0]}','{orders[1]}') and released_at is null;")
if count.stdout.strip()!='1':
    raise SystemExit('Expected one active claim')
print('PASS simultaneous transactions with two user IDs and the same normalised address produced exactly one claim')
