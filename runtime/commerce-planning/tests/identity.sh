#!/usr/bin/env bash
# Execute only on the ephemeral, unprivileged review job. No project credentials.
set -euo pipefail
test "${GITHUB_ACTIONS:-}" = true && test "${RUNNER_ENVIRONMENT:-}" = github-hosted || exit 2
cd "${GITHUB_WORKSPACE:?}"
umask 077
export MAILBOX="$(mktemp -d "$RUNNER_TEMP/inbox.XXXXXX")"
tests=runtime/commerce-planning/tests
image='supabase/gotrue:v2.200.0'
docker pull "$image" --quiet
python3 -m venv "$RUNNER_TEMP/aismtp"
"$RUNNER_TEMP/aismtp/bin/pip" install -q --disable-pip-version-check aiosmtpd==1.4.6
"$RUNNER_TEMP/aismtp/bin/python" "$tests/mailbox.py" &
sink=$!
trap 'docker rm -f ai-auth >/dev/null 2>&1 || true; kill "$sink" || true; rm -f "$MAILBOX"/{new,other,*.tmp}' EXIT
pw="$(openssl rand -hex 24)"
sudo -u postgres psql -X -q -v ON_ERROR_STOP=1 -d postgres <<SQL
CREATE USER fixture_auth WITH PASSWORD '$pw';
CREATE DATABASE isolated_auth OWNER fixture_auth;
SQL
sudo -u postgres psql -X -q -v ON_ERROR_STOP=1 -d isolated_auth <<'SQL'
CREATE SCHEMA auth AUTHORIZATION fixture_auth;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
ALTER ROLE fixture_auth SET search_path TO auth, public;
SQL
export GOTRUE_DB_DATABASE_URL="postgres://fixture_auth:$pw@127.0.0.1:5432/isolated_auth?sslmode=disable"
export GOTRUE_JWT_SECRET="$(openssl rand -hex 48)"
docker run -d --name ai-auth --network host --cap-drop ALL --security-opt no-new-privileges \
  -e GOTRUE_API_HOST=127.0.0.1 -e GOTRUE_API_PORT=9999 \
  -e API_EXTERNAL_URL=http://127.0.0.1:9999 -e GOTRUE_DB_DRIVER=postgres -e GOTRUE_DB_DATABASE_URL \
  -e GOTRUE_DB_NAMESPACE=auth -e GOTRUE_JWT_SECRET -e GOTRUE_JWT_AUD=authenticated \
  -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_JWT_EXP=3600 \
  -e GOTRUE_SITE_URL=https://apparitioninstruments.co.uk/account/ -e GOTRUE_URI_ALLOW_LIST=https://apparitioninstruments.co.uk/account/ \
  -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_DISABLE_SIGNUP=false -e GOTRUE_MAILER_AUTOCONFIRM=false \
  -e GOTRUE_SMTP_ADMIN_EMAIL=fixture@example.test -e GOTRUE_SMTP_HOST=127.0.0.1 -e GOTRUE_SMTP_PORT=2525 \
  -e GOTRUE_SMTP_SENDER_NAME=Test -e GOTRUE_MAILER_URLPATHS_CONFIRMATION=/verify -e GOTRUE_RATE_LIMIT_EMAIL_SENT=10 \
  "$image" >/dev/null
unset GOTRUE_DB_DATABASE_URL GOTRUE_JWT_SECRET pw
for _ in {1..35}; do
  if curl -fs --max-time 2 http://127.0.0.1:9999/health >/dev/null; then break; fi
  sleep 1
done
if ! curl -fs --max-time 3 http://127.0.0.1:9999/health; then
  docker logs ai-auth 2>&1 | sed -E 's|postgres(ql)?://[^" ]+|[private]|g' | tail -10
  exit 1
fi
node --experimental-strip-types "$tests/identity.cjs"
