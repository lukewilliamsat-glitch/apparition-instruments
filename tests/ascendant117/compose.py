"""Seal only the 117 public presentation files over the accepted 116A ZIP."""
import json
import os
import shutil
import subprocess
import sys
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

base, out, runtime = (Path(p).resolve() for p in sys.argv[1:])
source=Path(__file__).resolve().parent
tests=source.parent
baseline='fa7df1f6f191e13a03debc55d8f9138a2c6b3be33641985967a96b1e78d28a68'
assert sha256(base.read_bytes()).hexdigest()==baseline, '116A seal mismatch'
out.mkdir(parents=True,exist_ok=True)

def replace(data, old, new):
    before=old.encode()
    assert data.count(before)==1, old
    return data.replace(before,new.encode())

def build(name, route, dirs, overrides):
    folder=out/name
    folder.mkdir(exist_ok=True)
    for path in dirs:
        for file in path.glob('*.mjs'):
            shutil.copyfile(file,folder/file.name)
    for override in overrides:
        shutil.copyfile(source/override,folder/override)
    for file in ['specimen.mjs','orange-drop.mjs']:
        item=folder/file
        item.write_text(item.read_text().replace('/phantasm/assets/sv-00','/assets/phantasm-home109/sv-00'))
    script='viewer' if name=='architect' else 'scene'
    bundle=folder/(script+'.bundle.mjs')
    subprocess.run([str(runtime/'node_modules/.bin/esbuild'),str(folder/(script+'.mjs')),
                    '--bundle','--minify','--format=esm','--outfile='+str(bundle)],
                   env={**os.environ,'NODE_PATH':str(runtime/'node_modules')},check=True)
    return bundle.read_bytes()

home_sources=[tests/'specimen102/src/phantasm']+[tests/f'phantasm{n}/src/phantasm' for n in (104,105,106,107,108,109,110,111,112)]
architect_sources=[tests/'specimen102/src/phantasm']+[tests/f'phantasm{n}/src/phantasm' for n in (104,108,112)]
architect_sources += [tests/'architect113/src/architect113',tests/'trinity115a/architect',
                       tests/'grandarchive115b/architect',tests/'evolution115c/architect',tests/'bleed115d/architect']
with ZipFile(base) as z:
    previous={p:z.read(p) for p in z.namelist()}
files=previous.copy()
files['architect113/viewer.bundle.mjs']=build('architect','architect113',architect_sources,['viewer.mjs','installed.mjs'])
files['architect113/entry.mjs']=(source/'entry.mjs').read_bytes()
files['architect113/viewer.css']+=b'\n'+(source/'additions.css').read_bytes()
files['assets/bleed115d/scene.bundle.mjs']=build('home','assets/bleed115d',home_sources+[tests/'refinement114c/home',tests/'bleed115d/home'],['scene.mjs','cts-relief.mjs'])
files['assets/bleed115d/home.mjs']=replace(files['assets/bleed115d/home.mjs'],'./scene.bundle.mjs','./scene.bundle.mjs?v=117')
files['index.html']=replace(files['index.html'],'/assets/bleed115d/home.mjs"', '/assets/bleed115d/home.mjs?v=117"')
files['index.html']=replace(files['index.html'],'homepage.css?rev=signal-forge-mobile-v1','homepage.css?rev=ascendant117')
files['homepage.css']+=b'\n.home-page .guitar-teaser h2{overflow-wrap:normal;word-break:normal;hyphens:none;text-wrap:balance}\n'
files['les-paul-kits/index.html']=replace(files['les-paul-kits/index.html'],'/architect113/entry.mjs?v=115d','/architect113/entry.mjs?v=117')
files['les-paul-kits/index.html']=replace(files['les-paul-kits/index.html'],'/architect113/viewer.css"', '/architect113/viewer.css?v=117"')
changed=sorted(p for p in files if previous[p]!=files[p])
assert changed==sorted(['index.html','homepage.css','les-paul-kits/index.html','architect113/entry.mjs','architect113/viewer.bundle.mjs','architect113/viewer.css','assets/bleed115d/home.mjs','assets/bleed115d/scene.bundle.mjs'])
with ZipFile(out/'ascendant117-static.zip','w') as z:
    for path,data in sorted(files.items()):
        info=ZipInfo(path)
        info.external_attr=0o644<<16
        z.writestr(info,data,compress_type=ZIP_DEFLATED,compresslevel=9)
(out/'ascendant117-inventory.json').write_text(json.dumps({'baseSha256':baseline,'fileCount':len(files),'changed':changed,
    'files':{p:sha256(b).hexdigest() for p,b in sorted(files.items())}},separators=(',',':'))+'\n')
(out/'ascendant117-sha256.txt').write_text(''.join(sha256((out/p).read_bytes()).hexdigest()+'  '+p+'\n'
    for p in ('ascendant117-static.zip','ascendant117-inventory.json')))
