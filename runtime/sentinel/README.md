# NEXUS SENTINEL · commercial assurance

## Candidate for owner review

This release adds a shared six-operation health check to COMMAND Marketplace and repairs scheduler recovery. The database and Pages are separate targets. The protected production approval in the release workflow covers this commit's static package, scheduler migration and one narrowly scoped recovery. Publication by itself does not run SQL. Nothing in the verification jobs can enable a production operation.

## Finding and change

A queued import and a queued reconciliation expired before either worker began. The previous code stopped the writers even for an undelivered job. Import freshness also governs listing and dispatch. A successful cron tick only proves the tick ran. It does not establish worker success or the cause of delivery failure.

- The existing tick checks for one job every 30 seconds. Six five-minute operations now have ten possible start slots, with no overlapping active jobs. Success schedules from the actual start slot. Long-running work, holds and provider backoff can still delay a cycle.
- A never-started queued writer without activity or provider intent can retry under a new ID. The normal five-minute interval gives delays of five and ten minutes. A third expiry stops the writer. A running lease, ambiguous outcome, missing required receipt, lost authority or privacy hold still takes the safe path. Old callbacks cannot claim a replacement.
- Outbound work waits for a successful importer with zero failures inside 20 minutes. Existing independent provider checks, dispatch requirements, consent, scopes, worker and gateway are unchanged.
- Marketplace Overview and Settings distinguish configured operations from recent successes. They show the most recent check, the dependency on import, missing data, stops, retries, overdue jobs and failure counts. Refresh reads the existing admin endpoints. A successful poll is never proof of a shipment.
- The exact overlay changes only three Marketplace assets. The rest of UNITY, SPECTRE, the protected storefront, order calculations, payment code and inventory rules remain byte-identical.

## Verification and rollout

1. Review both CI jobs. They use an isolated PostgreSQL fixture with simulated cron and settings interfaces, commercial and worker regression suites, browser fixtures and two independent builds against the sealed UNITY parent. No live purchase, inventory change or dispatch is a test. Confirm the uploaded artifact digest, SOURCE and full file manifest. Review this commit's migration, resume and rollback digests.
2. Require protected owner review. Confirm the workflow succeeded on this commit, the live Pages ID changed from the expected parent, the admin files match and the prior deployment remains available. The privacy page needs the independent check for the existing edge email transformation.
3. Run assurance.sql under a read-only transaction. Keep all results private. Confirm the same scheduler, authority, worker, privacy eligibility, last reader receipts, open incident and absence of unresolved writes. If anything changed, re-evaluate before applying the candidate. An active worker must drain first.
4. Apply migration.sql through the production migration service as one transaction. Confirm the two routine fingerprints, unchanged access controls and active 30-second schedule. Verify actual tick success. Apply resume.sql in a separate, explicit transaction only for the two verified lease stops. The file rechecks its evidence under lock. Do not override a failed guard. The existing settings path records prior-authority recovery and preserves failure history until a real success. Already-enabled outbound jobs retain their independent permissions.
5. Re-run assurance.sql and inspect fresh job receipts through two cycles. Confirm each operation's new success, interval and failure count, actual listing readings, no pending provider intents, no duplicate imports, fees, allocations or dispatches, and no unexpected side effects. Check that each eligible financial plan was applied once. Leave partial or conflicting evidence open. For a real shipment, require the actual packed and tracked parcel and provider confirmation before claiming end-to-end dispatch success.

## Reading the checks

The active eBay scope excludes test and archived orders. Recent cost snapshots start on 18 December 2026. The unit-cost comparison is limited to simple equal-quantity single-component snapshots. Multi-component items require their existing allocation and BOM evidence. Historical intake flags do not justify replaying old stock deductions. Offer counts compare the latest saved provider readings to current physical availability divided by pack size, rounded down. Compare receipt time with later movements and review any mapping overrides before interpreting differences. A verified ad debit is not a net advertising total.

Keep unresolved acquisition evidence, unenrolled stock, historical postage and packaging, discount or missing-order cases, and privacy follow-up separate. Missing evidence is never a zero. A privacy eligibility result is not clearance of pending notifications or retained external records. Do not put buyer details, reports, sales figures or provider receipts in public logs.

## Recovery targets

- Pages parent deployment `c9d451e8-2e67-46a8-8e29-d7a180b201e8`, source `4c95fc94bbfd08fcb3dd5208b1b2453a15a92253`, artifact `17308986674`, SHA-256 `aab936ae88d9640f1d58d8422c29169e2505d3753e0eba8f8c617e88cad983f6`. Restore only if SENTINEL is still canonical and verify its source and routes.
- Database baseline `20261217160924`. In an incident pause affected operations through the normal authorised controls, let workers drain and inspect unresolved receipts. Apply rollback.sql transactionally only to the expected candidate. It restores the prior scheduler bodies and minute interval. Verify fingerprints, privileges, ticks and the intended enabled states separately. It does not reverse valid sales, fees, stock movements, provider writes or settings changes. Never replay ambiguous work. The isolated rollback rehearsal is not a full database backup restore.
