"""Offline ANCHOR III container. age provides all encryption and authentication."""
import argparse
import ctypes
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile
import time
import unicodedata

AGE = "/usr/bin/age"
MAGIC = b"ANCHOR3\n"
MAX_MANIFEST = 64 << 20
BLOCK = 1 << 20
DIR = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
READ = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK
HEX = re.compile(r"[0-9a-f]{64}")
KEY = "AGE-" + "SECRET-KEY-1"
ENV = {"PATH": "/usr/bin:/bin", "LC_ALL": "C"}


class Refused(ValueError):
    pass


def check(value):
    if not value:
        raise Refused("Validation failed")


def clean_path(value, new=False):
    path = Path(value)
    check(".." not in path.parts and path.name)
    path = path.absolute()
    # Refuse traversal through symlinks at every level.
    parent = path.parent
    check(parent.resolve(strict=True) == parent)
    if new:
        s = parent.stat()
        check(s.st_uid == os.geteuid() and s.st_mode & 0o077 == 0)
        check(not os.path.lexists(path))
    else:
        check(not path.is_symlink())
    return path


def file_reader(path, directory=None):
    fd = os.open(path, READ, dir_fd=directory)
    try:
        info = os.fstat(fd)
        check(stat.S_ISREG(info.st_mode) and info.st_nlink == 1)
        return os.fdopen(fd, "rb", buffering=0)
    except BaseException:
        os.close(fd)
        raise


def key_data(path, private):
    with file_reader(path) as f:
        mode = os.fstat(f.fileno())
        check(mode.st_size <= 8192 and mode.st_uid in (os.geteuid(), 0))
        check(mode.st_mode & (0o077 if private else 0o022) == 0)
        raw = f.read(8193)
        check(len(raw) <= 8192 and b"\0" not in raw)
    lines = raw.decode("ascii").splitlines()
    if private:
        lines = [x for x in lines if x and not x.startswith("#")]
        check(len(lines) == 1 and re.fullmatch(KEY + r"[A-Z0-9]{58}", lines[0]))
    else:
        check(1 <= len(lines) <= 2 and len(set(lines)) == len(lines))
        check(all(re.fullmatch(r"age1[a-z0-9]{58}", x) for x in lines))
    # age also checks the Bech32 encoding of every key.
    return lines


def safe_name(name):
    check(type(name) is str and 0 < len(name.encode()) <= 3072)
    check(unicodedata.normalize("NFC", name) == name and name.count("/") < 64)
    for part in name.split("/"):
        check(part and part not in {".", ".."} and not part.endswith((".", " ")))
        check(len(part.encode()) <= 255 and not re.search(r'[\x00-\x1f\x7f\\:"*?<>|]', part))
        check(not re.fullmatch(r"(?i:con|prn|aux|nul|com[1-9]|lpt[1-9])", part.split(".")[0]))


def manifest(entries):
    check(type(entries) is list and 0 < len(entries) <= 500_000)
    seen, directories = set(), {""}
    previous, files, total = "", 0, 0
    for row in entries:
        check(type(row) is list and len(row) in (1, 3))
        name = row[0]
        safe_name(name)
        check(previous < name and name.casefold() not in seen)
        check(name.rpartition("/")[0] in directories)
        seen.add(name.casefold())
        previous = name
        if len(row) == 1:
            directories.add(name)
        else:
            check(type(row[1]) is int and 0 <= row[1] < 2**63)
            check(type(row[2]) is str and HEX.fullmatch(row[2]))
            files += 1
            total += row[1]
    data = json.dumps(entries, separators=(",", ":"), ensure_ascii=False).encode()
    check(files and len(data) <= MAX_MANIFEST)
    return data, dict(files=files, bytes=total, manifest_sha256=hashlib.sha256(data).hexdigest())


def transfer(src, dst=None, size=None):
    h = hashlib.sha256()
    while size is None or size:
        chunk = src.read(BLOCK if size is None else min(size, BLOCK))
        if not chunk:
            check(size is None)
            break
        h.update(chunk)
        if dst is not None:
            check(dst.write(chunk) == len(chunk))
        if size is not None:
            size -= len(chunk)
    return h.hexdigest()


def snapshot(root):
    items = {}
    def fail(error):
        raise error
    for parent, dirs, files, fd in os.fwalk(root, follow_symlinks=False, onerror=fail):
        rel = Path(parent).relative_to(root)
        for entry in dirs + files:
            name = str(rel / entry)
            safe_name(name)
            info = os.stat(entry, dir_fd=fd, follow_symlinks=False)
            is_dir = stat.S_ISDIR(info.st_mode)
            check(is_dir or stat.S_ISREG(info.st_mode) and info.st_nlink == 1)
            items[name] = (is_dir, info.st_dev, info.st_ino, info.st_size,
                           info.st_mtime_ns, info.st_ctime_ns)
            check(len(items) <= 500_000)
    return items


def child(rootfd, name):
    fd = os.dup(rootfd)
    try:
        parts = name.split("/")
        for part in parts[:-1]:
            subdir = os.open(part, DIR, dir_fd=fd)
            os.close(fd)
            fd = subdir
        return file_reader(parts[-1], fd)
    finally:
        os.close(fd)


def describe(root, rootfd):
    before = snapshot(root)
    rows = []
    for name, state in sorted(before.items()):
        if state[0]:
            rows.append([name])
        else:
            with child(rootfd, name) as src:
                rows.append([name, state[3], transfer(src)])
    return before, rows


def pack(root, rootfd, sink):
    before, rows = describe(root, rootfd)
    data, stats = manifest(rows)
    sink.write(MAGIC + len(data).to_bytes(8, "big") + data)
    for row in rows:
        if len(row) == 3:
            with child(rootfd, row[0]) as src:
                check(transfer(src, sink, row[1]) == row[2] and not src.read(1))
    check(before == snapshot(root))
    return stats


def unpack(stream, root):
    check(stream.read(len(MAGIC)) == MAGIC)
    length = int.from_bytes(stream.read(8), "big")
    check(0 < length <= MAX_MANIFEST)
    data = stream.read(length)
    rows = json.loads(data)
    canonical, stats = manifest(rows)
    check(len(data) == length and canonical == data)
    root.mkdir(mode=0o700)
    for row in rows:
        dest = root / row[0]
        if len(row) == 1:
            dest.mkdir(mode=0o700)
        else:
            with dest.open("xb") as f:
                check(transfer(stream, f, row[1]) == row[2])
                f.flush()
                os.fsync(f.fileno())
    check(not stream.read(1))
    return rows, stats


def install(source, dest):
    # Linux renameat2(RENAME_NOREPLACE) refuses even an empty existing directory.
    rename = ctypes.CDLL(None, use_errno=True).renameat2
    rename.argtypes = [ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_char_p, ctypes.c_uint]
    rename.restype = ctypes.c_int
    check(rename(-100, os.fsencode(source), -100, os.fsencode(dest), 1) == 0)


def crypt(args, **options):
    return subprocess.Popen([AGE, *args], stderr=subprocess.DEVNULL, env=ENV,
                            start_new_session=True, **options)


def seal(a, stage, dest):
    src, key = clean_path(a.source), clean_path(a.recipient)
    check(src.is_dir() and not dest.is_relative_to(src) and not key.is_relative_to(src))
    recipients = key_data(key, False)
    args = ["--encrypt"]
    for recipient in recipients:
        args.extend(["-r", recipient])
    fd = os.open(src, DIR)
    try:
        with stage.open("xb") as out, crypt(args, stdin=subprocess.PIPE, stdout=out) as process:
            with process.stdin as pipe:
                stats = pack(src, fd, pipe)
            check(process.wait() == 0)
            out.flush()
            os.fsync(out.fileno())
    finally:
        os.close(fd)
    with file_reader(stage) as ciphertext:
        check(os.fstat(ciphertext.fileno()).st_size > 0)
        stats.update(sha256=transfer(ciphertext), recipients=len(recipients))
    return stats


def restore(a, stage):
    check(HEX.fullmatch(a.sha256))
    source = clean_path(a.input)
    with file_reader(source) as f:
        # Work on a private immutable-by-convention copy of the pinned ciphertext.
        with tempfile.TemporaryFile(dir=stage.parent) as fixed:
            check(transfer(f, fixed) == a.sha256)
            fixed.seek(0)
            identity = key_data(clean_path(a.identity), True)[0]
            # Supply the native identity through a private in-memory descriptor.
            # It never appears in argv, environment variables or a temporary file.
            with os.fdopen(os.memfd_create("identity"), "w+b") as key:
                key.write(identity.encode("ascii") + b"\n")
                key.seek(0)
                fd = key.fileno()
                with crypt(["--decrypt", "-i", "/proc/self/fd/" + str(fd)],
                           stdin=fixed, stdout=subprocess.PIPE, pass_fds=(fd,)) as p:
                    with p.stdout as stream:
                        rows, stats = unpack(stream, stage)
                    check(p.wait() == 0)
    root = os.open(stage, DIR)
    try:
        check(describe(stage, root)[1] == rows)
    finally:
        os.close(root)
    stats["sha256"] = a.sha256
    return stats


class PrivateParser(argparse.ArgumentParser):
    def error(self, message):
        raise Refused("Invalid command")


def main():
    os.umask(0o077)
    parser = PrivateParser(allow_abbrev=False)
    modes = parser.add_subparsers(dest="action", required=True)
    for op, flags in (("seal", ["source", "recipient"]), ("restore", ["input", "sha256", "identity"])):
        cmd = modes.add_parser(op, allow_abbrev=False)
        for flag in flags + ["output"]:
            cmd.add_argument("--" + flag, required=True)
    a = parser.parse_args()
    tick = time.monotonic_ns()
    dest = clean_path(a.output, new=True)
    with tempfile.TemporaryDirectory(prefix=".anchor-", dir=dest.parent) as folder:
        stage = Path(folder) / "payload"
        stats = seal(a, stage, dest) if a.action == "seal" else restore(a, stage)
        install(stage, dest)
    stats.update(status="passed", elapsed_ms=round((time.monotonic_ns()-tick)/1e6, 2))
    print(json.dumps(stats, sort_keys=True))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        print("ANCHOR operation failed. Check inputs, permissions, capacity and verification.", file=sys.stderr)
        sys.exit(1)
