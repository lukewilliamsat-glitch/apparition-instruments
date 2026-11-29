import json,sys,re,shutil
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_STORED
from hashlib import sha256
base,source,out=map(Path,sys.argv[1:])
out.mkdir(parents=True,exist_ok=True)
assert sha256(base.read_bytes()).hexdigest()=='a8fd9c48123e1a2ae6320661854942427c4cb8ddc0360db9e9235d595ee992ce'
with ZipFile(base) as archive:before={name:archive.read(name) for name in archive.namelist()}
files=before.copy()
old=before['index.html'].decode()
hero=re.search(r'<section class="hero".*?</section>',old,re.S)
assert hero and 'Make your' in hero.group()
replacement=(source/'hero.html').read_text()
page=old[:hero.start()]+replacement+old[hero.end():]
links='<link rel="stylesheet" href="/assets/phantasm-home109/home.css"><script type="module" src="/assets/phantasm-home109/home.mjs"></script>'
page=page.replace('</head>',links+'</head>')
files['index.html']=page.encode()
# The retained page following the hero is identical, including the bottom CTA.
assert page[page.index('</noscript>',page.index(replacement[:30]))+len('</noscript>'):]==old[hero.end():]
assert old[:hero.start()].replace('</head>',links+'</head>')==page[:page.index(replacement[:30])]
prefix='assets/phantasm-home109/'
for name in ['home.mjs','home.css','scene.bundle.mjs']:
 files[prefix+name]=(source/name).read_bytes()
for name in ['sv-001.glb','sv-002.glb']:
 files[prefix+name]=before['phantasm/assets/'+name]
for name in ['THREE-LICENSE.txt','MESHOPT-LICENSE.txt']:
 files[prefix+name]=before['phantasm/'+name]
assert all(files[name]==data for name,data in before.items() if name!='index.html')
assert [name for name in before if files[name]!=before[name]]==['index.html']
assert all(name.startswith(prefix) for name in set(files)-set(before))
with ZipFile(out/'phantasm109-static.zip','w') as archive:
 for name,data in sorted(files.items()):
  info=ZipInfo(name,(1980,1,1,0,0,0));info.external_attr=0o100644<<16
  archive.writestr(info,data,compress_type=ZIP_STORED)
manifest={'files':len(files),'changed':['index.html'],'added':sorted(set(files)-set(before)),
 'preserved_below_hero':True,'standalone_unchanged':True,
 'inventory':{name:sha256(data).hexdigest() for name,data in sorted(files.items())}}
(out/'phantasm109-inventory.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n')
# Private Actions recovery only. No recovery page enters the public file set.
shutil.copyfile(base,out/'phantasm109-homepage-recovery.zip')
(out/'phantasm109-original-homepage.html').write_bytes(before['index.html'])
for name in ['phantasm109-static.zip','phantasm109-inventory.json','phantasm109-homepage-recovery.zip']:
 print(sha256((out/name).read_bytes()).hexdigest(),name)
