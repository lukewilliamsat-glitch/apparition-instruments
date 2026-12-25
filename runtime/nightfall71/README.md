# NIGHTFALL · engineering review · 25 December 2026

This directory contains a partial overlay for release 70. Review it separately from the repository root. No deployment, workflow, database or service configuration is included.

## Reproduce locally

Use the existing [release run](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/51689915943) and its foundry-velocity-static artifact 17811345158. Extract only the inner static.zip to a private scratch directory. The source is b48d74f658ce279b99cf478088b59645d51e43ff. The review parent bee342611dfef8c78b3ca24d1a92501ddc9270b1 adds a separate production check.

Run from runtime/nightfall71 with Bash, Node 24, Python 3.12 and Pillow. Set ARCHIVE to the absolute path of the inner ZIP. Keep both the archive and output outside the repository.

```bash
set -euo pipefail
work="$(mktemp -d)/review"
python3 reconstruct.py "${ARCHIVE:?Set ARCHIVE to static.zip}" "$work"
PYTHONDONTWRITEBYTECODE=1 bash "$work/qa/run-0745.sh" "$work"
```

The [change list](qa/release-0745.json) pins the archive, both complete manifests and each changed file's before and after SHA-256 plus contributing phases. The final handover retained the 07:45 site intact. The reconstruction checks all 879 original files, copies exactly 55 replacements and rejects unexpected paths or hashes. The manifest hashes lines of lowercase SHA-256, two spaces, relative path and LF, sorted by UTF-8 path bytes. Discard the temporary workspace to roll back locally.

## Review scope

- Storefront and products handle denied storage, delayed catalogue results, filter resets, missing prices and stale product controls. Asset hints and logo fallbacks reduce initial requests and bytes.
- Signal Forge distinguishes dragging from selection. Luthier Hub matches numeric values precisely, defers optional tools and restores focus after saved guide changes.
- Accounts ignore outdated identity responses. Basket and checkout recheck stale edits, sessions and quotes before acting. Pricing, delivery and discount rules remain unchanged.
- COMMAND handles stale reads, subscriber pagination, duplicate clicks and inventory filter scope. Keyboard focus and narrow-screen controls improve across public and admin pages.

See [QA and remaining checks](QA.md). This is a review candidate only.
