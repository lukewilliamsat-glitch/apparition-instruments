# NEXUS • SENTINEL II

## Scope

This release uses the existing production import job, signed-in seller, order read and lease. New sales keep priority. If an import pass has no new candidates, the worker checks its recent seven-day response for fulfilled orders and exceptions. A missing paid sale is raised after ten minutes, immediately if fulfilment has already started. Review the historical stock treatment in Marketplace before importing. The stock comparison uses the last provider readings in the existing activity feed.

Only the scheduled worker changes. The interactive endpoint, access settings, provider permissions, checkout and public assets stay as they are. There are no new public tables or customer communications.

- Two matching eBay observations are required for an update. At most ten exact reads share one request. Rotation prevents a persistent conflict blocking later candidates. An incomplete response raises a coverage issue. A new order takes priority over these reads. The coverage receipt is separate from the import success indicator.
- A current authorised lease, privacy clearance, seller identity and local checks are required at commit. The original lines, quantities including pack multipliers, prices, allocation, finance basis, absence of packing and other eligibility checks must match. Only an already paid, allocated pending eBay order may become dispatched. The observation and status history are recorded atomically. The time in history is the observation time. No shipping time, tracking or packaging cost is inferred.
- The status update has no fulfilment submission, financial write, inventory change, customer email or notification insertion. A different, incomplete or actively packed order needs review. Any unchanged older exceptions stay visible until resolved. Ageing beyond seven days does not close an exception.
- A successful import may bring forward an existing stock job when the only recorded hold is unimported sales. The scheduler retains all other authority, readiness, intent and retry checks and performs the regular provider comparison. No reset of failure counters. Other failures keep their backoff.
- The new dashboard requires no additional request on load. A stale or missing receipt is visible. Opening an exception compares recent orders without selecting them. Confirming a historical import requires explicit stock treatment. Select the correct date range manually for older sales.

## Protected release

1. Require the owner approval for this specific workflow run. Check the approved commit, the Pages publication, privacy check and exact parent. Use the workflow summary for the two backend file digests and overlay manifest. The Pages publisher has no Supabase deployment authority.
2. Before activating the backend, recheck the live schema, importer authority, privacy eligibility, existing stock trigger, latest job activity, unconfirmed provider intents and both read-only assurance queries. Check that the parent of the scheduled worker is still the verified version 41. Stop on drift. Keep a private copy of its source for rollback.
3. Install only the reviewed `runtime/relay/migration.sql` transactionally via Supabase. Verify its service-only execution grants. Build the overlay with `node runtime/relay/worker.mjs <private-copy-directory>`. Verify `worker.json`, preserve every other deployed source file and the existing entry point and authentication configuration, then deploy only the scheduled worker. Do not include tests in the deployed files.
4. Verify the deployed file digests. Check at least two eligible cycles, the latest fulfilment receipt and history, outstanding exceptions, provider intent counts, pack queue, finance basis and stock. Compare the read-only output of `runtime/sentinel/assurance.sql` and `runtime/relay/assurance.sql`. A shipping label alone is never sufficient evidence of fulfilment. Later or excluded orders still require review.
5. To roll back, restore the captured worker and confirm its identity before applying `rollback.sql`. Restore the previous verified Pages release if necessary. Keep every existing audit entry and review any committed transitions individually. Never replay a sale or send a parcel to test a release.

## Rehearsal

The release workflow verifies the exact parent and uses synthetic identities, inventory and orders. It runs the SQL fixtures, rollback and reinstallation only against a throwaway database. Tests cover provider evidence changes, denied access, failed imports, repeated receipts, mismatched units, conflicts, financial evidence, selected-order review, historical stock choice, narrow mobile layouts, checkout and shared storefront journeys.
