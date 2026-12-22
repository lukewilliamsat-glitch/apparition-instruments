"""Build and seal a homepage-only overlay on the exact MASTERCRAFT Pages tree."""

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
PARENT_MANIFEST = 'a22f126f5ca62a4b47b7ffebd97e1c1243dd3cbb50a42d6c505923f87e0fd24c'
PARENT_INDEX = '2caedfe95707ce1b267f9007859818b1e31eb83e659be628da5a8cfb56daa877'
PIN = SRC / 'expected.sha256'
SAFE = re.compile(r'monolith/(?:[a-zA-Z0-9][a-zA-Z0-9_-]*/)*[a-zA-Z0-9][a-zA-Z0-9._-]*\.(?:mjs|js|css|svg|png|webp|jpe?g|avif|glb|gltf|bin|woff2|txt|json|mp4|webm)')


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
            'MASTERCRAFT baseline mismatch. Reject any change outside the homepage.')


def build():
    check_base(inventory(SITE))
    source = SRC / 'site'
    additions = inventory(source)
    for name in additions:
        require(SAFE.fullmatch(name), f'Invalid homepage asset {name}')
        dest = SITE / name
        require(not dest.exists(), f'Asset collision {dest}')
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source / name, dest)
    subprocess.run([sys.executable, str(SRC / 'build.py')], check=True)


def candidate():
    files = inventory(SITE)
    original = files.copy()
    require(original.get('index.html') not in (None, PARENT_INDEX), 'Missing new index.html')
    original['index.html'] = PARENT_INDEX
    changed = ['index.html']
    for name in sorted(files):
        if name.startswith('monolith/'):
            require(SAFE.fullmatch(name), f'Invalid public asset {name}')
            require(0 < (SITE / name).stat().st_size <= 25 * 1024**2, f'Asset size {name}')
            changed.append(name)
            del original[name]
    require(len(changed) > 1, 'No MONOLITH assets')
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
