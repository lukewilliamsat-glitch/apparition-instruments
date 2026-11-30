import sys,os,shutil,json,subprocess
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_STORED
from hashlib import sha256
base,root,out,runtime=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert sha256(base.read_bytes()).hexdigest()=='0c15a9dd195b8b645d10341d91fc77d7f278fcfba8d5f4c873d39df67ba40ba0'
with ZipFile(base) as z:before={n:z.read(n) for n in z.namelist()}
files=before.copy();source=root/'tests/trinity115a';dest=out/'src';dest.mkdir(exist_ok=True)
for group in [102,104,108,112]:
 path=root/('tests/specimen102/src/phantasm' if group==102 else 'tests/phantasm'+str(group)+'/src/phantasm')
 for p in path.glob('*'):
  if p.is_file():shutil.copyfile(p,dest/p.name)
for path in [root/'tests/architect113/src/architect113',source/'architect']:
 for p in path.glob('*'):
  if p.is_file():shutil.copyfile(p,dest/p.name)
for n in ['specimen.mjs','orange-drop.mjs']:
 p=dest/n;p.write_text(p.read_text().replace('/phantasm/assets/sv-00','/assets/phantasm-home109/sv-00'))
subprocess.run([str(runtime/'node_modules/.bin/esbuild'),str(dest/'viewer.mjs'),'--bundle','--minify','--format=esm','--outfile='+str(dest/'viewer.bundle.mjs')],env={**os.environ,'NODE_PATH':str(runtime/'node_modules')},check=True)
for n in ['entry.mjs','contract.mjs','specimens.mjs','viewer.bundle.mjs']:files['architect113/'+n]=(dest/n).read_bytes()
for p in (source/'assets').glob('*.glb'):files['assets/trinity115a/'+p.name]=p.read_bytes()
files['assets/trinity115a/register.json']=(source/'register.json').read_bytes()
# Cache identity is versioned without changing the commercial application.
for n in ['entry.mjs','contract.mjs']:
 key='architect113/'+n;files[key]=files[key].replace(b"'./contract.mjs'",b"'./contract.mjs?v=115a'").replace(b"'./specimens.mjs'",b"'./specimens.mjs?v=115a'").replace(b"'./viewer.bundle.mjs'",b"'./viewer.bundle.mjs?v=115a'")
files['les-paul-kits/index.html']=before['les-paul-kits/index.html'].replace(b'entry.mjs?v=114c',b'entry.mjs?v=115a')
allowed={'les-paul-kits/index.html','architect113/entry.mjs','architect113/contract.mjs','architect113/viewer.bundle.mjs'}
for n,b in before.items():
 if n not in allowed:assert files[n]==b,n
assert set(files)-set(before)=={'architect113/specimens.mjs',*[ 'assets/trinity115a/'+p.name for p in (source/'assets').glob('*.glb')],'assets/trinity115a/register.json'}
with ZipFile(out/'trinity115a-static.zip','w') as z:
 for n,b in sorted(files.items()):
  info=ZipInfo(n,(1980,1,1,0,0,0));info.external_attr=0o100644<<16;z.writestr(info,b,compress_type=ZIP_STORED)
manifest={'files':len(files),'changed':sorted(n for n in before if files[n]!=before[n]),'added':sorted(set(files)-set(before)),'homepage_unchanged':True,'electrical_and_commercial_unchanged':True,'original_specimens_unchanged':True,'inventory':{n:sha256(b).hexdigest() for n,b in sorted(files.items())}}
(out/'trinity115a-inventory.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n');shutil.copyfile(base,out/'trinity115a-recovery.zip')
for n in ['trinity115a-static.zip','trinity115a-inventory.json']:print(sha256((out/n).read_bytes()).hexdigest(),n)
