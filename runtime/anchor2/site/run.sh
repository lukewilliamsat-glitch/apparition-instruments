#!/usr/bin/env bash
set -euo pipefail
umask 077
export PYTHONDONTWRITEBYTECODE=1
here=runtime/anchor2/site
test -f release50.zip
test ! -e static
mkdir -p proof
test ! -e proof/site.json
scratch=$(mktemp -d)
trap 'rm -f "$scratch"/{restore,negative,browser}.json; rmdir "$scratch"' EXIT
python3 "$here/restore.py" release50.zip static > "$scratch/restore.json"
cat "$scratch/restore.json"
python3 "$here/controls.py" "$scratch/negative.json"
node "$here/browser.cjs" "$scratch/browser.json"
python3 "$here/restore.py" release50.zip static --verify-only
python3 - "$scratch" <<'PY'
from pathlib import Path
import json,sys
report = {"status": "passed"}
for name in ("restore", "negative", "browser"):
    report.update(json.loads((Path(sys.argv[1]) / (name + ".json")).read_text()))
Path("proof/site.json").write_text(json.dumps(report, sort_keys=True, indent=2) + "\n")
PY
