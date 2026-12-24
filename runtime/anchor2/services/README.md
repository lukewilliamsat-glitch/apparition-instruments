# ANCHOR II · Offline service recovery

The hosted Linux job requires the release checkout, the NEXUS worker baseline at `ac7af5b46120bfb1d8fb03969a9519ace9f23364` in `baseline/`, PostgreSQL and Node 22.20.0. Run `bash runtime/anchor2/services/run.sh`. A private network namespace, clean environment and disposable local PostgreSQL sockets isolate all tests. Only `proof/services.json` is retained.

- Build the scheduled worker with the NEXUS RELAY overlay order and its checked handler and watch hashes. Archive it alongside WELCOME checkout and the fixture tests. Delete the assembled tree, restore to a new path, compare every byte and run the restored suites.
- Six checkout identity probes and eight session paths cover claims, owner mismatch, expiry, totals, attachment and reuse. The marketplace suites exercise scheduled import, transport, fulfilment checks, batch progress and stock recovery through simulated providers.
- Run the original SENTINEL refusal, resume and rollback tests. Build another fixture with the release migration, suspend every mock schedule and disable all six marketplace operations. Dump and restore it on a different cluster. Compare state and privileges, verify zero claims, then replay the original lease tests inside a transaction and check that rollback preserved the disabled state.
- Count the expected slots in one simulated UTC day for marketplace every 30 seconds, email each minute and audit pruning at 03:30. Only the marketplace schedule uses the repository migration. The two other slots carry inert placeholder commands. The simulation interprets only these three cadences.

This checks recovered source behaviour under Node and a mocked scheduler. It exercises neither hosted Edge deployment nor the pg_cron engine. No real delivery, audit deletion, transaction, customer session or provider credential is needed. Timing describes these fixtures on this runner.
