import re,sys,json,shutil
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_STORED
from hashlib import sha256
base,source,out=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert sha256(base.read_bytes()).hexdigest()=='f3005693d20fc7a3acefa746aa7180c9f607f831329aeda268cb2d40406557c9'
with ZipFile(base) as z:before={n:z.read(n) for n in z.namelist()}
files=before.copy()
for path in source.rglob('*'):
 if path.is_file():files[str(path.relative_to(source))]=path.read_bytes()
page=before['services/index.html'].decode()
# Replace only catalogue-controlled cards/options and wording; retain the accepted Services shell.
categories=['setup','fretwork','electronics','packages'];index=iter(categories)
page,count=re.subn(r'<div class="workshop-grid">.*?</div>',lambda m:'<div class="workshop-grid" data-service-category="'+next(index)+'"><p>Loading current services…</p></div>',page,flags=re.S)
assert count==4
page,count=re.subn(r'<select name="service" required>.*?</select>','<select name="service" required><option value="">Loading current services…</option></select>',page,flags=re.S);assert count==1
page,count=re.subn(r'<p class="workshop-quote">.*?</p>','',page,flags=re.S);assert count==3
page=page.replace('<nav class="workshop-sections"','<p id="catalogue-status" role="status" aria-live="polite">Loading current service prices…</p><noscript><p>Enable JavaScript to view current prices, or <a href="/contact/">contact us</a> to discuss services.</p></noscript><nav class="workshop-sections"')
page=page.replace('src="/services/enquiry.mjs"','src="/services/enquiry.mjs?v=114a"')
files['services/index.html']=page.encode()
app=before['admin/application.mjs'].decode()
anchor=" ['quartermaster','QUARTERMASTER: Workshop & fulfilment','/admin/quartermaster/','Stock & purchasing'],"
assert app.count(anchor)==1
app=app.replace(anchor,anchor+"\n ['workshop','Services & pricing','/admin/workshop/','THE WORKSHOP'],")
app=app.replace("export const workspaceDescriptions={", "export const workspaceDescriptions={workshop:'Manage public services, labour prices, descriptions and visibility. Changes become public only after Save.',")
files['admin/application.mjs']=app.encode()
# Version the shell import for existing Admin pages. Only this import changes in the gate.
gate=before['admin/admin-gate.mjs'].decode();assert "./application.mjs?build=nocturne89-nexus" in gate
gate=gate.replace('./application.mjs?build=nocturne89-nexus','./application.mjs?build=workshop114a')
files['admin/admin-gate.mjs']=gate.encode()
allowed={'services/index.html','services/enquiry.mjs','admin/application.mjs','admin/admin-gate.mjs'}
for name,value in before.items():
 if name not in allowed:assert files[name]==value,name
assert all(name.startswith(('services/','admin/workshop/')) for name in set(files)-set(before))
assert files['index.html']==before['index.html']
with ZipFile(out/'workshop114a-static.zip','w') as archive:
 for name,value in sorted(files.items()):
  info=ZipInfo(name,(1980,1,1,0,0,0));info.external_attr=0o100644<<16;archive.writestr(info,value,compress_type=ZIP_STORED)
manifest={'files':len(files),'changed':sorted(n for n in before if files[n]!=before[n]),'added':sorted(set(files)-set(before)),'inventory':{n:sha256(v).hexdigest() for n,v in sorted(files.items())}}
(out/'workshop114a-inventory.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n')
shutil.copyfile(base,out/'workshop114a-recovery.zip')
for n in ['workshop114a-static.zip','workshop114a-inventory.json']:print(sha256((out/n).read_bytes()).hexdigest(),n)
