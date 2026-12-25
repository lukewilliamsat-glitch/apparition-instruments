"""Materialise a disposable QA workspace from the original release 70 static.zip."""
import hashlib
import json
import shutil
import sys
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parent

def digest(data):
    return hashlib.sha256(data).hexdigest()

def require(ok, message):
    if not ok:
        raise SystemExit(message)

def snapshot(folder):
    paths = list(folder.rglob('*'))
    require(folder.is_dir() and not folder.is_symlink() and
            all(not p.is_symlink() for p in paths), 'Missing or linked input')
    return {p.relative_to(folder).as_posix(): digest(p.read_bytes())
            for p in paths if p.is_file()}

def manifest(files):
    return digest(''.join(f'{files[p]}  {p}\n' for p in sorted(files, key=str.encode)).encode())

if len(sys.argv) != 3:
    raise SystemExit('Usage: python3 reconstruct.py path/to/static.zip NEW_DIRECTORY')
archive, work = map(Path, sys.argv[1:])
index = (root / 'qa/release-0745.json').read_bytes()
require(digest(index) == '44572ed38b3f8a7d2a170557e3e677b8edc534a7a0111844e153e840dc05d946', 'Change list mismatch')
meta = json.loads(index)
require(digest(archive.read_bytes()) == meta['static_sha256'], 'Expected release 70 inner static.zip')
changes = meta['files']
require(len(changes) == 55 and snapshot(root / 'site') ==
        {k: v['candidate'] for k, v in changes.items()}, 'Overlay mismatch')
require(not work.exists() and not work.is_symlink() and
        not work.resolve().is_relative_to(root), 'Use a new directory outside this package')
work.mkdir()
with zipfile.ZipFile(archive) as z:
    z.extractall(work / 'base')
base = snapshot(work / 'base')
require(len(base) == 879 and manifest(base) == meta['base'], 'Release tree mismatch')
require(all(base.get(k) == v['base'] != v['candidate'] for k, v in changes.items()),
        'Unexpected source paths or hashes')
shutil.copytree(work / 'base', work / 'site')
shutil.copytree(root / 'site', work / 'site', dirs_exist_ok=True)
site = snapshot(work / 'site')
require(site.keys() == base.keys() and manifest(site) == meta['candidate'], 'Candidate mismatch')
shutil.copytree(root / 'qa', work / 'qa')
print('Verified release', meta['source'], 'and candidate', meta['candidate'])
