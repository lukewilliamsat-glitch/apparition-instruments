"""Race real checkout transactions in the disposable local PostgreSQL fixture."""
import re
import subprocess
import sys
import time

database = sys.argv[1]
if not re.fullmatch('herald3_offer_ci_[0-9]+', database):
    raise SystemExit("Expected a disposable database")
cmd = ["sudo", "-u", "postgres", "psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-d", database]


def scalar(sql):
    return subprocess.check_output(cmd + ["-c", sql], text=True, timeout=10).strip()


def check(condition, message):
    if not condition:
        raise RuntimeError(message)


def race(other):
    # Keep an uncommitted discounted reservation visible only to its own session.
    # Prove the second transaction really blocked before releasing the first one.
    with subprocess.Popen(cmd, text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE) as first:
        first.stdin.write("""
          SET statement_timeout='15s';
          SET idle_in_transaction_session_timeout='20s';
          BEGIN;
          SELECT fixture.buy(fixture.request(8),
             extract(epoch FROM now())::bigint+3600)->>'totalPence';
          SET LOCAL application_name='herald3_ready';
        """ + "\n")
        first.stdin.flush()
        end = time.monotonic() + 8
        while True:
            pid = scalar("""
              SELECT pid FROM pg_stat_activity WHERE datname=current_database()
               AND state='idle in transaction' AND application_name='herald3_ready'
            """)
            if pid.isnumeric():
                break
            check(first.poll() is None and time.monotonic() < end, 'First checkout failed')
            time.sleep(0.05)
        sql = f"""
            SET statement_timeout='15s';
            SELECT fixture.block({other},'Welcome code is not available for this customer');
        """
        with subprocess.Popen(cmd + ["-c", sql], text=True) as second:
            try:
                end = time.monotonic() + 8
                while True:
                    waiting = scalar(f"""
                      SELECT EXISTS(SELECT FROM pg_stat_activity
                         WHERE datname=current_database() AND {pid}=ANY(pg_blocking_pids(pid)))
                    """)
                    if waiting == 't':
                        break
                    check(second.poll() is None and time.monotonic() < end, 'No competing transaction observed')
                    time.sleep(0.05)
            finally:
                total, _ = first.communicate("COMMIT;\n", timeout=5)
            check(first.returncode == 0 and total.strip() == '558', 'Commit or checkout total failed')
            check(second.wait(timeout=18) == 0, 'Second checkout was not denied')
    counts = scalar("""
      SELECT count(*), count(c.order_id), count(h.order_id)
      FROM public.orders o LEFT JOIN coronation122b.claims c ON c.order_id=o.id
      LEFT JOIN dominion79.holds h ON h.order_id=o.id
      WHERE o.owner_user_id IN (fixture.person(8),fixture.person(9)) AND o.payment_status='unpaid'
        AND (h.state IS NULL OR h.state='held')
    """)
    check(counts == '1|1|1', 'Concurrent checkout left additional orders, claims or reservations')
    scalar("""
      UPDATE dominion79.holds h SET state='released' FROM public.orders o
      WHERE o.id=h.order_id AND h.state='held' AND o.owner_user_id=fixture.person(8)
    """)


race(8)
race(9)
print("PASS competing checkouts for the same account and a recreated account with the same email")
