#!/usr/bin/env python3
"""Compose and rehearse the six accepted safeguard routines in disposable CI only.

No maintenance deletion, provider requests, privacy disposition or hosted access.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys

root = Path(__file__).resolve().parent
assert os.environ.get("PGHOST") == "127.0.0.1"
assert os.environ.get("PGDATABASE") == "nexus_privacy_fixture_release"
assert "nexus.disposable_fixture=yes" in os.environ.get("PGOPTIONS", "")

signatures = {
    "marketplace116a.autonomy_fee_plan(timestamp with time zone)": "206cfd3a20cac890ccd22fac84298ff6",
    "public.marketplace116a_activate_local(uuid, text, text, integer, integer)": "7b63b7e74e871d3b3daa0239df742f74",
    "public.marketplace116a_admin(uuid, text, text, jsonb)": "0e48db0f575ba1115e606bbcc0edb02e",
    "public.marketplace116a_autonomy_finance(uuid)": "dcfa460a3bfd41904bf8aa37ef5ca5a8",
    "public.marketplace116a_autonomy_import(uuid, text, timestamp with time zone, timestamp with time zone, jsonb, jsonb, jsonb)": "bad47d4fa14415fa634dc3fb6cca451a",
    "public.marketplace116b_privacy_operator(uuid, text, text, text)": "e468bcb5e390c3837c4783eb54c004a4",
}

def read(name):
    return (root / name).read_text()

def definitions(source):
    # Use the exact CREATE ... terminating dollar quote, irrespective of SQL vs PL/pgSQL body.
    blocks = re.findall(r"^CREATE OR REPLACE FUNCTION [\w.]+\(.*?\$function\$;", source, flags=re.M | re.S)
    result = {}
    for block in blocks:
        name = re.match(r"CREATE OR REPLACE FUNCTION ([\w.]+)\(", block).group(1)
        if name in result:
            raise ValueError("Repeated definition: " + name)
        result[name] = block + "\n"
    return result

def run(sql, quiet=False):
    args = ["psql", "-X", "-v", "ON_ERROR_STOP=1"]
    if quiet:
        args += ["-A", "-t", "-q"]
    p = subprocess.run(args, input=sql, text=True, capture_output=True, check=True)
    if not quiet and p.stdout:
        print(p.stdout.strip())
    if p.stderr:
        print(p.stderr.strip(), file=sys.stderr)
    return p.stdout.strip()

def safe_literal(x):
    return "'" + x.replace("'", "''") + "'"

guard = """DO $guard$ BEGIN
 IF current_database() <> 'nexus_privacy_fixture_release'
 OR current_setting('nexus.disposable_fixture',true) IS DISTINCT FROM 'yes'
 THEN RAISE EXCEPTION 'Disposable release fixture required'; END IF;
END $guard$;
"""

original = definitions(read("original-definitions.sql"))
privacy_source = read("privacy-intake-ci.sql")
privacy_original = definitions(privacy_source)
operator = "public.marketplace116b_privacy_operator"
original[operator] = privacy_original[operator]
candidate = definitions(read("guard-fixture-candidate.sql"))
candidate[operator] = definitions(read("privacy-late-match-candidate.sql"))[operator]
names = [s.split("(")[0] for s in signatures]
assert set(original) == set(candidate) == set(names)
assert all(original[n] != candidate[n] for n in names)

# Use the existing synthetic setup and exact original privacy dependencies.
prefix = privacy_source[privacy_source.index("ALTER TABLE marketplace116a.privacy_events"):
                       privacy_source.index("CREATE OR REPLACE FUNCTION marketplace116a.close_privacy_case")]
run(guard + read("guard-ci-fixture.sql") + prefix +
    privacy_original["marketplace116a.close_privacy_case"] +
    privacy_original["public.marketplace116b_privacy_intake"] +
    "".join(original[n] for n in names))

run(guard + """
CREATE ROLE release_fixture_anon NOLOGIN;
CREATE ROLE release_fixture_authenticated NOLOGIN;
CREATE ROLE release_fixture_service NOLOGIN;
""")
for signature in signatures:
    run("REVOKE ALL ON FUNCTION " + signature + " FROM PUBLIC;\n" +
        ("GRANT EXECUTE ON FUNCTION " + signature + " TO release_fixture_service;\n"
         if signature.startswith("public.") else ""))

def metadata():
    data = {}
    for signature in signatures:
        sql = """SELECT jsonb_build_object(
          'source',md5(pg_get_functiondef(p.oid)),
          'oid',p.oid,'owner',p.proowner,'acl',p.proacl,
          'settings',p.proconfig,'security_definer',p.prosecdef,
          'volatility',p.provolatile,'language',p.prolang,
          'anon',has_function_privilege('release_fixture_anon',p.oid,'EXECUTE'),
          'authenticated',has_function_privilege('release_fixture_authenticated',p.oid,'EXECUTE'),
          'service',has_function_privilege('release_fixture_service',p.oid,'EXECUTE'))
          FROM pg_proc p WHERE p.oid=""" + safe_literal(signature) + "::regprocedure;"
        data[signature] = json.loads(run(sql, quiet=True))
    return data

baseline = metadata()
for sig, expected in signatures.items():
    row = baseline[sig]
    assert row["source"] == expected, (sig, "source drift")
    assert row["anon"] is False and row["authenticated"] is False
    assert row["service"] == sig.startswith("public.")
    assert row["security_definer"] == sig.startswith("public.")

# Seal exact definitions; do not generate a deployable migration or remove fixture guards.
source_names = ["original-definitions.sql", "guard-fixture-candidate.sql",
                "privacy-intake-ci.sql", "privacy-late-match-candidate.sql",
                "db-safeguard-release-candidate.sql", "db-safeguard-recovery-candidate.sql"]
manifest = {"kind": "isolated-six-routine-review", "head": os.environ.get("GITHUB_SHA"),
            "sources": {n: hashlib.sha256((root/n).read_bytes()).hexdigest() for n in source_names},
            "original": {n: hashlib.sha256(original[n].encode()).hexdigest() for n in names},
            "candidate": {n: hashlib.sha256(candidate[n].encode()).hexdigest() for n in names}}
# Commit candidate in disposable database, then use an independent connection to verify.
run(read("db-safeguard-release-candidate.sql"))
def rejected_replay(filename):
    before = metadata()
    p = subprocess.run(["psql","-X","-v","ON_ERROR_STOP=1"], input=read(filename), text=True, capture_output=True)
    assert p.returncode != 0 and "Baseline mismatch:" in p.stderr, p.stderr
    assert metadata() == before, "Rejected replay changed metadata"
rejected_replay("db-safeguard-release-candidate.sql")
installed = metadata()
for sig in signatures:
    assert installed[sig]["source"] != baseline[sig]["source"]
    assert {k:v for k,v in installed[sig].items() if k != "source"} == {
        k:v for k,v in baseline[sig].items() if k != "source"}, (sig,"metadata drift")

# Exercise existing actual activation/import/finance/admin/fee fixtures against composed source.
run("BEGIN;\n" + guard + read("guard-ci-assertions.sql") + "\nROLLBACK;\n")

# Verify restricted execution as the fixture roles, not just catalog flags.
run("""SET ROLE release_fixture_service;
SELECT public.marketplace116b_privacy_operator('00000000-0000-4000-8000-000000000001','status',NULL,NULL);
RESET ROLE;""")
for role in ("release_fixture_anon", "release_fixture_authenticated"):
    p = subprocess.run(["psql","-X","-v","ON_ERROR_STOP=1"], text=True,
        input="SET ROLE " + role + ";\nSELECT public.marketplace116b_privacy_operator('00000000-0000-4000-8000-000000000001','status',NULL,NULL);",
        capture_output=True)
    assert p.returncode != 0 and "permission denied for function" in p.stderr, (role, p.stderr)

# Explicit recovery after a committed install, not merely rollback of an uncommitted patch.
run(read("db-safeguard-recovery-candidate.sql"))
rejected_replay("db-safeguard-recovery-candidate.sql")
assert metadata() == baseline, "Recovery definitions or permissions differ"
assert run("SELECT count(*) FROM marketplace116a.privacy_events;", quiet=True) == "0"
manifest["installed_fingerprints"] = {k:v["source"] for k,v in installed.items()}
manifest["recovery_fingerprints"] = {k:v["source"] for k,v in baseline.items()}
manifest["acceptance"] = "six definitions, metadata parity, actual local writer fixture paths, role denial, committed recovery"
print("RELEASE_REHEARSAL_SEAL " + json.dumps(manifest, sort_keys=True))
print("Exact packaged six-routine release, permission parity, committed recovery and stale replay rejection passed")
