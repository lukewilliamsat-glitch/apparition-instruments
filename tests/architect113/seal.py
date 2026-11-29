import json,sys,shutil
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_STORED
from hashlib import sha256
base,source,out=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert sha256(base.read_bytes()).hexdigest()=='022a3cb9974dd0ba192368a4b026970a70a203b7611b3f1431783aa4a58d88ed'
with ZipFile(base) as archive:before={name:archive.read(name) for name in archive.namelist()}
files=before.copy();route='les-paul-kits/index.html'
old=before[route]
addition=b'<link rel="stylesheet" href="/architect113/viewer.css"><script type="module" src="/architect113/entry.mjs"></script>'
assert old.count(b'</head>')==1
files[route]=old.replace(b'</head>',addition+b'</head>')
assert files[route].replace(addition,b'')==old
for name in ['entry.mjs','contract.mjs','viewer.css','viewer.bundle.mjs']:files['architect113/'+name]=(source/name).read_bytes()
assert all(files[name]==value for name,value in before.items() if name!=route)
assert files['index.html']==before['index.html']
assert all(files[name]==value for name,value in before.items() if name.startswith('phantasm/') or name.startswith('assets/phantasm-home'))
assert len(files)==len(before)+4
with ZipFile(out/'architect113-static.zip','w') as archive:
 for name,value in sorted(files.items()):
  info=ZipInfo(name,(1980,1,1,0,0,0));info.external_attr=0o100644<<16;archive.writestr(info,value,compress_type=ZIP_STORED)
manifest={'files':len(files),'changed':[route],'added':sorted(set(files)-set(before)),'commercial_javascript_unchanged':True,'homepage_unchanged':True,'standalone_unchanged':True,'inventory':{name:sha256(value).hexdigest() for name,value in sorted(files.items())}}
(out/'architect113-inventory.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n')
shutil.copyfile(base,out/'architect113-recovery.zip')
for name in ['architect113-static.zip','architect113-inventory.json']:print(sha256((out/name).read_bytes()).hexdigest(),name)
