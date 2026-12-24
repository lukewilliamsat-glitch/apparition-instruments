#!/usr/bin/env bash
# ANCHOR II. The same commercial tests on the stock PostgreSQL 17.6 engine.
# No production connection settings, mounted checkout or external input dump.
set -euo pipefail
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_ENVIRONMENT:-}" = github-hosted
test "$(id -u)" != 0
cd "${GITHUB_WORKSPACE:?}"
test "$(git rev-parse HEAD)" = "${GITHUB_SHA:?}"
umask 077
mkdir -p proof
test ! -e proof/postgres17.json
image="anchor-ii-pg17:${GITHUB_RUN_ID:?}-${GITHUB_RUN_ATTEMPT:?}"
receipt="$(mktemp)"
cleanup() {
  rm -f "$receipt"
  docker image rm "$image" >/dev/null 2>&1 || true
}
trap cleanup EXIT

# Build with stdin as the entire context. The package mirror has no access
# to the checkout. Install only Python and its required Debian dependencies.
docker build --pull -t "$image" - <<'DOCKERFILE'
FROM postgres:17.6-bookworm
RUN set -eu; \
    rm -f /etc/apt/sources.list.d/pgdg.*; \
    apt-get -o Acquire::Retries=3 update; \
    apt-get -o Acquire::Retries=3 install -y --no-install-recommends python3; \
    rm -rf /var/lib/apt/lists/*; \
    /usr/lib/postgresql/17/bin/postgres --version
DOCKERFILE

# Only committed fixture SQL and the harness enter the container. Keep the
# source, both clusters, the damaged archive and all working files in memory.
inputs=(runtime/anchor2/database/drill.py)
for dir in anchor2/database omnipotence pooling singularity variation transcendence eternity \
           foundry ironclad3 ironclad5 vanguard vanguard-batch horizon horizon-labels \
           horizon-refunds sentinel-queue; do
  inputs+=(":(glob)runtime/$dir/*.sql")
done
git archive --format=tar HEAD -- "${inputs[@]}" |
  docker run --rm -i --network none --user postgres --read-only \
    --cap-drop ALL --security-opt no-new-privileges --shm-size=256m \
    --tmpfs /tmp:rw,nosuid,nodev,mode=1777,size=2g \
    --tmpfs /var/lib/postgresql/data:rw,nosuid,nodev,size=1m \
    --entrypoint /usr/bin/env "$image" -i \
    PATH=/usr/lib/postgresql/17/bin:/usr/bin:/bin LANG=C.UTF-8 TZ=UTC \
    /bin/bash -euc '
      umask 077
      test "$(id -un)" = postgres
      cd "$(mktemp -d)"
      tar --no-same-owner --no-same-permissions -xf -
      mkdir proof
      /usr/bin/python3 -B runtime/anchor2/database/drill.py >&2
      cat proof/database.json
    ' > "$receipt"

# Check the restored server itself, not just the tag or client tools.
jq -e '
  .status=="pass" and .server_version_num==170006
  and .fresh_cluster==true and .external_network==false and .cron_installed==false
  and .state_and_privileges_match==true and .replay_unchanged==true
  and .changed_archive_rejected==true and .equal_count_drift_detected==true
  and (.databases|keys)==["horizon_ci","ironclad_v","omnipotence"]
  and all(.databases[]; .rows>0 and .populated_tables>0 and .function>0)
' "$receipt" >/dev/null
mv "$receipt" proof/postgres17.json
