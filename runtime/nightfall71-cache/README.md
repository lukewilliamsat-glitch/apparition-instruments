# NIGHTFALL · cache review

This directory contains a reversible URL patch for the [original NIGHTFALL overlay](../nightfall71/). The two directories together reproduce the revised release 70 candidate. The original overlay and its seals stay intact. No deployment, workflow or service changes are included.

## Why the URLs change

A browser returning from release 70 could reuse an old navigation script after receiving fresh HTML. The mobile menu then stayed open when focus left it. An old shopping module could also leave a quantity warning visible after the customer corrected their input. The basket limit still held.

The patch adds `nf=71c1` to affected script and stylesheet references. It also updates the URLs of modules that import changed files, including the shopping dispatcher. Each product preload points to the same URL as its dynamic import. All 279 insertions across 122 HTML files and 40 modules are query parameters or their separators. Existing asset paths, route selections, query parameters and per-page initial URL counts are preserved.

## Reproduce offline

Use the inner `static.zip` from [release 70](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/51689915943), artifact 17811345158, source `b48d74f658ce279b99cf478088b59645d51e43ff`. Run from this directory in a clean LF checkout with Bash, Python 3.12 or later with Pillow, Node 24 and standard Linux utilities. Set `ARCHIVE` to the absolute archive path.

```bash
set -euo pipefail
sha256sum -c SHA256SUMS
work="$(mktemp -d)/review"
bash verify.sh "$(cd ../nightfall71 && pwd)" "${ARCHIVE:?Supply release 70 static.zip}" "$work"
```

The verifier checks all 89 review files, rebuilds the sealed site, runs the original suites and applies the version changes into a new directory. It then checks the revised tree, exercises the regression suites and reverses the patch into another directory. The restored tree must match the review byte for byte. Inspect `$work/fixed/site` for the revised candidate. Only the temporary output is disposable.

The optional paired browser check requires a disposable Linux display with GTK 3, PyGObject and WebKitGTK 4.1. Use an isolated environment with loopback access and external networking blocked. It first reproduces both original failures at 320 and 390 CSS pixels, then checks their corrected behaviour on the same release transition.

```bash
LIBGL_ALWAYS_SOFTWARE=1 WEBKIT_DISABLE_DMABUF_RENDERER=1 /usr/bin/python3 browser_check.py "$work/original" "$work/fixed/site"
```

## Review evidence

| Local check | Outcome |
| --- | --- |
| Revised regression tests | 545 Node and 4 Python cases passed, plus 6 cache and reversal tests |
| Reference audit | 127 pages, 20 storefront routes, 490 syntax checks and 5,686 references. No unresolved local references or unused module hints |
| WebKitGTK 2.54.3 | 96 fresh scenarios and 72 return visits passed. The return tests split evenly between a five-minute cache and ETag revalidation |
| HTTP cache comparison | Byte checks in an embedded Chromium 83 engine found 23 stale URLs on the original review and none across 70 revised targets returning from release 70 |

Only the paired browser reproductions are bundled here. The wider WebKit tests used synthetic records and virtual displays. The Chromium comparison fetched bytes without running application code. Neither test establishes live CDN behaviour or physical-device compatibility. Before any release, check fresh HTML delivery and query handling at the edge, current browsers, physical phones and assistive technology. A missing kit definition or a stalled product image can still lead to a recovery screen.

## Integrity

`edits.json` records each affected path, its before and after hashes, resolved URLs and insertion offsets in original UTF-8 bytes. The tool accepts only the pinned inputs and refuses an existing destination. Each site manifest covers 879 files using the original overlay's SHA-256 convention.

| Input or result | SHA-256 |
| --- | --- |
| Release 70 archive | `c1aa63cc8d507791aa665575a663bb56a0655d394c332651ecc27e2cc6b95f3f` |
| Original review manifest | `7a8e811bc0f9b45f5a8697b2dda09e2b1e309d0174101a551e8732519ae5138f` |
| Revised manifest | `2eb2a72edb127066bb5784fbdedb2ae1febbb2e68af6af815418a4385b1e99c4` |
