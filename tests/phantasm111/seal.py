import json,sys,shutil
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_STORED
from hashlib import sha256
base,source,out=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert sha256(base.read_bytes()).hexdigest()=='e4a79acbed9b96a6ef2efc440c4ce1654901af72677c6aa6ae9ea727b66fa00f'
with ZipFile(base) as z:before={n:z.read(n) for n in z.namelist()}
files=before.copy();old=before['index.html'].decode()
start=old.index('<section id="ph-home"');end=old.index('</noscript>',start)+len('</noscript>')
hero=(source/'hero.html').read_text().rstrip()
assert hero.count('class="chapter')==3
assert 'id="ph-signal"' not in hero and 'Chapter IV' not in hero
assert all(h in hero for h in ['The anatomy <br><em>of tone.</em>','Precision in <br><em>every connection.</em>','Make your <br><em>presence heard.</em>'])
assert 'href="/circuit-forge/"' not in hero
page=old[:start]+hero+old[end:]
page=page.replace('/assets/phantasm-home110/home.css','/assets/phantasm-home111/home.css').replace('/assets/phantasm-home110/home.mjs','/assets/phantasm-home111/home.mjs')
assert page[page.index('</noscript>',start)+len('</noscript>'):]==old[end:]
assert page[:start]==old[:start].replace('/assets/phantasm-home110/home.css','/assets/phantasm-home111/home.css').replace('/assets/phantasm-home110/home.mjs','/assets/phantasm-home111/home.mjs')
files['index.html']=page.encode()
for name in ['home.mjs','home.css','scene.bundle.mjs']:files['assets/phantasm-home111/'+name]=(source/name).read_bytes()
assert all(files[n]==b for n,b in before.items() if n!='index.html')
assert [n for n in before if files[n]!=before[n]]==['index.html']
assert len(files)==len(before)+3
with ZipFile(out/'phantasm111-static.zip','w') as z:
 for name,data in sorted(files.items()):
  info=ZipInfo(name,(1980,1,1,0,0,0));info.external_attr=0o100644<<16;z.writestr(info,data,compress_type=ZIP_STORED)
manifest={'files':len(files),'changed':['index.html'],'added':sorted(set(files)-set(before)),'preserved_below_hero':True,'standalone_unchanged':True,'chapters':3,'inventory':{n:sha256(b).hexdigest() for n,b in sorted(files.items())}}
(out/'phantasm111-inventory.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n')
shutil.copyfile(base,out/'phantasm111-homepage-recovery.zip')
for name in ['phantasm111-static.zip','phantasm111-inventory.json']:print(sha256((out/name).read_bytes()).hexdigest(),name)
