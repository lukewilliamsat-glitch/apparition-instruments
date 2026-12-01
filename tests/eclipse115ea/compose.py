from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo
import json, sys, subprocess
from tempfile import TemporaryDirectory

baseline, output = map(Path, sys.argv[1:])
assert sha256(baseline.read_bytes()).hexdigest() == '733939c2239c5f1a9f0867cd183d021bcd6e90c64d6b50ea56e59db33c514da7'
with ZipFile(baseline) as archive:
    original = {name: archive.read(name) for name in archive.namelist()}
files = original.copy()
with TemporaryDirectory() as temp:
    work = Path(temp)
    for name,data in original.items():
        if name=='backend/providers.mjs' or name.startswith(('admin/orders/','admin/quartermaster/','admin/ironclad/')):
            path=work/name
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(data)
    patch=Path(__file__).with_name('interface.patch').resolve()
    subprocess.run(['patch','--batch','--fuzz=0','-p1','-i',str(patch)],cwd=work,check=True)
    for path in work.rglob('*'):
        if path.is_file():
            files[str(path.relative_to(work))]=path.read_bytes()

def replace(path, old, new):
    assert files[path].count(old.encode()) == 1, (path, old)
    files[path] = files[path].replace(old.encode(), new.encode())

for section, entry, version in [('orders','app','eclipse115e'),('ironclad','entry','ascent78b-v1'),('quartermaster','entry','nocturne89-nexus')]:
    path = f'admin/{section}/index.html'
    import re
    pattern = r'((?:\./)?'+entry+r'\.mjs\?build=)[A-Za-z0-9-]+'
    text, count = re.subn(pattern,r'\g<1>eclipse115ea',files[path].decode())
    assert count==1, path
    files[path] = text.encode()

changed = sorted(k for k in original if original[k]!=files[k])
added = sorted(files.keys()-original.keys())
assert changed and all(p=='backend/providers.mjs' or p.startswith(('admin/orders/','admin/quartermaster/','admin/ironclad/')) for p in changed+added)
output.mkdir(parents=True,exist_ok=True)
with ZipFile(output/'eclipse115ea-static.zip','w',compression=ZIP_DEFLATED,compresslevel=9) as archive:
    for name,data in sorted(files.items()):
        info=ZipInfo(name,(1980,1,1,0,0,0))
        info.external_attr=0o100644<<16
        archive.writestr(info,data,compress_type=ZIP_DEFLATED,compresslevel=9)
(output/'eclipse115ea-inventory.json').write_text(json.dumps({'changed':changed,'added':added,'files':len(files)},separators=(',',':'))+'\n')
for path in sorted(output.glob('eclipse115ea-*')):
    print(path.name,sha256(path.read_bytes()).hexdigest())
