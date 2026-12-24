"""Fault injection only on disposable copies. No mutation of the recovered site."""
from pathlib import Path
from tempfile import TemporaryDirectory
from shutil import copytree
from time import perf_counter_ns
import json, sys
from restore import Rejected, unpack_outer, restore, verify


def must_fail(description, expected, task):
    try:
        task()
    except Rejected as error:
        if str(error) != expected:
            raise
        print("PASS rejected " + description)
        return description
    raise RuntimeError("Negative control accepted " + description)


def controls(archive, target):
    raw = archive.read_bytes()
    _, files = unpack_outer(raw)
    passed = []
    with TemporaryDirectory() as temp:
        work = Path(temp)
        damaged = work / "damaged.zip"
        damaged.write_bytes(raw[:-1] + bytes([raw[-1] ^ 1]))
        passed.append(must_fail("changed archive", "wrong GitHub artifact digest",
                                lambda: restore(damaged, work / "reject")))
        if (work / "reject").exists():
            raise RuntimeError("damaged release published")
        trial = work / "trial"
        copytree(target, trial)
        passed.append(must_fail("occupied destination", "destination already exists",
                                lambda: restore(archive, trial)))
        for name, mode, reason in (
            ("products/cde-022/image.png", "missing", "missing asset"),
            ("visual/mastercraft/sv-017.glb", "changed", "changed asset"),
            ("checkout/checkout.mjs", "changed", "changed asset"),
            ("account/bootstrap.mjs", "link", "unexpected symlink"),
            ("unexpected.html", "extra", "unexpected asset"),
        ):
            f = trial / name
            if mode == "extra":
                f.write_text("unexpected")
            else:
                previous = f.read_bytes()
                f.unlink()
                if mode == "changed":
                    f.write_bytes(previous[:-1] + bytes([previous[-1] ^ 1]))
                elif mode == "link":
                    f.symlink_to(target.resolve() / name)
            passed.append(must_fail(mode + " " + f.suffix, reason,
                                    lambda: verify(trial, files)))
            f.unlink(missing_ok=True)
            if mode != "extra":
                f.write_bytes(previous)
        verify(trial, files)
    verify(target, files)
    return passed


if __name__ == "__main__":
    start = perf_counter_ns()
    passed = controls(Path("release50.zip"), Path("static"))
    Path(sys.argv[1]).write_text(json.dumps({"negative_checks": passed,
        "negative_ms": round((perf_counter_ns() - start) / 1_000_000, 2)}))
