#!/usr/bin/env bash
# Use an unmodified pinned review folder, release 70 static.zip, and a new path.
set -euo pipefail
umask 077
export PYTHONDONTWRITEBYTECODE=1
pkg="$(cd "$(dirname "$0")" && pwd)"
review="$(cd "${1:?Pass runtime/nightfall71}" && pwd)"
archive="${2:?Pass release 70 static.zip}"
work="${3:?Pass a new scratch path}"
if [[ -e "$work" || -L "$work" ]]; then echo 'Choose an unused scratch path' >&2; exit 1; fi
python3 - "$review" "$archive" <<'PY'
from hashlib import sha256
from pathlib import Path
import sys
root, archive = map(Path,sys.argv[1:])
paths = list(root.rglob('*'))
if any(p.is_symlink() or not (p.is_file() or p.is_dir()) for p in paths):
    sys.exit('Unexpected review entry')
data = {p.relative_to(root).as_posix():sha256(p.read_bytes()).hexdigest() for p in paths if p.is_file()}
manifest = ''.join(data[k]+'  '+k+'\n' for k in sorted(data,key=str.encode)).encode()
if len(data)!=89 or sha256(manifest).hexdigest()!='826dbe35f60c57eea5fbf95467d3663fbe5b512265106d940e9f7860f0307363':
    sys.exit('Expected the 89 original files at review commit 7bc47b7')
if sha256(archive.read_bytes()).hexdigest()!='c1aa63cc8d507791aa665575a663bb56a0655d394c332651ecc27e2cc6b95f3f':
    sys.exit('Wrong release archive')
PY
mkdir "$work"
python3 "$review/reconstruct.py" "$archive" "$work/original"
bash "$work/original/qa/run-0745.sh" "$work/original"
python3 "$pkg/cache_patch.py" "$work/original/site" "$work/fixed/site"
cp -R "$work/original/qa" "$work/fixed/qa"
qa="$work/fixed/qa"
python3 "$pkg/test_cache.py" "$work/original" "$work/fixed/site"
node --no-warnings --experimental-vm-modules --test-reporter=spec "$qa/identity-0745.mjs" "$work/fixed/site" > "$work/identity.log"
for key in cancelled skipped fail todo; do grep -qx "ℹ $key 0" "$work/identity.log"; done
grep -qx 'ℹ pass 29' "$work/identity.log"
echo "Revised identity cases passed 29"
bash "$qa/run-0645.sh" "$work/fixed" | tee "$work/fixed.log"
grep -qx 'Node total 516' "$work/fixed.log"
python3 "$pkg/cache_patch.py" --undo "$work/fixed/site" "$work/reversed"
diff -qr "$work/original/site" "$work/reversed"
echo 'Revised build verified. Rollback matched the original review tree.'
