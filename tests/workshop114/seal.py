import json,sys,re,shutil
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_STORED
from hashlib import sha256
base,source,out=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert sha256(base.read_bytes()).hexdigest()=='4163855ced549e5f22077355c812c6ebc8bcfd056a552f6e89cdd74793a1bf37'
with ZipFile(base) as archive:before={name:archive.read(name) for name in archive.namelist()}
files=before.copy()
for path in source.rglob('*'):
 if path.is_file():files['services/'+str(path.relative_to(source))]=path.read_bytes()
nav=re.compile(r'<nav\b(?=[^>]*(?:aria-label="Main navigation"|id="mobile-nav"))[^>]*>.*?</nav>',re.S)
link='<a href="/services/">Services</a>';navigation=[]
for name,value in list(files.items()):
 if not name.endswith('.html'):continue
 text=value.decode()
 def insert(match):
  block=match.group()
  assert 'href="/services/"' not in block
  anchor=re.compile(r'<a href="/wiring-kits/"[^>]*>Wiring Kits</a>')
  assert len(anchor.findall(block))==1,(name,'unrecognised storefront navigation')
  item=link if name!='services/index.html' else '<a href="/services/" aria-current="page">Services</a>'
  return anchor.sub(lambda found:found.group()+item,block)
 updated,count=nav.subn(insert,text)
 if count:
  files[name]=updated.encode();navigation.append(name)
  if name in before:assert updated.replace(link,'')==text
assert all(name in navigation for name in ['index.html','contact/index.html','les-paul-kits/index.html','services/index.html','basket/index.html','checkout/index.html'])
assert files['index.html'].decode().replace(link,'').encode()==before['index.html']
if 'sitemap.xml' in files:
 old=files['sitemap.xml'];addition=b'<url><loc>https://apparitioninstruments.co.uk/services/</loc></url>'
 assert b'https://apparitioninstruments.co.uk/services/' not in old
 files['sitemap.xml']=old.replace(b'</urlset>',addition+b'</urlset>')
 assert files['sitemap.xml'].replace(addition,b'')==old
for name,value in before.items():
 if name not in navigation and name!='sitemap.xml':assert files[name]==value,name
assert all(files[name]==value for name,value in before.items() if name.endswith('.mjs') or name.startswith('architect113/') or name.startswith('phantasm/') or name.startswith('assets/'))
assert all(name.startswith('services/') for name in set(files)-set(before))
with ZipFile(out/'workshop114-static.zip','w') as archive:
 for name,value in sorted(files.items()):
  info=ZipInfo(name,(1980,1,1,0,0,0));info.external_attr=0o100644<<16;archive.writestr(info,value,compress_type=ZIP_STORED)
manifest={'files':len(files),'changed':sorted(name for name in before if files[name]!=before[name]),'added':sorted(set(files)-set(before)),'navigation_pages':len(navigation),'existing_javascript_unchanged':True,'assets_unchanged':True,'inventory':{name:sha256(value).hexdigest() for name,value in sorted(files.items())}}
(out/'workshop114-inventory.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n')
shutil.copyfile(base,out/'workshop114-recovery.zip')
for name in ['workshop114-static.zip','workshop114-inventory.json']:print(sha256((out/name).read_bytes()).hexdigest(),name)
print('Storefront navigation pages',len(navigation))
