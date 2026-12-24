"""Cold-start an independent local Auth service over a restored PostgreSQL archive."""
from contextlib import ExitStack
from hashlib import sha256
from http.client import HTTPConnection
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import time
from urllib.parse import parse_qs, urlsplit
from uuid import UUID


HERE = Path(__file__).resolve().parent
MAILBOX = Path("runtime/commerce-planning/tests/mailbox.py")
WELCOME = Path("runtime/welcome-first-order")
IMAGE = "supabase/gotrue:v2.200.0"
ORIGIN = "http://127.0.0.1:9999"
LOCAL_MAIL = "fixture@example.test"
ACCOUNT = ORIGIN + "/account/"
HOST = "127.0.0.1"
LOCAL_ENV = {"PATH": "/usr/local/bin:/usr/bin:/bin", "LANG": "C.UTF-8"}
PHASE = "isolation checks"
DATABASE = "anchor_auth"
ROLE_DDL = """CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE ROLE fixture_auth LOGIN PASSWORD '%s';
ALTER ROLE fixture_auth SET search_path TO auth, public;
CREATE DATABASE anchor_auth OWNER fixture_auth;
"""


def ensure(ok, message):
    if not ok:
        raise RuntimeError(message)


def stage(name):
    global PHASE
    PHASE = name
    print("Identity drill:", name, flush=True)


def elapsed(start):
    return round((time.monotonic() - start) * 1000, 2)


def command(*args, data=None, variables=None, check=True):
    # Drop inherited connection strings. Suppress raw diagnostics so no secrets
    # from local mail, Auth, or database payloads can appear in the job log.
    env = {**LOCAL_ENV, **(variables or {})}
    result = subprocess.run(args, input=data if data is not None else b"",
                            capture_output=True, env=env, timeout=80)
    if check and result.returncode:
        line = re.search(rb"ERROR:\s*([0-9A-Z]{5}):", result.stderr)
        sqlstate = line[1].decode() if line else "n/a"
        raise RuntimeError(f"{args[0]} exited {result.returncode}, SQLSTATE {sqlstate}")
    return result.stdout


class Cluster:
    def __init__(self, port, cleanup):
        self.port = port
        self.root = Path(command("sudo", "-u", "postgres", "mktemp", "-d",
                                "/tmp/anchor-auth.XXXXXXXX").decode().strip())
        ensure(re.fullmatch(r"/tmp/anchor-auth\.[A-Za-z0-9]{8}", str(self.root)), "Unexpected temp path")
        cleanup.callback(command, "sudo", "-u", "postgres", "rm", "-rf", "--", str(self.root), check=False)
        self.bin = sorted(Path("/usr/lib/postgresql").glob("*/bin/initdb"),
                          key=lambda p: int(p.parents[1].name))[-1].parent
        self.data = self.root / "pgdata"
        self.secret = secrets.token_hex(24)
        self.pg("initdb", "-D", str(self.data), "--auth-local=peer", "--auth-host=scram-sha-256",
                "--locale=C.UTF-8", "--encoding=UTF8")
        self.pg("pg_ctl", "-D", str(self.data), "-l", str(self.root / "server.log"),
                "-o", f"-k {self.root} -p {port} -h {HOST}", "-w", "start")
        self.running = True
        cleanup.callback(self.stop)
        self.sql(ROLE_DDL % self.secret, db="postgres")

    def pg(self, program, *args, data=None):
        return command("sudo", "-u", "postgres", str(self.bin / program), *args, data=data)

    def stop(self):
        if self.running:
            self.pg("pg_ctl", "-D", str(self.data), "-m", "fast", "-w", "stop")
            self.running = False

    def connect(self, db):
        return ("-h", str(self.root), "-p", str(self.port), "-U", "postgres", "-d", db)

    def sql(self, text, db=DATABASE):
        return self.pg("psql", *self.connect(db), "-XqAt", "-v", "ON_ERROR_STOP=1",
                       "-v", "VERBOSITY=verbose", data=text.encode()).decode().strip()

    def dump(self):
        archive = self.pg("pg_dump", *self.connect(DATABASE), "--format=custom")
        ensure(archive.startswith(b"PGDMP"), "Missing PostgreSQL archive")
        return archive

    def restore(self, archive, checksum):
        ensure(sha256(archive).digest() == checksum, "Archive digest mismatch")
        ensure(self.sql("SELECT to_regclass('auth.users') IS NULL AND to_regclass('public.orders') IS NULL") == "t",
               "Restore destination already populated")
        self.pg("pg_restore", *self.connect(DATABASE), "--exit-on-error", "--single-transaction",
                data=archive)

    def evidence(self):
        # Compare all rows in these schemas as multisets. No hashes, identifiers,
        # passwords, links or row payloads are written to the evidence file.
        table_names = self.sql("""
        SELECT format('%I.%I', schemaname, tablename) FROM pg_tables
        WHERE schemaname IN ('auth','coronation122b','public') ORDER BY 1
        """).splitlines()
        ensure({'auth.users', 'auth.identities', 'public.orders', 'coronation122b.claims'}
               <= set(table_names), "Expected tables missing")
        queries = [f"""SELECT '{name}', count(*), encode(sha256(convert_to(coalesce(
          string_agg(to_jsonb(r)::text,E'\\n' ORDER BY to_jsonb(r)::text),''),'UTF8')),'hex')
          FROM {name} AS r""" for name in table_names]
        rows = self.sql(" UNION ALL ".join(queries) + " ORDER BY 1")
        acl = self.sql("""
        SELECT n.nspname,c.relname,r.rolname,c.relrowsecurity,c.relforcerowsecurity,
          coalesce((SELECT string_agg(entry::text,',' ORDER BY entry::text)
                    FROM unnest(c.relacl) AS entry),'') AS grants
        FROM pg_class c JOIN pg_namespace n ON c.relnamespace=n.oid
        JOIN pg_roles r ON c.relowner=r.oid
        WHERE n.nspname IN ('auth','coronation122b','public') AND c.relkind IN ('r','S','v')
        ORDER BY 1,2;
        SELECT schemaname,tablename,policyname,cmd,qual,with_check FROM pg_policies
        WHERE schemaname IN ('auth','coronation122b','public') ORDER BY 1,2,3;
        SELECT n.nspname,p.proname,r.rolname,p.prosecdef,p.prosrc,
          coalesce((SELECT string_agg(entry::text,',' ORDER BY entry::text)
                    FROM unnest(p.proacl) AS entry),'')
        FROM pg_proc p JOIN pg_namespace n ON p.pronamespace=n.oid
        JOIN pg_roles r ON p.proowner=r.oid
        WHERE n.nspname IN ('auth','coronation122b','public')
        ORDER BY 1,2,pg_get_function_identity_arguments(p.oid);
        """)
        return len(table_names), rows, acl


def http(path, body=None, token=None, expect=(200,), redirect=False):
    ensure(path.startswith("/") and not path.startswith("//"), "Unexpected Auth route")
    headers = {"Content-Type": "application/json", "X-Supabase-Api-Version": "2024-01-01",
               "Accept": "text/html" if redirect else "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    conn = HTTPConnection(HOST, 9999, timeout=8)
    try:
        conn.request("GET" if body is None else "POST", path,
                     body=None if body is None else json.dumps(body), headers=headers)
        res = conn.getresponse()
        content = res.read()
        ensure(res.status in expect, f"Unexpected loopback Auth response {res.status}")
        if redirect:
            return res.getheader("location") or ""
        if res.status < 300 and content:
            return json.loads(content)
    finally:
        conn.close()


def stop_auth(name):
    command("docker", "rm", "-f", name, check=False)


def start_auth(cluster, cleanup):
    name = "anchor-auth-" + secrets.token_hex(4)
    env = {
        "GOTRUE_API_HOST": HOST, "GOTRUE_API_PORT": "9999", "API_EXTERNAL_URL": ORIGIN,
        "GOTRUE_DB_DRIVER": "postgres", "GOTRUE_DB_NAMESPACE": "auth",
        "GOTRUE_DB_DATABASE_URL": f"postgres://fixture_auth:{cluster.secret}@{HOST}:{cluster.port}/{DATABASE}?sslmode=disable",
        "GOTRUE_JWT_SECRET": secrets.token_hex(48), "GOTRUE_JWT_AUD": "authenticated",
        "GOTRUE_JWT_DEFAULT_GROUP_NAME": "authenticated", "GOTRUE_JWT_EXP": "3600",
        "GOTRUE_SITE_URL": ACCOUNT, "GOTRUE_URI_ALLOW_LIST": ACCOUNT,
        "GOTRUE_EXTERNAL_EMAIL_ENABLED": "true", "GOTRUE_DISABLE_SIGNUP": "false",
        "GOTRUE_MAILER_AUTOCONFIRM": "false", "GOTRUE_SMTP_ADMIN_EMAIL": LOCAL_MAIL,
        "GOTRUE_SMTP_HOST": HOST, "GOTRUE_SMTP_PORT": "2525", "GOTRUE_SMTP_SENDER_NAME": "Test",
        "GOTRUE_MAILER_URLPATHS_CONFIRMATION": "/verify", "GOTRUE_RATE_LIMIT_EMAIL_SENT": "10",
    }
    cleanup.callback(stop_auth, name)
    command("docker", "run", "-d", "--name", name, "--network", "host",
            "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--log-driver", "none",
            *(item for key in env for item in ("-e", key)), IMAGE, variables=env)
    for _ in range(35):
        try:
            http("/health")
            return name
        except (OSError, RuntimeError):
            time.sleep(1)
    raise RuntimeError("Local Auth startup timeout")


def enroll(directory, local):
    credentials = {"email": local + "@example.test", "password": secrets.token_hex(20) + "Zx4!"}
    account = http("/signup", credentials)
    ensure("access_token" not in account, "Unexpected automatic signup")
    owner = str(UUID(account["id"]))
    link = directory / local
    for _ in range(60):
        if link.exists():
            break
        time.sleep(.1)
    target = urlsplit(link.read_text())
    ensure((target.scheme, target.netloc, target.path) == ("http", "127.0.0.1:9999", "/verify"),
           "Confirmation route outside loopback")
    return credentials, owner, target.path + "?" + target.query


def confirm(target, owner):
    redirect = http(target, expect=(302, 303), redirect=True)
    ensure(redirect.startswith(ACCOUNT), "Unexpected confirmation destination")
    values = parse_qs(urlsplit(redirect).fragment)
    token = values["access_token"][0]
    ensure(http("/user", token=token)["id"] == owner, "Confirmation owner mismatch")


def login(credentials, owner):
    response = http("/token?grant_type=password", credentials)
    subject = http("/user", token=response["access_token"])
    ensure(subject["id"] == owner and subject["email"] == credentials["email"]
           and subject["role"] == "authenticated" and subject.get("email_confirmed_at"),
           "Incomplete authenticated identity")
    return response


def access_checks(cluster, a, b, pending):
    assignments = f"\\set operator '{a}'\n\\set ordinary '{b}'\n"
    cluster.sql(assignments + (HERE / "permissions.sql").read_text())
    decision = cluster.sql(f"""
      SET ROLE service_role;
      SELECT public.welcome_first_order_eligible('{a}'),public.welcome_first_order_eligible('{b}');
    """)
    ensure(decision == ("f|f" if pending else "f|t"), "Unexpected welcome eligibility")


def mailbox_start(directory, cleanup):
    proc = subprocess.Popen([sys.executable, "-I", str(MAILBOX)],
                            env={**LOCAL_ENV, "MAILBOX": str(directory)},
                            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    cleanup.callback(proc.wait, timeout=4)
    cleanup.callback(proc.terminate)
    ensure(b"mailbox ready" in proc.stdout.readline(), "Loopback mail startup failed")


def prepare(cluster):
    # Reuse only the fixture's dependency definitions. GoTrue itself created
    # auth.users and all its indexes, password records and email identities.
    ddl, sep, _ = (WELCOME / "fixture.sql").read_text().partition(r"\ir migration.sql")
    ensure(sep and ddl.count("CREATE SCHEMA auth;") == 1, "Fixture contract changed")
    ddl = "CREATE SCHEMA coronation122b;\n" + ddl[ddl.index("CREATE TABLE public.orders"):]
    cluster.sql(ddl + (WELCOME / "migration.sql").read_text() + "\n" + (HERE / "prepare.sql").read_text())


def main(directory):
    ensure(os.environ.get("GITHUB_ACTIONS") == "true" and
           os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted", "Isolated CI runner required")
    ensure(directory.parent == Path(os.environ["RUNNER_TEMP"]) and directory.name.startswith("anchor-identity."),
           "Expected private runner directory")
    result = {"scope": "synthetic-only", "auth_image": IMAGE, "milliseconds": {}}
    times = result["milliseconds"]
    with ExitStack() as cleanup:
        stage("create local identity source and loopback mail")
        mailbox_start(directory, cleanup)
        src = Cluster(55432, cleanup)
        src.sql("CREATE SCHEMA auth AUTHORIZATION fixture_auth; CREATE EXTENSION pgcrypto;")
        auth = start_auth(src, cleanup)
        stage("create two disposable email identities")
        customer, a, first = enroll(directory, "new")
        confirm(first, a)
        second, b, pending = enroll(directory, "other")
        ensure(a != b, "Expected two subjects")
        stage("verify source sign-in and explicit sign-out")
        old = login(customer, a)
        http("/logout?scope=global", {}, old["access_token"], expect=(200, 204))
        stop_auth(auth)
        stage("install existing welcome migration and verify permissions")
        prepare(src)
        access_checks(src, a, b, True)
        before = src.evidence()
        stage("archive database and stop the source")
        mark = time.monotonic()
        archive = src.dump()
        digest = sha256(archive).digest()
        times["dump"] = elapsed(mark)
        src.stop()
        stage("bootstrap a new cluster and reconstruct roles")
        cold = time.monotonic()
        target = Cluster(55433, cleanup)
        times["bootstrap"] = elapsed(cold)
        stage("reject altered archive before restore")
        try:
            target.restore(archive[:-1], digest)
        except RuntimeError as exc:
            ensure(str(exc) == "Archive digest mismatch", "Invalid archive control")
        else:
            raise RuntimeError("Accepted truncated archive")
        stage("restore schema, data, owner and grants in one transaction")
        mark = time.monotonic()
        target.restore(archive, digest)
        times["pg_restore"] = elapsed(mark)
        del archive
        stage("compare all application and auth rows and permission evidence")
        recovered = target.evidence()
        ensure(before[0] == recovered[0], "Table inventory changed")
        ensure(before[1] == recovered[1], "Records changed across restore")
        ensure(before[2] == recovered[2], "Ownership or permission drift")
        access_checks(target, a, b, True)
        stage("restart Auth with new database credentials and new JWT signer")
        mark = time.monotonic()
        start_auth(target, cleanup)
        times["auth_startup"] = elapsed(mark)
        stage("reject stale access, revoked refresh and unconfirmed sign-in")
        rejected = (400, 401, 403, 422)
        http("/user", token=old["access_token"], expect=rejected)
        http("/token?grant_type=refresh_token", {"refresh_token": old["refresh_token"]}, expect=rejected)
        http("/token?grant_type=password", second, expect=rejected)
        stage("restore existing sign-in and continue pending confirmation")
        restored = login(customer, a)
        times["cold_to_verified_login"] = elapsed(cold)
        current = http("/token?grant_type=refresh_token", {"refresh_token": restored["refresh_token"]})
        ensure(http("/user", token=current["access_token"])["id"] == a, "Refreshed user mismatch")
        confirm(pending, b)
        login(second, b)
        access_checks(target, a, b, False)
        times["cold_to_all_checks"] = elapsed(cold)
        result.update({"result": "passed", "fresh_clusters": 2, "accounts": 2,
                       "compared_tables": before[0],
                       "checks": ["truncated_archive_rejected", "equal_rows_owners_and_grants",
                                  "previous_user_login", "original_subjects_preserved",
                                  "old_signer_access_denied", "previously_signed_out_refresh_denied",
                                  "unverified_login_denied", "pending_mail_confirmation",
                                  "new_refresh_accepted", "fixture_owner_rls", "admin_report_totals",
                                  "anonymous_and_ordinary_denials", "service_only_eligibility",
                                  "duplicate_claim_denied"]})
    proof = Path("proof")
    proof.mkdir(exist_ok=True)
    (proof / "identity.json").write_text(json.dumps(result, indent=2) + "\n")
    print("PASS Auth recovery", json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    try:
        main(Path(sys.argv[1]))
    except Exception as error:
        # Never emit raw HTTP data, SQL payloads, mailbox links or environment values.
        line = error.__traceback__
        while line.tb_next:
            line = line.tb_next
        print("FAIL identity", PHASE, type(error).__name__, line.tb_lineno,
              str(error) if isinstance(error, RuntimeError) else "", file=sys.stderr)
        sys.exit(1)
