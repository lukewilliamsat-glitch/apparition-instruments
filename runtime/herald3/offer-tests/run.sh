#!/usr/bin/env bash
# Local GitHub runner PostgreSQL only. No credentials, payment or email network.
set -euo pipefail
cd "$(dirname "$0")"
database="herald3_offer_ci_$$"
sudo -u postgres createdb --template=template0 "$database"
trap 'sudo -u postgres dropdb --if-exists --force "$database"' EXIT
sql=(sudo -u postgres psql -X -q -v ON_ERROR_STOP=1 -d "$database")
(cd ../../welcome4/sql && "${sql[@]}" -f test.sql)
"${sql[@]}" -f check.sql
python3 parallel.py "$database"
