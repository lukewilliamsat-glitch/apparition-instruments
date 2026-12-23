"""Build and seal The anatomy of tone on the verified MONOLITH Pages tree."""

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
PARENT_MANIFEST = '20310524542c25c985859bf68f6803a0145eb92a831e4436a02f480c9b77b4ba'
ORIGINALS = {
    'index.html': '4e923d2d1a5830e84bd78a3ab03f5d891f54a8363bda3814b17d5c88fc3a9afb',
    'monolith/home.css': 'cbed1c7f64392257c0cb8dd27302491acc3f3da8f53c25b52233f3b2630f9ae4',
    'monolith/home.mjs': '605a823f610656a82ff151c948a847d5121cb2d7b94a9e7e1d9c3273939ec4f6',
    'monolith/forge.css': None,
    'monolith/forge.mjs': None,
    'monolith/forge-scenes.json': None,
    'monolith/cutaway.webp': None,
    'monolith/cutaway-small.webp': None,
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
            'MONOLITH baseline mismatch. Check for changes outside the homepage release.')


def build():
    live = inventory(SITE)
    check_base(live)
    source = SRC / 'site'
    for name, value in inventory(source).items():
        if live.get(name) == value:
            continue
        require(name in ORIGINALS and name != 'index.html', f'Unexpected source change {name}')
        shutil.copyfile(source / name, SITE / name)
    subprocess.run(['node', str(SRC / 'forge-scenes.mjs')], check=True)
    subprocess.run([sys.executable, str(SRC / 'build.py')], check=True)


def candidate():
    files = inventory(SITE)
    original = files.copy()
    changed = []
    for name, prior in ORIGINALS.items():
        require(name in files and 0 < (SITE / name).stat().st_size <= 25 * 1024**2,
                f'Missing or invalid file {name}')
        require(files[name] != prior, f'Expected homepage change missing at {name}')
        changed.append(name)
        if prior is None:
            del original[name]
        else:
            original[name] = prior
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
