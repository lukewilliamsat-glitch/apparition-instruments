import sys,os,json,re,subprocess,shutil
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_STORED
from hashlib import sha256
from retire import retire
base,root,out,runtime=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
assert sha256(base.read_bytes()).hexdigest()=='426995b53905679c5d4cd96a39e05c95df82869423e1ce75eb227d1e56e01b8e'
with ZipFile(base) as z:before={n:z.read(n) for n in z.namelist()}
files,reclamation=retire(before);src=root/'tests/grandarchive115b'
# Reuse the sealed 115A renderer sources, overriding only the authorised registry/cache adapters.
work=out/'architect';work.mkdir(exist_ok=True)
for n in [102,104,108,112]:
 path=root/('tests/specimen102/src/phantasm' if n==102 else 'tests/phantasm'+str(n)+'/src/phantasm')
 for p in path.glob('*'):
  if p.is_file():shutil.copyfile(p,work/p.name)
for path in [root/'tests/architect113/src/architect113',root/'tests/trinity115a/architect',src/'architect']:
 for p in path.glob('*'):
  if p.is_file():shutil.copyfile(p,work/p.name)
for n in ['specimen.mjs','orange-drop.mjs']:
 p=work/n;p.write_text(p.read_text().replace('/phantasm/assets/sv-00','/assets/phantasm-home109/sv-00'))
def bundle(source,target):subprocess.run([str(runtime/'node_modules/.bin/esbuild'),str(source),'--bundle','--minify','--format=esm','--outfile='+str(target)],env={**os.environ,'NODE_PATH':str(runtime/'node_modules')},check=True)
bundle(work/'viewer.mjs',work/'viewer.bundle.mjs')
for n in ['entry.mjs','contract.mjs','viewer.bundle.mjs']:files['architect113/'+n]=(work/n).read_bytes()
for n in ['entry.mjs','contract.mjs']:
 key='architect113/'+n;files[key]=files[key].replace(b"'./contract.mjs'",b"'./contract.mjs?v=115b'").replace(b"'./viewer.bundle.mjs'",b"'./viewer.bundle.mjs?v=115b'")
files['les-paul-kits/index.html']=before['les-paul-kits/index.html'].replace(b'entry.mjs?v=115a',b'entry.mjs?v=115b')
for p in (src/'src').rglob('*'):
 if p.is_file():files[str(p.relative_to(src/'src'))]=p.read_bytes()
bundle(src/'src/specimen-vault/viewer.mjs',out/'viewer.bundle.mjs');files['specimen-vault/viewer.bundle.mjs']=(out/'viewer.bundle.mjs').read_bytes()
page='''<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>SPECIMEN VAULT | Apparition Instruments</title><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/brand.css"><link rel="stylesheet" href="/admin/admin.css"><link rel="stylesheet" href="/specimen-vault/vault.css?v=115b"><script type="module" src="/admin/admin-gate.mjs?build=115b" data-admin-entry="/specimen-vault/app.mjs?v=115b"></script></head><body class="admin-page"><main class="admin-main"><div id="vault-root"></div><noscript>Enable JavaScript and sign in with an authorised Admin account.</noscript></main></body></html>'''
files['specimen-vault/index.html']=page.encode();files['admin/specimen-vault/index.html']=page.encode()
# Main-site navigation is added only after existing server-backed Admin membership validation.
for n in list(files):
 if n.endswith('.html') and b'aria-label="Main navigation"' in files[n] and not n.startswith('admin/'):
  files[n]=files[n].replace(b'</head>',b'<script type="module" src="/specimen-vault/nav.mjs?v=115b"></script></head>')
app=files['admin/application.mjs'].decode();app=app.replace(" ['workshop','Workshop operations'"," ['vault','Specimen Vault','/admin/specimen-vault/','Instruments'],\n ['workshop','Workshop operations'")
app=app.replace("if(p.startsWith('/admin/workshop/'))", "if(p.startsWith('/specimen-vault/')||p.startsWith('/admin/specimen-vault/'))return 'vault';if(p.startsWith('/admin/workshop/'))")
files['admin/application.mjs']=app.encode();files['admin/admin-gate.mjs']=files['admin/admin-gate.mjs'].replace(b'build=refinement114c',b'build=grandarchive115b')
app=files['admin/admin.mjs'].decode();app="import '/specimen-vault/inventory.mjs?v=115b';\n"+app
app=app.replace("$('#component-dialog').showModal();}","$('#component-dialog').showModal();document.dispatchEvent(new CustomEvent('specimen:component-editor',{detail:{id:item.id||null,category:item.category}}));}")
old="await repository.save(data,editing);await loadComponents();render();$('#component-dialog').close();message('Component saved to shared inventory.');"
assert old in app
app=app.replace(old,"const wasNew=!editing,saved=await repository.save(data,editing);await loadComponents();render();if(wasNew){editing=saved.id;document.dispatchEvent(new CustomEvent('specimen:component-editor',{detail:{id:saved.id,category:saved.category}}));message('Component saved. You may now assign its digital asset.');}else{$('#component-dialog').close();message('Component saved to shared inventory.');}")
files['admin/admin.mjs']=app.encode()
app=files['admin/ironclad/app.mjs'].decode();needle="actions(button('Batches',()=>go('batches',{componentId:r.component_id}))";assert needle in app
app=app.replace(needle,"actions(button('Digital asset',()=>{location.href='/admin/?edit=component&component='+encodeURIComponent(r.component_id);} ),button('Batches',()=>go('batches',{componentId:r.component_id}))")
files['admin/ironclad/app.mjs']=app.encode()
# The three accepted chapters and their exact styles/renderer/assets are preserved.
for id in ['ph-void','ph-assembly','ph-revelation']:
 pat=rb'<section[^>]*id="'+id.encode()+rb'".*?</section>';m=re.search(pat,before['index.html'],re.S)
 if m:assert re.search(pat,files['index.html'],re.S).group()==m.group(),id
for n in before:
 if n.startswith(('assets/refinement114c/','assets/phantasm-home','assets/trinity115a/')):assert files[n]==before[n],n
# Source/master/private model bytes are never included in the static deployment.
assert not any(n.endswith(('.step','.stp')) for n in files)
assert not any('sv-017.glb' in n or 'sv-010.glb' in n or 'sv-011.glb' in n or 'sv-012.glb' in n or 'sv-013.glb' in n for n in files)
with ZipFile(out/'grandarchive115b-static.zip','w') as z:
 for n,b in sorted(files.items()):
  info=ZipInfo(n,(1980,1,1,0,0,0));info.external_attr=0o100644<<16;z.writestr(info,b,compress_type=ZIP_STORED)
manifest={'files':len(files),'changed':sorted(n for n in before if n in files and before[n]!=files[n]),'added':sorted(set(files)-set(before)),'removed':sorted(set(before)-set(files)),'reclamation':reclamation,'baseZipBytes':base.stat().st_size,'finalZipBytes':(out/'grandarchive115b-static.zip').stat().st_size,'inventory':{n:sha256(b).hexdigest() for n,b in sorted(files.items())}}
(out/'grandarchive115b-inventory.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n');shutil.copyfile(base,out/'grandarchive115b-recovery.zip')
for n in ['grandarchive115b-static.zip','grandarchive115b-inventory.json']:print(n,sha256((out/n).read_bytes()).hexdigest())
print('legacy files removed',len(manifest['removed']),'payload bytes',reclamation['removedPayloadBytes'],'net ZIP bytes reclaimed',manifest['baseZipBytes']-manifest['finalZipBytes'])
