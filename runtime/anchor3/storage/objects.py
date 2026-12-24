"""Bounded, private object backup and cold verification. No storage writes."""
import argparse
import contextlib
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import shutil
import ssl
import stat
import sys
import time
import unicodedata
from urllib.parse import quote

PROJECT = "acdxpxvksvdwfajntzfx.supabase.co"
BLOCK = 128 * 1024
META = 16 * 1024 * 1024
SEAL = ".anchor-inventory"
LIMIT = 1024 * 1024 * 1024


class Rejected(Exception):
    """Only constant, non-sensitive failure descriptions may reach the caller."""


def check(condition, reason):
    if not condition:
        raise Rejected(reason)


def pairs(items):
    out = {}
    for key, value in items:
        check(key not in out, "duplicate JSON field")
        out[key] = value
    return out


def decode(data):
    try:
        return json.loads(data.decode("utf-8"), object_pairs_hook=pairs)
    except (ValueError, RecursionError):
        raise Rejected("invalid JSON") from None


def canonical(inventory):
    return json.dumps(inventory, sort_keys=True, separators=(",", ":")).encode("utf-8")


def validated(value):
    check(type(value) is dict and set(value) == {"version", "objects"}
          and type(value["version"]) is int and value["version"] == 1,
          "unexpected inventory schema")
    rows = value["objects"]
    check(type(rows) is list and 0 < len(rows) <= 10000, "inventory count outside bounds")
    keys, prefixes, total = set(), set(), 0
    for row in rows:
        check(type(row) is dict and set(row) == {"bucket", "path", "bytes", "sha256", "version", "public"},
              "unexpected inventory record")
        bucket, path = row["bucket"], row["path"]
        check(row["public"] is False, "inventory contains non-private bucket")
        check(type(bucket) is str and re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}", bucket)
              and not bucket.endswith("."), "invalid bucket")
        check(type(path) is str and 0 < len(path.encode()) <= 1024
              and unicodedata.normalize("NFC", path) == path, "invalid object key")
        parts = path.split("/")
        check(len(parts) <= 48 and all(
            p and p == p.strip() and not p.endswith(".") and len(p.encode()) <= 255
            and p.isprintable() and not any(ch in p for ch in "%\\?#:*<>|\"") for p in parts),
              "unsafe object key")
        key = tuple(x.casefold() for x in [bucket, *parts])
        check(key not in keys and key not in prefixes and
              all(key[:i] not in keys for i in range(1, len(key))), "object key collision")
        keys.add(key)
        prefixes.update(key[:i] for i in range(1, len(key)))
        check(type(row["bytes"]) is int and 0 <= row["bytes"] <= LIMIT, "invalid object size")
        check(type(row["sha256"]) is str and re.fullmatch(r"[a-f0-9]{64}", row["sha256"]),
              "missing trusted digest")
        check(type(row["version"]) is str and re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", row["version"]),
              "missing immutable version")
        total += row["bytes"]
    check(total <= 32 * LIMIT, "aggregate size outside bounds")
    normalized = {"version": 1, "objects": sorted(rows, key=lambda r: (r["bucket"], r["path"]))}
    check(len(canonical(normalized)) <= META, "oversized inventory")
    return normalized


def direct(path):
    path = Path(path)
    check(".." not in path.parts and not any(p.is_symlink() for p in (path, *path.parents)),
          "indirect filesystem path")
    return path


@contextlib.contextmanager
def reader(path, private=False):
    fd = os.open(direct(path), os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        details = os.fstat(stream.fileno())
        check(stat.S_ISREG(details.st_mode) and details.st_nlink == 1, "unexpected file type")
        if private:
            check(not details.st_mode & 0o077 and details.st_uid == os.geteuid(),
                  "unsafe credential permissions")
        yield stream


def read_small(path, limit, private=False):
    with reader(path, private) as src:
        data = src.read(limit + 1)
    check(len(data) <= limit, "size outside bounds")
    return data


def load(path):
    return validated(decode(read_small(path, META)))


@contextlib.contextmanager
def fresh(path):
    root = direct(path)
    check(not root.exists() and root.parent.is_dir(), "destination must be new")
    root.mkdir(mode=0o700)
    try:
        yield root
    except BaseException:
        shutil.rmtree(root, ignore_errors=True)
        raise


def write_stream(src, dest, row):
    dest.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    received, digest = 0, hashlib.sha256()
    with dest.open("xb") as output:
        while True:
            chunk = src.read(min(BLOCK, row["bytes"] + 1 - received))
            if not chunk:
                break
            received += len(chunk)
            check(received <= row["bytes"], "excess object data")
            digest.update(chunk)
            output.write(chunk)
        output.flush()
        os.fsync(output.fileno())
    check(received == row["bytes"] and digest.hexdigest() == row["sha256"],
          "object size or SHA-256 mismatch")


def credential():
    check(os.environ.get("ANCHOR_SUPABASE_URL", "").removesuffix("/") == "https://" + PROJECT,
          "unexpected project origin")
    filename = os.environ.get("ANCHOR_STORAGE_KEY_FILE")
    secret = os.environ.get("ANCHOR_STORAGE_KEY")
    check(bool(filename) != bool(secret), "one protected credential source required")
    if filename:
        secret = read_small(filename, 16384, private=True).decode("ascii").rstrip("\r\n")
    check(20 <= len(secret) <= 16384 and re.fullmatch(r"[a-zA-Z0-9_.-]+", secret),
          "invalid credential format")
    headers = {"apikey": secret, "Cache-Control": "no-cache", "Accept-Encoding": "identity"}
    if secret.startswith("ey") and secret.count(".") == 2:
        headers["Authorization"] = "Bearer " + secret
    else:
        check(secret.startswith("sb_secret_"), "server credential required")
    return headers


def transport():
    headers = credential()
    context = ssl.create_default_context()

    @contextlib.contextmanager
    def get(route):
        # Fixed TLS endpoint, no redirect following, proxies or credentials in URLs.
        connection = http.client.HTTPSConnection(PROJECT, timeout=45, context=context)
        try:
            connection.request("GET", "/storage/v1/" + route, headers=headers)
            with connection.getresponse() as response:
                yield response
        finally:
            connection.close()
    return get


def response_ok(response):
    check(response.status == 200 and (response.getheader("Content-Encoding") or "identity").lower()
          == "identity" and not response.getheader("Content-Range"), "storage GET was incomplete or refused")


def metadata(get, route):
    with get(route) as response:
        response_ok(response)
        data = response.read(65537)
        check(len(data) <= 65536, "metadata too large")
        info = decode(data)
        check(type(info) is dict, "invalid storage metadata")
        return info


def bucket_status(get, bucket):
    info = metadata(get, "bucket/" + quote(bucket, safe=""))
    check(info.get("id") == bucket and info.get("public") is False, "private bucket check failed")


def version_check(get, name, row):
    data = metadata(get, "object/info/" + name)
    check(data.get("name") == row["path"] and data.get("version") == row["version"]
          and data.get("bucket_id", row["bucket"]) == row["bucket"], "object identity or version changed")
    sizes = [item["size"] for item in (data, data.get("metadata")) if isinstance(item, dict) and "size" in item]
    check(sizes and all(type(size) is int and size == row["bytes"] for size in sizes),
          "object metadata length mismatch")
    return data.get("id")


def seal(inventory):
    return hashlib.sha256(canonical(inventory)).hexdigest().encode("ascii") + b"\n"


def summary(inventory, operation, started):
    rows = inventory["objects"]
    return {"status": "passed", "operation": operation, "objects": len(rows),
            "distinct_payloads": len({r["sha256"] for r in rows}),
            "bytes": sum(r["bytes"] for r in rows),
            "milliseconds": round((time.monotonic() - started) * 1000, 2)}


def capture(inventory, destination, get):
    started = time.monotonic()
    inventory = validated(inventory)
    buckets = sorted({r["bucket"] for r in inventory["objects"]})
    with fresh(destination) as out:
        for bucket in buckets:
            bucket_status(get, bucket)
        for row in inventory["objects"]:
            name = quote(row["bucket"] + "/" + row["path"], safe="/")
            previous = version_check(get, name, row)
            with get("object/authenticated/" + name) as response:
                response_ok(response)
                length = response.getheader("Content-Length")
                check(length is None or length == str(row["bytes"]), "response length mismatch")
                write_stream(response, out / row["bucket"] / row["path"], row)
            check(version_check(get, name, row) == previous, "object replaced during download")
        for bucket in buckets:
            bucket_status(get, bucket)
        (out / SEAL).write_bytes(seal(inventory))
    return summary(inventory, "capture", started)


def inventory_tree(root, inventory):
    files, dirs = {Path(SEAL)}, set()
    for row in inventory["objects"]:
        p = Path(row["bucket"]) / row["path"]
        files.add(p)
        dirs.update(parent for parent in p.parents if parent != Path("."))
    def scan(folder):
        for node in folder.iterdir():
            mode = node.lstat().st_mode
            key = node.relative_to(root)
            if stat.S_ISDIR(mode):
                check(key in dirs, "untracked directory")
                dirs.remove(key)
                scan(node)
            else:
                check(stat.S_ISREG(mode) and key in files, "untracked or unsafe object")
                files.remove(key)
    scan(root)
    check(not files and not dirs, "missing inventory files")


def restore(inventory, source, destination, after=None):
    started = time.monotonic()
    inventory = validated(inventory)
    if after is not None:
        check(validated(after) == inventory, "post-capture inventory changed")
    root = direct(source)
    target = direct(destination)
    check(root.is_dir() and root.resolve() not in target.resolve().parents, "invalid restore locations")
    inventory_tree(root, inventory)
    check(read_small(root / SEAL, 65) == seal(inventory), "inventory seal mismatch")
    with fresh(target) as out:
        for row in inventory["objects"]:
            rel = Path(row["bucket"]) / row["path"]
            with reader(root / rel) as src:
                write_stream(src, out / rel, row)
            with reader(out / rel) as copy:
                check(hashlib.file_digest(copy, "sha256").hexdigest() == row["sha256"],
                      "restored file readback mismatch")
    result = summary(inventory, "offline-verify", started)
    result["post_manifest_checked"] = after is not None
    return result


class Parser(argparse.ArgumentParser):
    def error(self, message):
        raise Rejected("invalid arguments")


def main():
    os.umask(0o077)
    parser = Parser(prog="objects.py", allow_abbrev=False)
    parser.add_argument("action", choices=("capture", "offline-verify"))
    parser.add_argument("--manifest", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--source", type=Path)
    parser.add_argument("--after", type=Path)
    args = parser.parse_args()
    inventory = load(args.manifest)
    if args.action == "capture":
        check(not args.source and not args.after, "wrong capture arguments")
        result = capture(inventory, args.out, transport())
    else:
        check(args.source is not None, "missing backup directory")
        result = restore(inventory, args.source, args.out, load(args.after) if args.after else None)
    print(json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    try:
        main()
    except Rejected as ex:
        print("Private object check failed:", ex, file=sys.stderr)
        sys.exit(1)
    except Exception:
        print("Private object check failed: local I/O or transport error", file=sys.stderr)
        sys.exit(1)
