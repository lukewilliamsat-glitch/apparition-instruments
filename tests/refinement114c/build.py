import sys,os,shutil,json,re,subprocess
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_STORED
from hashlib import sha256
base,root,out,runtime=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert sha256(base.read_bytes()).hexdigest()=='479958993f18c2056e4b43ae5cef8f03f699d53da27c338316a57788c7c4fa29'
with ZipFile(base) as z:before={n:z.read(n) for n in z.namelist()}
files=before.copy();source=root/'tests/refinement114c'
for name,groups in [('home',[102,104,105,106,107,108,109,110,111,112]),('architect',[102,104,108,112])]:
 dest=out/'src'/name;dest.mkdir(parents=True,exist_ok=True)
 for group in groups:
  path=root/('tests/specimen102/src/phantasm' if group==102 else 'tests/phantasm'+str(group)+'/src/phantasm')
  for p in path.glob('*'):
   if p.is_file():shutil.copyfile(p,dest/p.name)
 if name=='architect':
  for p in (root/'tests/architect113/src/architect113').glob('*'):shutil.copyfile(p,dest/p.name)
 for p in (source/name).glob('*'):shutil.copyfile(p,dest/p.name)
 for name2 in ['specimen.mjs','orange-drop.mjs']:
  p=dest/name2;p.write_text(p.read_text().replace('/phantasm/assets/sv-00','/assets/phantasm-home109/sv-00'))
 entry='scene' if name=='home' else 'viewer'
 subprocess.run([str(runtime/'node_modules/.bin/esbuild'),str(dest/(entry+'.mjs')),'--bundle','--minify','--format=esm','--outfile='+str(dest/(entry+'.bundle.mjs'))],env={**os.environ,'NODE_PATH':str(runtime/'node_modules')},check=True)
 if name=='home':
  for n in ['home.mjs','scene.bundle.mjs','inspection.css']:files['assets/refinement114c/'+n]=(dest/n).read_bytes()
 else:
  for n in ['entry.mjs','contract.mjs','viewer.bundle.mjs']:files['architect113/'+n]=(dest/n).read_bytes()
for p in (source/'src').rglob('*'):
 if p.is_file():files[str(p.relative_to(source/'src'))]=p.read_bytes()
page=before['index.html'].decode();page=page.replace('/assets/phantasm-home112/home.mjs','/assets/refinement114c/home.mjs')
page=page.replace('</head>','<link rel="stylesheet" href="/assets/refinement114c/inspection.css"></head>')
start=page.index('<div class="inspect-controls"');end=page.index('</div>',start)+6
page=page[:start]+'''<div class="inspect-controls" aria-label="Select component study"><button data-part="full" aria-pressed="true">Full Harness</button><button data-part="pot" aria-pressed="false">CTS 450G Pot</button><button data-part="715" aria-pressed="false">715P Capacitor</button></div>'''+page[end:]
files['index.html']=page.encode()
# Exact accepted Chapter I/III HTML and all content below the hero are preserved.
for id in ['ph-void','ph-revelation']:
 pattern='<section[^>]*id="'+id+'".*?</section>'
 assert re.search(pattern,page,re.S).group()==re.search(pattern,before['index.html'].decode(),re.S).group()
files['les-paul-kits/index.html']=before['les-paul-kits/index.html'].replace(b'/architect113/entry.mjs"',b'/architect113/entry.mjs?v=114c"')
app=before['admin/application.mjs'].decode();needle="q=new URLSearchParams(location.search);";assert needle in app
app=app.replace(needle,needle+"if(p.startsWith('/admin/workshop/'))return 'workshop';")
files['admin/application.mjs']=app.encode();files['admin/admin-gate.mjs']=before['admin/admin-gate.mjs'].replace(b'build=workshop114b',b'build=refinement114c')
page=before['services/index.html'].decode();idx=page.index('<nav class="workshop-sections"')
page=page[:idx]+'''<section class="workshop-location" aria-labelledby="workshop-location-heading"><h2 id="workshop-location-heading">Based in Mansfield.</h2><p>Nottinghamshire, United Kingdom</p><p>Independent guitar servicing, precision electronics and fretwork, based in the heart of Nottinghamshire.</p><p>Instrument drop-off and collection arrangements are agreed directly when confirming your service.</p></section>'''+page[idx:]
assert 'name="issues"' in page
page=page.replace('Existing issues','Existing Issues (If Applicable)').replace('Existing Issues</','Existing Issues (If Applicable)</')
assert re.search(r'<textarea[^>]*name="issues"[^>]*>',page).group().find('required')==-1
files['services/index.html']=page.encode()
# Public catalogue page JS, contact integration, all electrical definitions, commercial code,
# existing specimens, standalone PHANTASM and operational job files are unchanged.
allowed={'index.html','les-paul-kits/index.html','admin/application.mjs','admin/admin-gate.mjs','admin/workshop/pricing/index.html','admin/workshop/workshop.mjs','admin/workshop/workshop.css','services/index.html','architect113/entry.mjs','architect113/contract.mjs','architect113/viewer.bundle.mjs'}
for n,b in before.items():
 if n not in allowed:assert files[n]==b,n
assert all(n.startswith('assets/refinement114c/') for n in set(files)-set(before))
with ZipFile(out/'refinement114c-static.zip','w') as z:
 for n,b in sorted(files.items()):
  info=ZipInfo(n,(1980,1,1,0,0,0));info.external_attr=0o100644<<16;z.writestr(info,b,compress_type=ZIP_STORED)
manifest={'files':len(files),'changed':sorted(n for n in before if files[n]!=before[n]),'added':sorted(set(files)-set(before)),'electrical_and_commercial_unchanged':True,'standalone_unchanged':True,'specimen_assets_unchanged':True,'inventory':{n:sha256(b).hexdigest() for n,b in sorted(files.items())}}
(out/'refinement114c-inventory.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n');shutil.copyfile(base,out/'refinement114c-recovery.zip')
for n in ['refinement114c-static.zip','refinement114c-inventory.json']:print(sha256((out/n).read_bytes()).hexdigest(),n)
