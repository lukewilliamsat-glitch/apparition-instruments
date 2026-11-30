import sys,os,json,subprocess,shutil,re
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_STORED
from hashlib import sha256
base,root,out,runtime=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert sha256(base.read_bytes()).hexdigest()=='61cd940df38a8613a00947e88cd1f8271889f3d4ebfcc3d0ba7f33beb9c46596'
with ZipFile(base) as z:files={n:z.read(n) for n in z.namelist()}
before=dict(files);src=root/'tests/evolution115c';work=out/'architect';work.mkdir(exist_ok=True)
for path in [root/'tests/specimen102/src/phantasm',root/'tests/phantasm104/src/phantasm',root/'tests/phantasm108/src/phantasm',root/'tests/phantasm112/src/phantasm',root/'tests/architect113/src/architect113',root/'tests/trinity115a/architect',root/'tests/grandarchive115b/architect',src/'architect']:
 for p in path.glob('*'):
  if p.is_file():shutil.copyfile(p,work/p.name)
for n in ['specimen.mjs','orange-drop.mjs']:
 p=work/n;p.write_text(p.read_text().replace('/phantasm/assets/sv-00','/assets/phantasm-home109/sv-00'))
def bundle(a,b):subprocess.run([str(runtime/'node_modules/.bin/esbuild'),str(a),'--bundle','--minify','--format=esm','--outfile='+str(b)],env={**os.environ,'NODE_PATH':str(runtime/'node_modules')},check=True)
bundle(work/'viewer.mjs',work/'viewer.bundle.mjs')
for n in ['entry.mjs','contract.mjs','viewer.bundle.mjs']:files['architect113/'+n]=(work/n).read_bytes().replace(b'v=115b',b'v=115c')
files['les-paul-kits/index.html']=files['les-paul-kits/index.html'].replace(b'entry.mjs?v=115b',b'entry.mjs?v=115c')
for p in (src/'src').rglob('*'):
 if p.is_file():files[str(p.relative_to(src/'src'))]=p.read_bytes()
bundle(src/'src/specimen-vault/viewer.mjs',out/'viewer.bundle.mjs');files['specimen-vault/viewer.bundle.mjs']=(out/'viewer.bundle.mjs').read_bytes()
for n in ['specimen-vault/index.html','admin/specimen-vault/index.html']:files[n]=files[n].replace(b'v=115b',b'v=115c')
files['specimen-vault/app.mjs']=files['specimen-vault/app.mjs'].replace(b"'./viewer.bundle.mjs'",b"'./viewer.bundle.mjs?v=115c'")
for folder,target in [('admin','admin'),('customer','les-paul-kits')]:
 for p in (src/folder).glob('*.mjs'):files[target+'/'+p.name]=p.read_bytes()
for n in ['admin/admin.mjs','admin/application.mjs','les-paul-kits/kits.mjs','les-paul-kits/fields.mjs']:
 s=files[n].decode();s=re.sub(r'(assembly-ui|fields|choice-details)\.mjs(?:\?[^\"\']*)?',r'\1.mjs?v=115c',s);files[n]=s.encode()
for p in (src/'thumbnails').glob('*.png'):files['assets/evolution115c/'+p.name]=p.read_bytes()
# Accepted homepage and all previously public component assets remain exact.
assert files['index.html']==before['index.html']
for n in before:
 if n.startswith(('assets/phantasm-home','assets/trinity115a/')):assert files[n]==before[n],n
assert files['_redirects']==before['_redirects']
assert not any(n.endswith(('.step','.stp')) or any(x in n for x in ['sv-017.glb','sv-012.glb','sv-018a.glb','sv-018b.glb','sv-019.glb']) for n in files)
with ZipFile(out/'evolution115c-static.zip','w') as z:
 for n,b in sorted(files.items()):
  i=ZipInfo(n,(1980,1,1,0,0,0));i.external_attr=0o100644<<16;z.writestr(i,b,compress_type=ZIP_STORED)
manifest={'files':len(files),'sourceBase':'115B','changed':sorted(n for n in before if before[n]!=files[n]),'added':sorted(set(files)-set(before)),'inventory':{n:sha256(b).hexdigest() for n,b in sorted(files.items())}}
(out/'evolution115c-inventory.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n');shutil.copyfile(base,out/'evolution115c-recovery.zip')
for n in ['evolution115c-static.zip','evolution115c-inventory.json']:print(n,sha256((out/n).read_bytes()).hexdigest())
