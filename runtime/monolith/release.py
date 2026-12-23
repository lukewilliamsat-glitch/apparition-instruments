"""Build and seal the harness animation on the verified MONOLITH Pages tree."""

from hashlib import sha256
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
import os
import re
import shutil
import subprocess
import sys

SRC = Path(__file__).resolve().parent
SITE = Path('static')
PARENT_MANIFEST = '627ef1fb1a9c86d50c967881b5e3b1720061d26d04b0ce43fc23e552f2820e7c'
ORIGINALS = {
    'index.html': '9917fa5441450bc6fd8be39319d9752e08ffbe44574a7434261f718f2809732a',
    'monolith/home.css': 'b4ff7b002425cbefe3a9ffdfe6120f3a0bec96e901b6aec366e7262a311e3ab3',
    'monolith/home.mjs': '649aeea7a3ddb326940923e1f936b42b8455def7b2e7aef29f6b81f1adad2a03',
    'monolith/stage.mjs': '33ef4a36532ebdc9e6c09122d887cb2fa8866c5712bf7bcb20ba3304032cd8ba',
}
PIN = SRC / 'expected.sha256'


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def digest(file):
    return sha256(file.read_bytes()).hexdigest()


def inventory(folder):
    require(folder.is_dir() and not folder.is_symlink(), f'Invalid tree {folder}')
    files = {}
    for path in folder.rglob('*'):
        require(not path.is_symlink(), f'Symlink in {path}')
        if path.is_dir():
            continue
        require(path.is_file(), f'Unexpected entry {path}')
        name = path.relative_to(folder).as_posix()
        require(not any(c in name for c in '\n\r\\'), f'Invalid filename {name!r}')
        files[name] = digest(path)
    return files


def listing(files):
    # Byte-identical to LC_ALL=C find | sort -z | xargs -0 sha256sum.
    return ''.join(f'{files[name]}  ./{name}\n' for name in sorted(files, key=os.fsencode)).encode()


def check_base(files):
    require(sha256(listing(files)).hexdigest() == PARENT_MANIFEST,
            'MONOLITH baseline mismatch. Check for changes outside the harness release.')


def build():
    live = inventory(SITE)
    check_base(live)
    source = SRC / 'site'
    for name, value in inventory(source).items():
        if live.get(name) == value:
            continue
        require(name in ORIGINALS and name != 'index.html', f'Unexpected source change {name}')
        shutil.copyfile(source / name, SITE / name)
    subprocess.run([sys.executable, str(SRC / 'build.py')], check=True)


def candidate():
    files = inventory(SITE)
    original = files.copy()
    changed = []
    for name, prior in ORIGINALS.items():
        require(name in files and 0 < (SITE / name).stat().st_size <= 25 * 1024**2,
                f'Missing or invalid file {name}')
        if files[name] != prior:
            changed.append(name)
            original[name] = prior
    require('index.html' in changed, 'Missing new index.html')
    require(len(changed) > 1, 'No MONOLITH asset change')
    # Reconstruct the original manifest and verify every other path. This
    # includes all route rules, headers, workers, shop, admin and payment files.
    check_base(original)
    manifest = listing(files)
    identity = sha256(manifest).hexdigest()
    print(f'{identity}  FILES.sha256 | {len(files)} paths, {len(changed)} homepage changes')
    return files, changed, manifest, identity


def seal(files, changed, manifest, identity):
    require(PIN.read_text().strip() == identity, 'Built tree differs from the reviewed candidate')
    commit = os.environ['GITHUB_SHA']
    require(re.fullmatch('[0-9a-f]{40}', commit), 'Invalid source revision')
    out = Path('seal')
    out.mkdir()
    (out / 'SOURCE').write_text(commit + '\n')
    (out / 'FILES.sha256').write_bytes(manifest)
    (out / 'CHANGED').write_text(''.join(f'{name}\n' for name in changed))
    # Give every entry the same timestamp, mode and order on each runner.
    with ZipFile(out / 'static.zip', 'w') as bundle:
        for name in sorted(files):
            part = ZipInfo(name)
            part.create_system = 3
            part.external_attr = 0o100644 << 16
            data = (SITE / name).read_bytes()
            require(sha256(data).hexdigest() == files[name], f'Path changed while packing {name}')
            bundle.writestr(part, data, compress_type=ZIP_DEFLATED, compresslevel=6)
    (out / 'SHA256SUMS').write_text(''.join(
        f'{digest(out / name)}  {name}\n' for name in ('static.zip', 'FILES.sha256', 'SOURCE', 'CHANGED')
    ))


if __name__ == '__main__':
    require(len(sys.argv) == 2 and sys.argv[1] in ('build', 'pin', 'seal'), 'Use build, pin or seal')
    mode = sys.argv[1]
    if mode == 'build':
        build()
    result = candidate()
    if mode == 'pin':
        require(not os.environ.get('GITHUB_ACTIONS'), 'Pin the reviewed candidate outside CI')
        PIN.write_text(result[-1] + '\n')
    if mode == 'seal':
        seal(*result)
