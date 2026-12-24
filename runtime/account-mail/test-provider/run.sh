#!/usr/bin/env bash
# Execute in a disposable GitHub-hosted job without project or SMTP credentials.
set +x
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true && ${RUNNER_ENVIRONMENT:-} == github-hosted ]] || exit 2
umask 077
cd "${GITHUB_WORKSPACE:?}"
image=supabase/gotrue:v2.200.0
docker pull --quiet "$image" >/dev/null
sudo systemctl start postgresql
fixture="mailtest_$(openssl rand -hex 8)"
psql_local() { sudo -u postgres psql -X -q -v ON_ERROR_STOP=1 "$@"; }
cleanup() {
  docker rm -f "$fixture" >/dev/null 2>&1 || true
  psql_local -d postgres -c "DROP DATABASE IF EXISTS $fixture WITH (FORCE)" >/dev/null || true
  psql_local -d postgres -c "DROP ROLE IF EXISTS $fixture" >/dev/null || true
}
trap cleanup EXIT
pw="$(openssl rand -hex 24)"
psql_local -d postgres <<SQL
CREATE ROLE $fixture LOGIN PASSWORD '$pw';
CREATE DATABASE $fixture OWNER $fixture;
SQL
psql_local -d "$fixture" <<SQL
CREATE SCHEMA auth AUTHORIZATION $fixture;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
ALTER ROLE $fixture SET search_path TO auth, public;
SQL
export GOTRUE_DB_DATABASE_URL="postgres://$fixture:$pw@127.0.0.1:5432/$fixture?sslmode=disable"
export GOTRUE_JWT_SECRET="$(openssl rand -hex 48)"
python3 -B runtime/account-mail/test-provider/probe.py "$fixture" "$image"
