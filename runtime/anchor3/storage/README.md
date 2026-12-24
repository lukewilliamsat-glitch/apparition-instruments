# Private object recovery

Use Python 3.11 or newer on a trusted host with a private parent directory. All destination directories must be new. Keep the manifest, backup including its hidden inventory marker, and any restored bytes inside the operator's protected workspace. Never upload plaintext to a workflow or commit the inventory.

## Isolated test

```sh
python3 -I runtime/anchor3/storage/test_objects.py --bundle "$TEST_ROOT/package"
python3 -I runtime/anchor3/storage/objects.py offline-verify \
  --manifest "$TEST_ROOT/package/manifest.json" \
  --source "$TEST_ROOT/package/objects" --out "$TEST_ROOT/recovered"
```

The fixture contains 61 synthetic entries and 60 distinct byte streams. The test blocks socket creation, hostname lookups and real transport initialization. It exercises the authenticated route builder through a fake transport, malformed inventory rejection, loss of duplicate payloads, changed object versions, disallowed public access, corruption detection, partial-output cleanup and offline readback. No hosted credentials or project objects are used.

## Private operator procedure

Supply an independently validated database inventory. The exact UTF-8 JSON structure is a version 1 object with an `objects` array. Each row contains `bucket`, `path`, `version` (non-empty object version string), `public` (false), `bytes` (non-negative integer) and `sha256` (64 lowercase hex digits). Require trusted reference hashes. Reconcile every row against the intended project scope. Unsupported keys, missing versions and unverified content stop the run.

Set `ANCHOR_SUPABASE_URL` to the approved HTTPS project origin. Provide one server-side Storage credential using `ANCHOR_STORAGE_KEY_FILE` in an owner-only regular file or inject `ANCHOR_STORAGE_KEY` from the protected runner. Never pass the credential on the command line. The capture command performs read-only HTTPS GET requests for bucket metadata, object information and private byte streams. It rejects redirects, public buckets, version or key drift, size errors and SHA-256 mismatches. Repeat the database inventory after capture, with the same scope and transaction rules.

```sh
python3 -I runtime/anchor3/storage/objects.py capture \
  --manifest "$WORK/before.json" --out "$WORK/objects"
python3 -I runtime/anchor3/storage/objects.py offline-verify \
  --manifest "$WORK/before.json" --after "$WORK/after.json" \
  --source "$WORK/objects" --out "$WORK/verified"
```

Keep both validated manifests and the entire objects directory, including `.anchor-inventory`, in the authenticated encrypted backup. The marker binds the object tree to the canonical manifest but cannot authenticate its origin independently. If the inventories disagree, obtain a consistent capture before relying on that backup. Use `--after` when confirming a fresh capture. A later offline drill can use the already verified inventory without access to the provider.

Offline verification writes every distinct object path separately, including items with identical bytes. Re-read checks run on the new files. It does not create hosted buckets, publish files, modify permissions or restore hosted object versions. Preserve original visibility, versions and key mappings for any subsequent operator-controlled recovery.
