"""Build a scoped overlay over the exact accepted 115C seal."""
import json, os, shutil, subprocess, sys
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZipInfo
from admin import edit_admin
from stamp import correct_stamp

base,root,out,runtime=(Path(arg).resolve() for arg in sys.argv[1:])
assert sha256(base.read_bytes()).hexdigest()=='c2dc2fef22be912fb317f17c0c84633677b2621697bd971c2ce27a01627966a9'
with ZipFile(base) as z:
    previous={name:z.read(name) for name in z.namelist()}
files=previous.copy()
source=root/'tests/bleed115d'
def overlay(destination,directories):
    destination.mkdir(parents=True,exist_ok=True)
    for directory in directories:
        for file in directory.glob('*'):
            if file.is_file(): shutil.copyfile(file,destination/file.name)
    for name in ('specimen.mjs','orange-drop.mjs'):
        p=destination/name
        p.write_text(p.read_text().replace('/phantasm/assets/sv-00','/assets/phantasm-home109/sv-00'))
def bundle(folder,name,target):
    result=folder/(name+'.bundle.mjs')
    subprocess.run([str(runtime/'node_modules/.bin/esbuild'),str(folder/(name+'.mjs')),'--bundle','--minify','--format=esm','--outfile='+str(result)],env={**os.environ,'NODE_PATH':str(runtime/'node_modules')},check=True)
    files[target]=result.read_bytes()
common=[root/'tests/specimen102/src/phantasm']+[root/f'tests/phantasm{n}/src/phantasm' for n in [104,108,112]]
arch=out/'architect'
overlay(arch,common+[root/'tests/architect113/src/architect113',root/'tests/trinity115a/architect',root/'tests/grandarchive115b/architect',root/'tests/evolution115c/architect',source/'architect'])
bundle(arch,'viewer','architect113/viewer.bundle.mjs')
for name in ('entry.mjs','contract.mjs','bleed-network.mjs'):
    files['architect113/'+name]=(arch/name).read_bytes().replace(b'./viewer.bundle.mjs\'',b'./viewer.bundle.mjs?v=115d\'')
files['les-paul-kits/index.html']=files['les-paul-kits/index.html'].replace(b'entry.mjs?v=115c',b'entry.mjs?v=115d')
home=out/'home'
overlay(home,[root/'tests/specimen102/src/phantasm']+[root/f'tests/phantasm{n}/src/phantasm' for n in [104,105,106,107,108,109,110,111,112]]+[root/'tests/refinement114c/home',source/'home'])
bundle(home,'scene','assets/bleed115d/scene.bundle.mjs')
files['assets/bleed115d/home.mjs']=(home/'home.mjs').read_bytes()
files['index.html']=files['index.html'].replace(b'/assets/refinement114c/home.mjs',b'/assets/bleed115d/home.mjs')
edit_admin(files)
# Export original, representative passive component geometry from the reusable renderer source.
assets=out/'specimens'
assets.mkdir(exist_ok=True)
modules=arch/'node_modules'
if not modules.exists():modules.symlink_to(runtime/'node_modules',target_is_directory=True)
subprocess.run(['node',str(arch/'export-bleeds.mjs'),str(assets)],check=True)
for model in assets.glob('sv-00*.glb'):
    files['assets/bleed115d/'+model.name]=model.read_bytes()
vault='specimen-vault/app.mjs'
files[vault]=files[vault].replace(b'potentiometers, capacitors, pickups',b'potentiometers, capacitors, resistors, treble-bleeds, pickups')
assert files['_redirects']==previous['_redirects']
stamp='assets/phantasm-home109/sv-001.glb'
files[stamp]=correct_stamp(previous[stamp])
assert all(files[n]==previous[n] for n in previous if (n.endswith('.glb') and n!=stamp) or n.startswith(('checkout/','basket/','admin/workshop/','electronics/')))
changed=sorted(n for n in previous if files[n]!=previous[n])
added=sorted(files.keys()-previous.keys())
with ZipFile(out/'bleed115d-static.zip','w') as z:
    for n,b in sorted(files.items()):
        entry=ZipInfo(n,(1980,1,1,0,0,0))
        entry.external_attr=0o100644<<16
        z.writestr(entry,b)
(out/'bleed115d-inventory.json').write_text(json.dumps({'files':len(files),'changed':changed,'added':added,'inventory':{n:sha256(b).hexdigest() for n,b in sorted(files.items())}},separators=(',',':'))+'\n')
shutil.copyfile(base,out/'bleed115d-recovery.zip')
for name in ('bleed115d-static.zip','bleed115d-inventory.json'):
    print(name,sha256((out/name).read_bytes()).hexdigest())
