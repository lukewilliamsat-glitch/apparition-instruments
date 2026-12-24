"""Synthetic recovery rehearsal. No network or credentials required."""
import hashlib
from pathlib import Path
import sys
import uuid


def fixture():
    """Stable inventory for both database and storage tests. One duplicate payload."""
    manifest = {"version": 1, "objects": []}
    bodies = {}
    for index in range(61):
        bucket = "fixture-vault"
        path = f"part-{index + 1:03d}/object {index + 1:03d}.bin"
        n = index if index != 60 else 59
        body = (f"anchor-fixture-{n:03d}|".encode() * (n + 1 if n else 16000)) + bytes([0, 255])
        bodies[bucket, path] = body
        manifest["objects"].append({"bucket": bucket, "path": path, "public": False, "bytes": len(body),
                                    "sha256": hashlib.sha256(body).hexdigest(),
                                    "version": str(uuid.UUID(int=index + 1))})
    return manifest, bodies


if __name__ == "__main__":
    import argparse
    import copy
    import io
    import json
    import os
    import socket
    import tempfile
    from urllib.parse import unquote
    from unittest.mock import patch

    sys.dont_write_bytecode = True
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import objects as store

    class Mock(io.BytesIO):
        def __init__(self, payload, status=200):
            super().__init__(payload if isinstance(payload, bytes) else json.dumps(payload).encode())
            self.status = status

        def getheader(self, name):
            if name == "Content-Length":
                return str(self.getbuffer().nbytes)
            return None

        def read(self, n=-1):
            assert 0 < n <= store.BLOCK
            return super().read(n)

    def adapter(inventory, bodies, fault=None):
        lookups = {}
        rows = {r["bucket"] + "/" + r["path"]: r for r in inventory["objects"]}
        def get(route):
            if route.startswith("bucket/"):
                return Mock({"id": route.split("/")[1], "public": fault == "public"})
            if route.startswith("object/info/"):
                key = unquote(route[len("object/info/"):])
                rec = rows[key]
                lookups[key] = lookups.get(key, 0) + 1
                wrong = fault == "replaced" and lookups[key] > 1
                return Mock({"id": "updated" if fault == "new_id" and lookups[key] > 1 else "test",
                             "version": "changed" if wrong else rec["version"],
                             "name": "wrong" if fault == "path" else rec["path"],
                             "bucket_id": "wrong" if fault == "bucket" else rec["bucket"],
                             "metadata": {"size": rec["bytes"] + int(fault == "size")}})
            assert route.startswith("object/authenticated/")
            assert "%20" in route
            key = unquote(route[len("object/authenticated/"):])
            rec = rows[key]
            body = bodies[rec["bucket"], rec["path"]]
            if fault == "redirect":
                return Mock(b"", 302)
            if fault == "deleted":
                return Mock(b"", 404)
            if fault == "corrupt":
                return Mock(b"!" + body[1:])
            if fault == "short":
                return Mock(body[:-1])
            if fault == "long":
                return Mock(body + b"!")
            return Mock(body)
        return get

    def write_bundle(root, inventory, bodies):
        with store.fresh(root):
            (root / "manifest.json").write_bytes(store.canonical(inventory) + b"\n")
            stats = store.capture(inventory, root / "objects", adapter(inventory, bodies))
            assert (stats["objects"], stats["distinct_payloads"]) == (61, 60)
            return stats

    def test(base, inv, bodies):
        failures = []
        def rejects(name, action):
            try:
                action()
            except (store.Rejected, OSError):
                failures.append(name)
            else:
                raise RuntimeError("Negative control failed")

        bundle = base / "captured"
        stats = write_bundle(bundle, inv, bodies)
        source, restored = bundle / "objects", base / "restored"
        backward = store.load(bundle / "manifest.json")
        backward["objects"].reverse()
        proof = store.restore(inv, source, restored, backward)
        assert proof["bytes"] == sum(len(body) for body in bodies.values())
        for (bucket, path), expected in bodies.items():
            assert (restored / bucket / path).read_bytes() == expected
        rejects("existing_restore", lambda: store.restore(inv, source, restored))
        rejects("existing_capture", lambda: store.capture(inv, source, adapter(inv, bodies)))
        rejects("nested_target", lambda: store.restore(inv, source, source / "nested"))
        rejects("duplicate_field", lambda: store.decode(b'{"version":1,"version":2}'))
        rejects("empty_manifest", lambda: store.validated({"version": 1, "objects": []}))

        for key, value in [("path", "../x"), ("path", "x/../y"), ("path", "x//y"),
                           ("path", "x/%2e%2e/escape"), ("path", "/absolute"), ("path", "x\\y"),
                           ("bucket", "../elsewhere"), ("version", ""), ("sha256", "a"),
                           ("bytes", True), ("public", True), ("public", 0)]:
            altered = copy.deepcopy(inv)
            altered["objects"][0][key] = value
            rejects("invalid_" + key, lambda: store.validated(altered))
        for kind in ("duplicate", "prefix", "casefold"):
            altered = copy.deepcopy(inv)
            path = inv["objects"][0]["path"]
            altered["objects"][1]["path"] = {
                "duplicate": path, "prefix": path.split("/")[0], "casefold": path.upper()
            }[kind]
            rejects("collision_" + kind, lambda: store.validated(altered))

        failed = base / "refused"
        for fault in ("redirect", "public", "replaced", "new_id", "path", "bucket",
                      "size", "deleted", "corrupt", "short", "long"):
            rejects("capture_" + fault,
                    lambda: store.capture(inv, failed, adapter(inv, bodies, fault)))
            assert not failed.exists()

        altered = copy.deepcopy(inv)
        altered["objects"][0]["version"] = "different"
        rejects("version_change", lambda: store.restore(inv, source, failed, altered))
        rejects("wrong_inventory", lambda: store.restore(altered, source, failed))
        removes = copy.deepcopy(inv)
        removes["objects"].pop()
        rejects("inventory_shrank", lambda: store.restore(inv, source, failed, removes))
        extra = source / "unlisted"
        extra.write_bytes(b"unexpected")
        rejects("extra_object", lambda: store.restore(inv, source, failed))
        extra.unlink()

        # Alter the last payload to ensure partial cold restores are removed.
        row = inv["objects"][-1]
        obj = source / row["bucket"] / row["path"]
        payload = obj.read_bytes()
        obj.unlink()
        rejects("missing_duplicate_body", lambda: store.restore(inv, source, failed))
        own = restored / row["bucket"] / row["path"]
        obj.symlink_to(own)
        rejects("symlink", lambda: store.restore(inv, source, failed))
        obj.unlink()
        os.link(own, obj)
        rejects("hardlink", lambda: store.restore(inv, source, failed))
        obj.unlink()
        obj.write_bytes(b"!" + payload[1:])
        rejects("bad_restore_digest", lambda: store.restore(inv, source, failed))
        assert not failed.exists()
        obj.write_bytes(payload)
        assert not (base / "outside").exists()
        return {"status": "passed", "objects": stats["objects"], "distinct_payloads": 60,
                "bytes": stats["bytes"], "capture_ms": stats["milliseconds"],
                "offline_restore_ms": proof["milliseconds"], "negative_controls": len(failures),
                "scope": "synthetic", "network": "blocked"}

    def main():
        os.umask(0o077)
        parser = store.Parser(prog="test_objects.py")
        parser.add_argument("--bundle", type=Path)
        args = parser.parse_args()
        inv, bodies = fixture()
        deny = AssertionError("Network disabled in synthetic tests")
        with patch.object(socket, "socket", side_effect=deny), \
             patch.object(socket, "getaddrinfo", side_effect=deny), \
             patch.object(store, "transport", side_effect=deny), \
             tempfile.TemporaryDirectory() as tmp:
            report = test(Path(tmp), inv, bodies)
            if args.bundle is not None:
                write_bundle(args.bundle, inv, bodies)
        print(json.dumps(report, sort_keys=True))

    try:
        main()
    except Exception as exc:
        # Do not echo paths or request data, even on errors.
        print("Storage self-test failed", type(exc).__name__, file=sys.stderr)
        sys.exit(1)
