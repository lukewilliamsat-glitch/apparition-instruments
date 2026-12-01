import json
import sys
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

base, source, output = map(Path, sys.argv[1:])
assert sha256(base.read_bytes()).hexdigest() == '766ca1c393f7c7bcd8e39d07960c7ba273ff552943a7d989c6dfc2307d83e0c4'
with ZipFile(base) as archive:
    before = {name: archive.read(name) for name in archive.namelist()}
files = before.copy()
for path in (source/'tests/eclipse115e/orders').glob('*.mjs'):
    files['admin/orders/'+path.name] = path.read_bytes()
key = 'admin/orders/app.mjs'
old = b'./financial-order.mjs?build=nocturne91-eclipse'
assert files[key].count(old) == 1
files[key] = files[key].replace(old, b'./financial-order.mjs?build=eclipse115e')
key = 'admin/orders/index.html'
old = b'./app.mjs?build=nocturne91-eclipse'
assert files[key].count(old) == 1
files[key] = files[key].replace(old, b'./app.mjs?build=eclipse115e')
changed = sorted(name for name in before if before[name] != files[name])
added = sorted(files.keys()-before.keys())
assert len(changed) == 6 and added == ['admin/orders/evidence.mjs']
output.mkdir(parents=True, exist_ok=True)
with ZipFile(output/'eclipse115e-static.zip','w',compression=ZIP_DEFLATED,compresslevel=9) as archive:
    for name, data in sorted(files.items()):
        info = ZipInfo(name, (1980,1,1,0,0,0))
        info.external_attr = 0o100644 << 16
        archive.writestr(info,data,compress_type=ZIP_DEFLATED,compresslevel=9)
manifest={'files':len(files),'changed':changed,'added':added,'inventory':{n:sha256(b).hexdigest() for n,b in sorted(files.items())}}
(output/'eclipse115e-inventory.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n')
for path in ['eclipse115e-static.zip','eclipse115e-inventory.json']:
    print(path,sha256((output/path).read_bytes()).hexdigest())
