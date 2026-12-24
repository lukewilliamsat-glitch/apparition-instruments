#!/usr/bin/env bash
set -euo pipefail
umask 077
a=runtime/anchor3
if [[ "$1" == capture ]]; then
 mkdir payload
 python3 -B "$a/seal/selftest.py" > /handoff/age.json
 python3 -IB "$a/storage/test_objects.py" --bundle payload/storage > /handoff/storage.json
 python3 -B "$a/database/drill.py" --bundle payload/database
 cp proof/database.json /handoff/database.json
 age-keygen -o /handoff/verify.key 2>/dev/null
 age-keygen -o owner.key 2>/dev/null
 { age-keygen -y owner.key; age-keygen -y /handoff/verify.key; } > recipients
 python3 -B "$a/seal/seal.py" seal --source payload --recipient recipients --output /handoff/test.age > /handoff/sealed.json
elif [[ "$1" == restore && "$2" =~ ^[a-f0-9]{64}$ ]]; then
 test ! -e payload
 python3 -B "$a/seal/seal.py" restore --input /handoff/test.age --identity /handoff/verify.key --sha256 "$2" --output payload > /handoff/opened.json
 python3 -B "$a/database/drill.py" --restore payload/database
 cp proof/restore.json /handoff/restore.json
 python3 -IB "$a/storage/objects.py" offline-verify --manifest payload/database/objects.json --after payload/storage/manifest.json --source payload/storage/objects --out new-vault > /handoff/objects.json
else
 exit 1
fi
