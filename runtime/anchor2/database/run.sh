#!/usr/bin/env bash
# This runner has no mode that accepts a project, URL, supplied dump or DSN.
set -euo pipefail
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_ENVIRONMENT:-}" = github-hosted
test "$(id -u)" != 0
cd "${GITHUB_WORKSPACE:?}"
mkdir -p proof
test ! -e proof/database.json
pgbin="$(pg_config --bindir)"
test -x "$pgbin/initdb"
# Enter an empty network namespace, then discard privileges and inherited
# service/runner variables before starting either of our PostgreSQL instances.
sudo -n /usr/bin/unshare --net --setgid "$(id -g)" --setuid "$(id -u)" -- \
  /usr/bin/env -i "PATH=$pgbin:/usr/bin:/bin" LANG=C.UTF-8 TZ=UTC \
  /usr/bin/python3 -B runtime/anchor2/database/drill.py
