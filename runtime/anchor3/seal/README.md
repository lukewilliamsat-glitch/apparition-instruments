# Offline ANCHOR III seal

Use a trusted Linux host with Python 3.11+, procfs, renameat2 with RENAME_NOREPLACE and Debian's age 1.1+ at `/usr/bin/age`. Run the synthetic check with `python3 runtime/anchor3/seal/selftest.py`. It uses `/usr/bin/age-keygen` to create disposable identities inside a private temporary directory. Keep live keys and backups out of CI and the repository.

## Seal a frozen capture

Use a private, encrypted filesystem with sufficient space. Freeze and independently inventory the capture first. The command includes **every** regular file beneath the source, even hidden files. Exclude keys, credentials, unrelated files, mounts and live services from that tree. Verify recipients independently before capture.

```sh
umask 077
mkdir -m 700 /private/export
python3 runtime/anchor3/seal/seal.py seal \
  --source /private/capture --recipient /private/recipients.txt \
  --output /private/export/snapshot.age
```

The recipient file contains one or two distinct native age public keys, one per line without comments. Its owner must be the caller or root and only the owner may write it. **Either recipient can decrypt alone.** Include a second recipient only when an authorised verifier needs independent access. The verifier identity remains capable of decryption until all copies have been destroyed.

Retain the returned `sha256` in an independently authenticated record along with `manifest_sha256`, `files` and `bytes`. Anyone who knows a recipient's public key can create a replacement envelope. A digest supplied alongside an untrusted envelope cannot establish provenance.

## Verify and restore

On the offline recovery host, set `PIN` to the independently recorded lowercase ciphertext SHA-256. Supply the owner's native age identity file with mode 0600. Standard age-keygen comment lines are accepted. Never put the secret itself on the command line.

```sh
umask 077
mkdir -m 700 /private/recovery
python3 runtime/anchor3/seal/seal.py restore \
  --input /private/export/snapshot.age --sha256 "$PIN" \
  --identity /private/owner.txt --output /private/recovery/restored
```

Both output paths must be new and their immediate parent must already exist, owned by the caller with mode 0700. Use stable, trusted paths without links or concurrent writers. Allow space for an extra ciphertext copy and the extracted payload. Check exit status and compare both digests and counts before further offline application checks. These commands handle opaque bytes. They do not validate database completeness, import content, deploy or access a provider.

## Format and limits

age encrypts the full stream including names and digests. The inner stream starts with `ANCHOR3\n`, an eight-byte big-endian manifest length, compact UTF-8 JSON and the exact file contents in manifest order. Rows are sorted by relative name. A directory row is `[path]` and a file row is `[path,size,sha256]`. At least one file is required. The limits are 500,000 entries, 64 MiB of manifest data and 64 path components. Names must be NFC, unique under case folding and pass the path checks in `safe_name`. Links and special files are refused. Ownership, timestamps, permissions and sparse layout are omitted.

Restore checks the ciphertext pin before decryption, authenticates with age, validates each file and rereads the private staged tree before publishing the new directory atomically. Files are private. Normal failures discard staging. After interruption or power loss, inspect and remove any abandoned private staging directories before reusing the host. Treat the restored directory and all staging media as sensitive.
