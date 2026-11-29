import json,sys,shutil
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_STORED
from hashlib import sha256
base,source,out=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert sha256(base.read_bytes()).hexdigest()=='1dfc53761cca4136ffaebee8993286676d950be1aa5dccfaeb47f527511aafca'
with ZipFile(base) as z:before={n:z.read(n) for n in z.namelist()}
files=before.copy();old=before['index.html'].decode()
start=old.index('<section id="ph-home"');end=old.index('</noscript>',start)+len('</noscript>')
hero=(source/'hero.html').read_text().rstrip()
assert hero.count('class="chapter')==3
assert 'id="ph-signal"' not in hero and 'Chapter IV' not in hero
assert 'Every tone <br>begins with <br><em>a signal.</em>' in hero
page=old[:start]+hero+old[end:]
page=page.replace('/assets/phantasm-home109/home.css','/assets/phantasm-home110/home.css').replace('/assets/phantasm-home109/home.mjs','/assets/phantasm-home110/home.mjs')
assert page[page.index('</noscript>',start)+len('</noscript>'):]==old[end:]
assert page[:start]==old[:start].replace('/assets/phantasm-home109/home.css','/assets/phantasm-home110/home.css').replace('/assets/phantasm-home109/home.mjs','/assets/phantasm-home110/home.mjs')
files['index.html']=page.encode()
for name in ['home.mjs','home.css','scene.bundle.mjs']:files['assets/phantasm-home110/'+name]=(source/name).read_bytes()
assert all(files[n]==b for n,b in before.items() if n!='index.html')
assert [n for n in before if files[n]!=before[n]]==['index.html']
assert len(files)==len(before)+3
with ZipFile(out/'phantasm110-static.zip','w') as z:
 for name,data in sorted(files.items()):
  info=ZipInfo(name,(1980,1,1,0,0,0));info.external_attr=0o100644<<16;z.writestr(info,data,compress_type=ZIP_STORED)
manifest={'files':len(files),'changed':['index.html'],'added':sorted(set(files)-set(before)),'preserved_below_hero':True,'standalone_unchanged':True,'chapters':3,'inventory':{n:sha256(b).hexdigest() for n,b in sorted(files.items())}}
(out/'phantasm110-inventory.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n')
shutil.copyfile(base,out/'phantasm110-homepage-recovery.zip')
for name in ['phantasm110-static.zip','phantasm110-inventory.json']:print(sha256((out/name).read_bytes()).hexdigest(),name)
