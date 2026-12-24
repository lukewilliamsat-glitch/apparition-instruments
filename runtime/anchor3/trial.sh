#!/usr/bin/env bash
# Public CI accepts only synthetic inputs. No credentials or remote databases.
set -euo pipefail
test "${GITHUB_ACTIONS:-}" = true
test "${RUNNER_ENVIRONMENT:-}" = github-hosted
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
umask 077
mkdir proof
image="anchor3-test:${GITHUB_RUN_ID:?}-$GITHUB_RUN_ATTEMPT"
share=$(mktemp -d /dev/shm/anchor3.XXXXXXXX)
trap 'rm -rf -- "$share"; docker image rm "$image" >/dev/null 2>&1 || true' EXIT
docker build --pull --build-arg OWNER_UID="$(id -u)" -t "$image" - <<'DOCKERFILE'
FROM postgres:17.6-bookworm
ARG OWNER_UID
RUN usermod -o -u "$OWNER_UID" postgres
RUN rm -f /etc/apt/sources.list.d/pgdg.* && apt-get -o Acquire::Retries=3 update && apt-get -o Acquire::Retries=3 install -y --no-install-recommends age python3 && rm -rf /var/lib/apt/lists/*
DOCKERFILE
# The mounted directory contains only ephemeral synthetic ciphertext, test
# identity and aggregate reports. Pass no worktree, host environment or tokens.
run_offline() {
 git archive --format=tar HEAD -- runtime/anchor3 |
 docker run --rm -i --read-only --network none --user "$(id -u):$(id -g)" \
  --security-opt no-new-privileges --cap-drop ALL --shm-size=256m \
  --tmpfs /tmp:rw,nosuid,nodev,mode=1777,size=2g \
  --tmpfs /var/lib/postgresql/data:rw,nosuid,nodev,size=1m \
  -v "$share:/handoff:rw" --entrypoint /usr/bin/env "$image" -i \
  PATH=/usr/lib/postgresql/17/bin:/usr/bin:/bin LANG=C.UTF-8 TZ=UTC \
  /bin/bash -euc '
   umask 077
   cd "$(mktemp -d)"
   tar --no-same-owner --no-same-permissions -xf -
   bash runtime/anchor3/stage.sh "$1" "$2"
  ' -- "$1" "$2"
}
run_offline capture none
pin=$(sha256sum "$share/test.age" | cut -d' ' -f1)
test "$(jq -r .sha256 "$share/sealed.json")" = "$pin"
# Only encrypted data, evidence and an ephemeral test key cross to the next process.
test "$(find "$share" -mindepth 1 -maxdepth 1 | wc -l)" -eq 6
run_offline restore "$pin"
jq -e -s '
  all(.[]; .status=="passed") and
  .[0].exported_snapshot and .[0].concurrent_commit_excluded and
  .[0].application_tables==172 and .[0].storage_objects==61 and
  .[1].separate_restore and .[1].state_and_privileges_match and
  .[1].objects==.[0].objects and .[1].rows==.[0].rows and
  .[2].objects==61 and .[2].negative_controls>=30 and
  .[3].independent_round_trips>=3 and .[4].sha256==.[5].sha256 and
  .[4].manifest_sha256==.[5].manifest_sha256 and .[6].objects==61
' "$share"/{database,restore,storage,age,sealed,opened,objects}.json
jq -s '{status:"passed",synthetic:true,containers:2,network:false,capture:.[0],restore:.[1],storage:.[2],encryption:.[3],sealed:.[4],opened:.[5],objects:.[6]}' \
 "$share"/{database,restore,storage,age,sealed,opened,objects}.json > proof/independent.json
cat proof/independent.json
