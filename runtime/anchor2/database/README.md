# Isolated commercial database recovery

The database job starts from the SQL fixtures already used by the repository. Run `bash runtime/anchor2/database/run.sh` at the checkout root in its own Ubuntu 24.04 GitHub-hosted job. Use a checkout with credentials disabled and read-only repository access. No secrets, database service, shared cluster, provider connection or input archive is required.

The runner creates an empty network namespace, drops privileges, clears inherited connection settings and uses a private temporary directory. Only a local Unix socket is available. Both clusters use checksummed storage and reject TCP connections. Nothing registers a scheduler. Names such as “production” inside existing tests represent synthetic seller scenarios.

## What is recovered

1. The commerce fixture covers marketplace orders, a partial refund, estimated contribution and advertising fees, packaging reservations, purchase receipts, counted stock, stock holds and incomplete acquisition evidence. The ETERNITY fixture ends with a deliberate mismatch. The test confirms that the stock read flags it, then rolls back a temporary repair after checking the resulting available and costed units.
2. The manufacturing fixture checks two recorded builds. It replays the original requests after recovery and verifies that movements and valuation remain unchanged. It also tests anonymous denial, membership and authenticated stock checks.
3. The HORIZON fixture recovers orders, financial revisions, refund evidence, privacy events and job state. The SENTINEL test rechecks protected adjustments, pending evidence and replay inside a rolled-back transaction.

The separate databases preserve the original test suites’ different schema versions and stubs. They are synthetic slices of the application. They do not demonstrate a complete Supabase project backup, production data freshness, identity-provider recovery or a provider-side restoration time.

## Acceptance and interpretation

The job dumps each database in PostgreSQL custom format, records the three required non-login roles and stops the source cluster. A damaged copy of one archive must be refused. It starts a different PostgreSQL cluster and restores each archive in one transaction with owners and grants. All table rows are compared in canonical order, including duplicates. The comparison also includes sequence positions, schema and relation grants, columns, routines and their grants, constraints, indexes, user triggers, policies and role flags. An uncommitted one-penny change must cause a mismatch with unchanged row counts. Replaying the business checks must leave the same inventory and ledger.

Only the aggregate `proof/database.json` is retained. Timings use a monotonic clock. `restore_ms` includes role creation, archive verification, database creation and replay. `provision_to_verified_ms` also includes starting the destination and exercising the checks. It excludes source preparation and backup creation. Never extrapolate these measurements to the live service.

On failure, keep production and automations unchanged. Locate the failed phase, inspect the pinned fixture and recovery source for that phase and rerun on a fresh disposable host. Do not change fixture expectations to accept missing data. No recovery step in this test writes to the production service.
