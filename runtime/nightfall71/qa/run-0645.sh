#!/usr/bin/env bash
# Use bash, Node 24, Python 3 with Pillow. The only HTTP check binds to loopback.
# The argument is an extracted working directory containing site/, qa/ and base/.
set -euo pipefail
w=${1:?Supply the restored work directory}
qa="$w/qa"
total=0
for suite in integration-0645 navigation-0545 focus-0545 responsive-0545 subscribers-0445 catalogue-0445 stock-filters-0445 account-0345 basket-0345 checkout-0345 forge-0245 hub-0245 journeys-0245 shop-0145 dispatch-0045 operations-0045
do
 if ! out=$(node --no-warnings --experimental-vm-modules --test-reporter=spec "$qa/$suite.mjs" "$w/site" 2>&1); then
  printf '%s\n' "$out" >&2
  exit 1
 fi
 for key in cancelled skipped fail todo; do grep -qx "ℹ $key 0" <<<"$out"; done
 n=$(awk '/^ℹ pass [0-9]+$/{print $3}' <<<"$out")
 [[ $n =~ ^[1-9][0-9]*$ ]]
 grep -qx "ℹ tests $n" <<<"$out"
 printf '%s %s passed\n' "$suite" "$n"
 total=$((total+n))
done
echo "Node total $total"
python3 "$qa/audit-tests-0045.py"
python3 "$qa/routes-0045.py" "$w/site" --strict
python3 "$qa/assets-0045.py" "$w/site" --http --visual
