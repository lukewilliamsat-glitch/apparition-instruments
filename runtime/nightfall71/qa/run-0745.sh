#!/usr/bin/env bash
# bash WORK/qa/run-0745.sh WORK [checkpoint.zip]
set -euo pipefail
w=${1:?Supply a reconstructed workspace}
python3 "$w/qa/seal-0745.py" "$@"
python3 "$w/qa/cache-0745.py" "$w"
if ! out=$(node --no-warnings --experimental-vm-modules --test-reporter=spec "$w/qa/identity-0745.mjs" "$w/site" 2>&1); then
 printf '%s\n' "$out" >&2
 exit 1
fi
for key in cancelled skipped fail todo; do grep -qx "ℹ $key 0" <<<"$out"; done
grep -qx 'ℹ tests 29' <<<"$out"
grep -qx 'ℹ pass 29' <<<"$out"
echo 'identity-0745 29 passed'
bash "$w/qa/run-0645.sh" "$w" | awk '{print} /^Node total / {n=$3} END{if(n!=516) exit 1}'
echo 'Combined Node total 545 plus 4 Python tests'
