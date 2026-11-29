import json,sys,shutil
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_STORED
from hashlib import sha256
base,source,out=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert sha256(base.read_bytes()).hexdigest()=='a1218b493f20b70c486fd692bcd98a824e3f4158ff973b50168c38a79e319919'
with ZipFile(base) as z:before={n:z.read(n) for n in z.namelist()}
files=before.copy()
old=before['index.html']
assert old.count(b'/assets/phantasm-home111/home.mjs')==1
files['index.html']=old.replace(b'/assets/phantasm-home111/home.mjs',b'/assets/phantasm-home112/home.mjs')
assert files['index.html'].split(b'</head>',1)[1]==old.split(b'</head>',1)[1]
assert (source/'home.mjs').read_bytes()==before['assets/phantasm-home111/home.mjs']
for name in ['home.mjs','scene.bundle.mjs']:files['assets/phantasm-home112/'+name]=(source/name).read_bytes()
assert all(files[n]==b for n,b in before.items() if n!='index.html')
assert len(files)==len(before)+2
with ZipFile(out/'phantasm112-static.zip','w') as z:
 for name,data in sorted(files.items()):
  info=ZipInfo(name,(1980,1,1,0,0,0));info.external_attr=0o100644<<16;z.writestr(info,data,compress_type=ZIP_STORED)
manifest={'files':len(files),'changed':['index.html'],'added':sorted(set(files)-set(before)),'homepage_body_unchanged':True,'standalone_unchanged':True,'inventory':{n:sha256(b).hexdigest() for n,b in sorted(files.items())}}
(out/'phantasm112-inventory.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n')
shutil.copyfile(base,out/'phantasm112-homepage-recovery.zip')
for name in ['phantasm112-static.zip','phantasm112-inventory.json']:print(sha256((out/name).read_bytes()).hexdigest(),name)
