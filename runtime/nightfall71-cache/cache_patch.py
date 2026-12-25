"""Apply or undo only the URL insertions on a complete, pinned NIGHTFALL tree."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import tempfile

PATCH = 'a5328c880f819f9f1a847f37d8c368c93f1db1ca9cfac0232d6d27145c31d0f7'
REVIEW = '7a8e811bc0f9b45f5a8697b2dda09e2b1e309d0174101a551e8732519ae5138f'
FINAL = '2eb2a72edb127066bb5784fbdedb2ae1febbb2e68af6af815418a4385b1e99c4'
TAG = b'nf=71c1'

def check(condition, message):
    if not condition:
        raise ValueError(message)

def digest(data):
    return sha256(data).hexdigest()

def index(folder):
    check(folder.is_dir() and not folder.is_symlink(), 'Expected ordinary site directory')
    paths = {}
    for f in folder.rglob('*'):
        check(not f.is_symlink() and (f.is_file() or f.is_dir()), 'Unexpected filesystem entry')
        if f.is_file():
            paths[f.relative_to(folder).as_posix()] = digest(f.read_bytes())
    check(len(paths) == 879, 'Expected exactly 879 release files')
    return paths

def manifest(files):
    return digest(''.join(files[k] + '  ' + k + '\n' for k in sorted(files, key=str.encode)).encode())

def recipe():
    raw = Path(__file__).with_name('edits.json').read_bytes()
    check(digest(raw) == PATCH, 'Recipe hash mismatch')
    data = json.loads(raw)
    check((data['input'], data['output']) == (REVIEW, FINAL), 'Wrong release')
    return data['changes']

def edit(key, data, entry, undo=False):
    doc = key.endswith('.html')
    check(doc or key.endswith('.mjs'), 'Unexpected file type')
    start, end = ('after', 'before') if undo else ('before', 'after')
    check(digest(data) == entry[start], 'Input differs at ' + key)
    # Positions refer to original UTF-8 bytes. Delete left to right so later
    # positions refer to the original again. Insert in the reverse order.
    ops = entry['insert']
    for pos, url in (ops if undo else reversed(ops)):
        mark = (b'?' if '?' not in url else b'&amp;' if doc else b'&') + TAG
        if undo:
            check(data[pos:pos+len(mark)] == mark, 'Missing version in ' + key)
            data = data[:pos] + data[pos+len(mark):]
        else:
            check(data[pos:pos+1] in (b'"', b"'", b','), 'Unrecognised URL boundary')
            data = data[:pos] + mark + data[pos:]
    check(digest(data) == entry[end], 'Output differs at ' + key)
    return data

def apply(source, destination, undo=False):
    check(not destination.is_symlink() and not destination.exists(), 'Output already exists')
    check(not destination.resolve().is_relative_to(source.resolve()), 'Output must be outside input')
    changes = recipe()
    before, after = (FINAL, REVIEW) if undo else (REVIEW, FINAL)
    files = index(source)
    check(manifest(files) == before, 'Unrecognised input manifest')
    check(changes.keys() <= files.keys(), 'Unknown paths in recipe')
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destination.parent) as scratch:
        out = Path(scratch) / 'site'
        for k in files:
            data = (source / k).read_bytes()
            if k in changes:
                data = edit(k, data, changes[k], undo)
            f = out / k
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_bytes(data)
        check(manifest(index(out)) == after, 'Output verification failed')
        destination.mkdir()
        out.replace(destination)
    print('Verified', after, 'across 879 files')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('input_site', type=Path)
    parser.add_argument('new_site', type=Path)
    parser.add_argument('--undo', action='store_true')
    args = parser.parse_args()
    apply(args.input_site, args.new_site, args.undo)
