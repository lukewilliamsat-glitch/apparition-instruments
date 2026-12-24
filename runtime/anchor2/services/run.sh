#!/usr/bin/env bash
# Requires the release checkout plus the pinned worker baseline under baseline/.
set -euo pipefail
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_ENVIRONMENT:-}" = github-hosted
test "$(id -u)" != 0
cd "${GITHUB_WORKSPACE:?}"
mkdir -p proof
test ! -e proof/services.json
test "$(node --version)" = v22.20.0
pgbin="$(pg_config --bindir)"
test -x "$pgbin/initdb"
nodebin="$(dirname "$(command -v node)")"
sudo -n /usr/bin/unshare --net --setgid "$(id -g)" --setuid "$(id -u)" -- \
  /usr/bin/env -i "PATH=$pgbin:$nodebin:/usr/bin:/bin" LANG=C.UTF-8 TZ=UTC \
  /usr/bin/python3 -B runtime/anchor2/services/services.py
