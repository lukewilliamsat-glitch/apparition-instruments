import hashlib
import json
import pathlib
import subprocess
import sys
import tempfile
import zipfile

HERE = pathlib.Path(__file__).resolve().parent
BASE_DIGEST = '6b39969b066c854c77a6a153238cb43fdce34e2e3531452b7c2d3ade18965bea'

def digest(value):
    return hashlib.sha256(value).hexdigest()

base, out = map(pathlib.Path, sys.argv[1:3])
if digest(base.read_bytes()) != BASE_DIGEST:
    sys.exit('The 115E-A recovery artifact digest does not match')
with zipfile.ZipFile(base) as archive:
    previous = {item.filename: archive.read(item) for item in archive.infolist() if not item.is_dir()}
with tempfile.TemporaryDirectory() as tmp:
    directory = pathlib.Path(tmp)
    for name, data in previous.items():
        destination = directory / name
        if not destination.resolve().is_relative_to(directory):
            sys.exit('Unsafe archive path')
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(data)
    subprocess.run(['patch', '--batch', '--fuzz=0', '-p1', '-i', str(HERE / 'interface.patch')], cwd=directory, check=True)
    for path in (HERE / 'site').rglob('*'):
        if path.is_file():
            destination = directory / path.relative_to(HERE / 'site')
            if destination.exists():
                sys.exit('An overlay file unexpectedly replaces the baseline')
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(path.read_bytes())
    current = {p.relative_to(directory).as_posix(): p.read_bytes() for p in directory.rglob('*') if p.is_file()}
    if set(previous) - set(current):
        sys.exit('This release must not remove production files')
    changed = sorted(name for name, value in current.items() if previous.get(name) != value)
    if not changed or any(not name.startswith('admin/') for name in changed):
        sys.exit('Only approved administration files may change')
    out.mkdir(parents=True, exist_ok=True)
    (out / 'marketplace116-inventory.json').write_text(json.dumps({
        'baseSha256': BASE_DIGEST, 'fileCount': len(current), 'changed': changed,
        'files': {key: digest(value) for key, value in sorted(current.items())},
    }, sort_keys=True, separators=(',', ':')) + '\n')
    with zipfile.ZipFile(out / 'marketplace116-static.zip', 'w') as target:
        for name, value in sorted(current.items()):
            info = zipfile.ZipInfo(name)
            info.external_attr = 0o644 << 16
            target.writestr(info, value, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    (out / 'marketplace116-sha256.txt').write_text(''.join(
        f'{digest((out / name).read_bytes())}  {name}\n'
        for name in ('marketplace116-static.zip', 'marketplace116-inventory.json')
    ))
