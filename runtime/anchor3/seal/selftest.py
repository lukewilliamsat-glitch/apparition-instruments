"""Synthetic age round trips only. Write aggregate JSON to stdout."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time

sys.dont_write_bytecode = True
from seal import AGE, MAGIC, ENV, install, Refused, check

HERE = Path(__file__).resolve().parent
KEYGEN = "/usr/bin/age-keygen"
SENTINEL = b"synthetic-private-payload-384926"
FAILURES = []


def invoke(argv, data=None):
    return subprocess.run(argv, input=data, capture_output=True, env=ENV,
                          timeout=40, start_new_session=True)


def cli(action, expect=None, **kwargs):
    args = [sys.executable, "-B", HERE / "seal.py", action]
    for key, value in kwargs.items():
        args.extend(["--" + key, str(value)])
    p = invoke(args)
    for marker in [SENTINEL, b"private-name", b"age1", b"AGE-" + b"SECRET"]:
        check(marker not in p.stdout + p.stderr)
    if expect:
        check(p.returncode == 1 and not p.stdout)
        FAILURES.append(expect)
        if expect not in ("occupied-file", "occupied-directory"):
            check(not os.path.lexists(kwargs["output"]))
    else:
        check(p.returncode == 0 and not p.stderr)
        result = json.loads(p.stdout)
        check(result["status"] == "passed")
        return result


def digest(data):
    return hashlib.sha256(data).hexdigest()


def generate(path):
    check(invoke([KEYGEN, "-o", path]).returncode == 0)
    pub = invoke([KEYGEN, "-y", path])
    check(pub.returncode == 0 and pub.stdout.startswith(b"age1"))
    return pub.stdout.strip() + b"\n"


def roundtrip(base):
    ids = [base / str(i) for i in range(3)]
    keys = [generate(p) for p in ids]
    source = base / "source"
    source.mkdir()
    (source / "edge" / "empty").mkdir(parents=True)
    (source / "DB").mkdir()
    (source / "edge" / "private-name").write_bytes(SENTINEL)
    (source / "empty").touch()
    blob = os.urandom(1_310_721)
    (source / "DB" / "payload.bin").write_bytes(blob)
    dest = base / "sealed.age"
    pub = base / "recipients"
    pub.write_bytes(keys[0] + keys[1])
    draft = dict(source=source, recipient=pub, output=dest)
    sealed = cli("seal", **draft)
    ciphertext = dest.read_bytes()
    check(SENTINEL not in ciphertext and b"private-name" not in ciphertext)
    check(digest(ciphertext) == sealed["sha256"] and sealed["recipients"] == 2)
    check(sealed["files"] == 3 and sealed["bytes"] == len(blob) + len(SENTINEL))
    check(dest.stat().st_mode & 0o077 == 0)

    recovered = []
    for i in range(2):
        out = base / ("new-" + str(i))
        info = cli("restore", input=dest, identity=ids[i], sha256=sealed["sha256"], output=out)
        for field in ("sha256", "manifest_sha256", "files", "bytes"):
            check(info[field] == sealed[field])
        check((out / "DB" / "payload.bin").read_bytes() == blob)
        check((out / "edge" / "private-name").read_bytes() == SENTINEL)
        check((out / "empty").read_bytes() == b"" and (out / "edge" / "empty").is_dir())
        check(all(p.stat().st_mode & 0o077 == 0 for p in out.rglob("*")))
        recovered.append(info["elapsed_ms"])

    target = base / "rejected"
    normal = dict(input=dest, identity=ids[0], sha256=sealed["sha256"], output=target)
    def reject(label, **overrides):
        cli("restore", label, **{**normal, **overrides})

    cli("seal", "occupied-file", **draft)
    check(dest.read_bytes() == ciphertext)
    reject("occupied-directory", output=out)
    check((out / "DB" / "payload.bin").read_bytes() == blob)
    other = base / "other"
    other.mkdir()
    empty = base / "empty"
    empty.mkdir()
    try:
        install(other, empty)
    except Refused:
        FAILURES.append("atomic-no-replace")
    else:
        raise Refused("replaced an existing directory")
    check(other.is_dir() and empty.is_dir())
    reject("unrelated-key", identity=ids[2])
    reject("wrong-pin", sha256="0"*64)
    ids[0].chmod(0o644)
    reject("readable-identity")
    ids[0].chmod(0o600)
    edited = base / "edited"
    edited.write_bytes(ciphertext[:-1] + bytes([ciphertext[-1] ^ 1]))
    reject("damaged-ciphertext", input=edited)
    reject("authentication-failure", input=edited, sha256=digest(edited.read_bytes()))
    edited.write_bytes(ciphertext[:-200])
    reject("truncated", input=edited, sha256=digest(edited.read_bytes()))

    # All inner-container errors below are valid age messages with correct ciphertext pins.
    for label, rows, body in [
        ("dotdot", [["../outside",0,digest(b"")]], b""),
        ("absolute", [[str(base / "escape"),0,digest(b"")]], b""),
        ("backslash", [[r"x\y",0,digest(b"")]], b""),
        ("duplicate", [["a",0,digest(b"")]]*2, b""),
        ("alias", [["A",0,digest(b"")],["a",0,digest(b"")]], b""),
        ("file-as-parent", [["a",0,digest(b"")],["a/b",0,digest(b"")]], b""),
        ("inner-digest", [["x",1,digest(b"A")]], b"B"),
        ("inner-short", [["x",1,digest(b"A")]], b""),
        ("trailing", [["x",1,digest(b"A")]], b"AA"),
        ("special-entry", [["x","link"]], b""),
    ]:
        meta = json.dumps(rows,separators=(",",":")).encode()
        result = invoke([AGE, "--encrypt", "-R", pub],
                        MAGIC + len(meta).to_bytes(8, "big") + meta + body)
        check(result.returncode == 0)
        edited.write_bytes(result.stdout)
        reject(label, input=edited, sha256=digest(result.stdout))
    check(not (base / "outside").exists() and not (base / "escape").exists())

    def reject_source(label):
        cli("seal", label, **{**draft, "output": target})
    for label, value in [("secret-used-as-recipient",ids[0].read_bytes()),
                         ("duplicate-recipient",keys[0]*2),("too-many-recipients",b"".join(keys))]:
        pub.write_bytes(value)
        reject_source(label)
    pub.write_bytes(keys[0])
    test = source / "temporary"
    test.symlink_to(base / "other")
    reject_source("source-symlink")
    test.unlink()
    os.link(source / "empty",test)
    reject_source("source-hard-link")
    test.unlink()
    os.mkfifo(test)
    reject_source("source-fifo")
    test.unlink()
    single = base / "single.age"
    one = cli("seal", source=source, recipient=pub, output=single)
    check(one["recipients"] == 1)
    ok = cli("restore", input=single, identity=ids[0], sha256=one["sha256"], output=base / "solo")
    check(ok["manifest_sha256"] == sealed["manifest_sha256"])
    reject("recipient-not-listed", input=single, identity=ids[1], sha256=one["sha256"])
    check(not list(base.glob(".anchor-*")))
    return {"status":"passed", "synthetic":True, "files":sealed["files"], "bytes":sealed["bytes"],
            "seal_ms":sealed["elapsed_ms"], "restore_ms":recovered[0],
            "second_restore_ms":recovered[1], "recipient_counts":[1,2],
            "independent_round_trips":3, "negative_checks":FAILURES}


if __name__ == "__main__":
    os.umask(0o077)
    start = time.monotonic_ns()
    with tempfile.TemporaryDirectory(prefix="anchor-test-") as temp:
        report = roundtrip(Path(temp))
    report["elapsed_ms"] = round((time.monotonic_ns()-start)/1e6, 2)
    print(json.dumps(report, sort_keys=True))
