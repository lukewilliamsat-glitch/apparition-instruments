import subprocess,json,concurrent.futures
service=dict(name='Concurrent fixture',description='Race fixture',category='setup',pricing='fixed',price_pence=6001,display_order=20,status='published')
query="begin;set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';set local role authenticated;select public.workshop114a_service_save('setup-polish',1,$value$"+json.dumps(service)+"$value$::jsonb,gen_random_uuid());select pg_sleep(0.3);commit;"
def run(_):return subprocess.run(['psql','-X','-v','ON_ERROR_STOP=1','-c',query],capture_output=True,text=True)
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(run,[1,2]))
assert sorted(r.returncode==0 for r in results)==[False,True],[(r.returncode,r.stderr) for r in results]
assert any('Service changed' in r.stderr for r in results)
count=subprocess.check_output(['psql','-X','-At','-c',"select count(*) from workshop114a.change where service_id='setup-polish'"],text=True).strip()
assert count=='1',count
print('PASS concurrent same-revision saves: one commit, one stale rejection, one audit event')
