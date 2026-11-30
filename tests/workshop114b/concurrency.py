import subprocess,concurrent.futures,json
# Disposable CI PostgreSQL only. The fixture customer is never installed in production.
actor="set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';"
def sql(q):return subprocess.run(['psql','-X','-v','ON_ERROR_STOP=1','-Atc',actor+q],capture_output=True,text=True)
id='30000000-0000-4000-8000-000000000001'
r=sql("select public.workshop114b_write('%s',0,'save','{\"kind\":\"customer\",\"status\":\"active\",\"data\":{\"name\":\"Concurrency fixture\"}}',gen_random_uuid());"%id);assert r.returncode==0,r.stderr
def save(n):return sql("select public.workshop114b_write('%s',1,'save','{\"kind\":\"customer\",\"status\":\"active\",\"data\":{\"name\":\"Concurrent edit %d\"}}',gen_random_uuid());"%(id,n))
with concurrent.futures.ThreadPoolExecutor(2) as pool:results=list(pool.map(save,range(2)))
assert sum(r.returncode==0 for r in results)==1,[r.stderr for r in results]
r=sql("select revision||':'||(select count(*) from workshop114b.audit where record_id='%s') from workshop114b.record where id='%s'"%(id,id));assert r.stdout.strip().splitlines()[-1]=='2:2',r.stdout
print('PASS native concurrent saves: one commit, one stale rejection, two total audit receipts')
