#!/usr/bin/env bash
# This lane creates its own local clusters and accepts no external project URL.
set -euo pipefail
test "${GITHUB_ACTIONS:-}" = true && test "${RUNNER_ENVIRONMENT:-}" = github-hosted || exit 2
cd "${GITHUB_WORKSPACE:?}"
umask 077
tmp=$(mktemp -d "${RUNNER_TEMP:?}/anchor-identity.XXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
docker pull --quiet supabase/gotrue:v2.200.0 >/dev/null
python3 -m venv "$tmp/mail"
"$tmp/mail/bin/pip" install --disable-pip-version-check --quiet aiosmtpd==1.4.6
"$tmp/mail/bin/python" -I runtime/anchor2/identity/rehearse.py "$tmp"
