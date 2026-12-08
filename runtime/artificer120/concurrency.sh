#!/usr/bin/env bash
set -euo pipefail
base="$(cd "$(dirname "$0")" && pwd)"
psql -X -q -v ON_ERROR_STOP=1 -f "$base/fixture.sql" -f "$base/fixture-functions.sql" -f "$base/artificer.sql"
psql -X -q -v ON_ERROR_STOP=1 <<'SQL'
select set_config('fixture.actor','22222222-2222-4222-8222-222222222222',false);
select public.artificer120_admin('start','{"component":"cap","batch":"aaaaaaaa-aaaa-4aaa-8aaa-000000000001","nominal":"47","symbol":"nF","expected":"2","tolerance":"5","criteria":"5","request":"00000000-0000-4000-8000-000000000001"}');
select public.artificer120_admin('measure','{"session":"00000000-0000-4000-8000-000000000001","value":"47","symbol":"nF","request":"00000000-0000-4000-8000-000000000002"}');
select public.artificer120_admin('measure','{"session":"00000000-0000-4000-8000-000000000001","value":"47200","symbol":"pF","request":"00000000-0000-4000-8000-000000000003"}');
SQL
attempt() {
 psql -X -q -v ON_ERROR_STOP=1 -v request="$1" <<'SQL'
select set_config('fixture.actor','22222222-2222-4222-8222-222222222222',false);
select public.artificer120_admin('set',jsonb_build_object(
 'component','cap','bp',200,'units','["00000000-0000-4000-8000-000000000002","00000000-0000-4000-8000-000000000003"]'::jsonb,'request',:'request'));
SQL
}
work="$(mktemp -d)"
attempt 00000000-0000-4000-8000-000000000004 >"$work/first" 2>&1 &
first=$!
attempt 00000000-0000-4000-8000-000000000005 >"$work/second" 2>&1 &
second=$!
a=0
b=0
wait "$first" || a=$?
wait "$second" || b=$?
test "$((a+b))" -eq 3
grep -q 'incompatible, unavailable or outside' "$work/first" "$work/second"
test "$(psql -X -Atqc "select count(*) from ironclad69.sets where state='allocated'")" = 1
test "$(psql -X -Atqc "select count(*) from ironclad69.set_members where active")" = 2
test "$(psql -X -Atqc "select quantity from public.inventory where component_id='cap'")" = 12
echo 'Concurrent PostgreSQL fixture: one prepared set committed, competing request rejected, physical stock unchanged.'
