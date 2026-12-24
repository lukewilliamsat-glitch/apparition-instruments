"""Release 50 offline extraction. Requires a trusted copy of this program."""
import argparse
from collections import Counter
from hashlib import sha256
from io import BytesIO
import json
import os
from pathlib import Path
import re
import stat
import struct
from tempfile import TemporaryDirectory
from time import perf_counter_ns
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED


SOURCE = "a4c317190d4f373735c69ffea4ce882abc0f159e"
ARCHIVE = "5e5854a3c6b3fd528dfe8392647516dbc48d3472855a225cfd05d1537d25d7e4"
MANIFEST = "ccdc54fc493dbff06d331c2a03ac932f3df65d9aa74db4aa7038fc9db5d95b87"
RECEIPTS = {"static.zip", "FILES.sha256", "SOURCE", "CHANGED"}


class Rejected(ValueError):
    pass


def require(valid, message):
    if not valid:
        raise Rejected(message)


def digest(data):
    return sha256(data).hexdigest()


def check_name(name):
    parts = name.split("/")
    require(all(re.fullmatch(r"[A-Za-z0-9_.-]+", p) and p not in (".", "..")
                for p in parts), "invalid path")


def check_zip(package, expected, limit):
    seen = set()
    for item in package.infolist():
        check_name(item.filename)
        require(item.filename == item.orig_filename and item.filename not in seen,
                "invalid or duplicate member")
        require(stat.S_ISREG(item.external_attr >> 16) and not (item.flag_bits & 1)
                and item.compress_type in (ZIP_STORED, ZIP_DEFLATED)
                and 0 < item.file_size <= limit, "invalid member type or size")
        seen.add(item.filename)
    require(seen == set(expected), "wrong package members")


def hashes(raw):
    values = {}
    for line in raw.decode("ascii").splitlines():
        value, _, name = line.partition("  ")
        check_name(name)
        require(re.fullmatch("[0-9a-f]{64}", value) and name not in values,
                "invalid or duplicate checksum")
        values[name] = value
    return values


def unpack_outer(blob):
    require(digest(blob) == ARCHIVE, "wrong GitHub artifact digest")
    with ZipFile(BytesIO(blob)) as outer:
        check_zip(outer, RECEIPTS | {"SHA256SUMS"}, 40_000_000)
        checksums = hashes(outer.read("SHA256SUMS"))
        require(checksums.keys() == RECEIPTS and checksums["FILES.sha256"] == MANIFEST,
                "wrong release manifest")
        members = {key: outer.read(key) for key in checksums}
        require(all(digest(members[k]) == v for k, v in checksums.items()),
                "receipt mismatch")
    require(members["SOURCE"] == (SOURCE + "\n").encode(), "wrong source commit")
    files = hashes(members["FILES.sha256"])
    changed = members["CHANGED"].decode("ascii").splitlines()
    require(len(files) == 837 and len(set(changed)) == len(changed) == 27
            and set(changed) <= files.keys(), "wrong release scope")
    return members["static.zip"], files


def check_glb(data):
    magic, version, length, size, kind = struct.unpack_from("<4sIII4s", data)
    require((magic, version, length, kind) == (b"glTF", 2, len(data), b"JSON"),
            "invalid GLB header")
    meta = json.loads(data[20:20 + size])
    require(meta["asset"]["version"] == "2.0" and meta["nodes"] and meta["meshes"]
            and all("uri" not in b for b in meta["buffers"]), "incomplete GLB model")
    binary, kind = struct.unpack_from("<I4s", data, 20 + size)
    require(kind == b"BIN\0" and binary and size + binary + 28 == len(data),
            "incomplete GLB data")


def verify(root, files):
    require(root.is_dir() and not root.is_symlink(), "invalid target")
    expected_dirs = {str(p) for f in files for p in Path(f).parents if p != Path(".")}
    remaining = set(files)
    types = Counter()
    total = 0
    for p in root.rglob("*"):
        name = p.relative_to(root).as_posix()
        require(not p.is_symlink(), "unexpected symlink")
        if p.is_dir():
            require(name in expected_dirs, "unexpected directory")
            continue
        require(name in remaining and p.is_file(), "unexpected asset")
        data = p.read_bytes()
        require(digest(data) == files[name], "changed asset")
        if p.suffix == ".glb":
            check_glb(data)
        total += len(data)
        types[p.suffix] += 1
        remaining.remove(name)
    require(not remaining, "missing asset")
    return {"assets": len(files), "bytes": total, "pages": types[".html"],
            "specimen_glb": types[".glb"], "bundled_images": sum(types[x] for x in (".webp", ".png", ".svg")),
            "product_photos": sum(k.startswith("products/") and k.endswith("/image.png") for k in files)}


def restore(archive, target):
    start = perf_counter_ns()
    require(not os.path.lexists(target), "destination already exists")
    require(archive.is_file() and archive.stat().st_size == 39_515_242, "wrong package size")
    payload, files = unpack_outer(archive.read_bytes())
    # Stage out of the served path. A failed extraction never makes a partial tree visible.
    with TemporaryDirectory(prefix=".anchor-site-", dir=target.parent) as temp:
        stage = Path(temp) / "content"
        stage.mkdir()
        with ZipFile(BytesIO(payload)) as package:
            check_zip(package, files, 25 * 1024 * 1024)
            for name, fingerprint in files.items():
                data = package.read(name)
                require(digest(data) == fingerprint, "asset checksum mismatch")
                file = stage / name
                file.parent.mkdir(parents=True, exist_ok=True)
                with file.open("xb") as output:
                    output.write(data)
        verify(stage, files)
        require(not os.path.lexists(target), "destination already exists")
        stage.rename(target)
    report = verify(target, files)
    elapsed = (perf_counter_ns() - start) / 1_000_000
    return {**report, "restore_ms": round(elapsed, 2), "source": SOURCE,
            "artifact": 17765233374, "archive_sha256": ARCHIVE,
            "manifest_sha256": MANIFEST, "scope": "release 50 bundled files only"}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("target", type=Path)
    parser.add_argument("--verify-only", action="store_true")
    args = parser.parse_args()
    if args.verify_only:
        _, checksums = unpack_outer(args.archive.read_bytes())
        print(json.dumps(verify(args.target, checksums)))
    else:
        print(json.dumps(restore(args.archive, args.target)))
