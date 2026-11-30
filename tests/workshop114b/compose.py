import sys,json,shutil
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_STORED
from hashlib import sha256
base,source,out=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert sha256(base.read_bytes()).hexdigest()=='8ec7af501e6890ca574632bcf5690278af505beeaf6a5b7e7fca88b15c88d57a'
with ZipFile(base) as z:before={n:z.read(n) for n in z.namelist()}
files=before.copy()
for p in source.rglob('*'):
 if p.is_file():files[str(p.relative_to(source))]=p.read_bytes()
app=before['admin/application.mjs'].decode();needle="['workshop','Services & pricing','/admin/workshop/','THE WORKSHOP']";assert needle in app
app=app.replace(needle,"['workshop','Workshop operations','/admin/workshop/','THE WORKSHOP']")
app=app.replace("Manage public services, labour prices, descriptions and visibility. Changes become public only after Save.","Manage instrument servicing, enquiries, quotations, job cards and service pricing.")
files['admin/application.mjs']=app.encode()
gate=before['admin/admin-gate.mjs'].decode();assert 'build=workshop114a' in gate
files['admin/admin-gate.mjs']=gate.replace('build=workshop114a','build=workshop114b').encode()
allowed={'admin/application.mjs','admin/admin-gate.mjs','admin/workshop/index.html'}
for n,v in before.items():
 if n not in allowed:assert files[n]==v,n
assert all(n.startswith('admin/workshop/') for n in set(files)-set(before))
assert files['services/index.html']==before['services/index.html']
assert files['index.html']==before['index.html']
with ZipFile(out/'workshop114b-static.zip','w') as archive:
 for n,v in sorted(files.items()):
  info=ZipInfo(n,(1980,1,1,0,0,0));info.external_attr=0o100644<<16;archive.writestr(info,v,compress_type=ZIP_STORED)
manifest={'files':len(files),'changed':sorted(n for n in before if files[n]!=before[n]),'added':sorted(set(files)-set(before)),'inventory':{n:sha256(v).hexdigest() for n,v in sorted(files.items())}}
(out/'workshop114b-inventory.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n')
shutil.copyfile(base,out/'workshop114b-recovery.zip')
for n in ['workshop114b-static.zip','workshop114b-inventory.json']:print(sha256((out/n).read_bytes()).hexdigest(),n)
