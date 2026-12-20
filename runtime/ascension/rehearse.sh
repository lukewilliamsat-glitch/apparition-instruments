#!/usr/bin/env bash
# CI only. No hosted credentials or customer data. The relay fixture was populated by the preceding regression suite.
set -euo pipefail
[[ "$GITHUB_ACTIONS" == true && "$RUNNER_OS" == Linux ]]
unset PGHOST PGSERVICE PGDATABASE PGUSER PGPASSWORD
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
sudo -u postgres pg_dump -Fc -d relay > "$dir/fixture.dump"
(cd "$dir" && sha256sum fixture.dump > archive.sha && sha256sum -c archive.sha)
sudo -u postgres createdb -T template0 restored_ascension
sudo -u postgres pg_restore --exit-on-error --single-transaction -d restored_ascension < "$dir/fixture.dump"
for db in relay restored_ascension; do
  sudo -u postgres pg_dump -s -d "$db" | sed -E '/^\\(un)?restrict /d' > "$dir/$db.schema"
  sudo -u postgres psql -XqAt -v ON_ERROR_STOP=1 -d "$db" > "$dir/$db.rows" <<'SQL'
select format('select %L,count(*),md5(coalesce(string_agg(to_jsonb(t)::text,chr(10) order by to_jsonb(t)::text),'''')) from %I.%I t',schemaname||'.'||tablename,schemaname,tablename)
from pg_tables where schemaname not in ('pg_catalog','information_schema') order by schemaname,tablename
\gexec
SQL
done
test -s "$dir/relay.schema"
grep -Eq '^marketplace116a.jobs\|[1-9]' "$dir/relay.rows"
cmp "$dir/relay.schema" "$dir/restored_ascension.schema"
cmp "$dir/relay.rows" "$dir/restored_ascension.rows"
echo "PASS isolated PostgreSQL restore, schema, grants and $(wc -l < "$dir/relay.rows") synthetic table comparisons"
