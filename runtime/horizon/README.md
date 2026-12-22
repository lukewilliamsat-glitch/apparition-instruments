# HORIZON | Financial reconciliation

The deployed MASTERCRAFT site remains unchanged. This database release addresses a repeatable failure where a nine-second caller deadline elapsed before the financial writer returned. The writer committed two different revisions in each of three successive jobs. The worker saw three temporary failures and correctly invoked the safety stop. Never replay those jobs by hand.

## Changes

- Index the exact predicate for incomplete pending privacy identities. Maintain it as part of the notice transaction. Keep all identity overlaps and matched orders blocked regardless of notice outcome. Limit the planner setting to the two lookup functions. Index the existing finance reference and job receipt filters.
- After acquiring the same job lock as the writer, a temporary transport failure can only be acknowledged for an active, authorised, unexpired financial job with one exact completed receipt. Each claimed save must have the deterministic request ID, current record, matching revision, actor, basis, committed response and document. A zero-work receipt must have zero corresponding revisions. Acknowledgements are audited individually. Refunds, partial results, conflicts, rate limits and actual failures keep their original paths.
- Keep the existing provider, payment, dispatch, order, packaging and stock writers. Preserve the two-record bound, five-minute settings, timeouts, privacy gate and normal repeated-failure stop. No order-specific constants or automatic re-enable.
- The [eBay Fulfillment schema](https://developer.ebay.com/api-docs/master/sell/fulfillment/openapi/3/sell_fulfillment_v1_oas3.json) describes soldViaAdCampaign as present only when true. Missing promotion data cannot authorise a zero. Signed fee debits and previously reviewed report evidence keep their individual provenance.

## Verification and activation

1. CI verifies the previous static archive and manifest, command journeys, prior VANGUARD suites and disposable PostgreSQL tests. The new suite uses the real plans, verification, job and bounded reconciliation functions with isolated fixture storage for the financial save and unrelated dependencies. It exercises 26,000 notices and 100 synthetic order records in horizon_ci. Timings are regression budgets, not live latency measurements.
2. Require both original owner reviews and successful source and Pages readback. Keep the existing release and migration separate. Only migration.sql is deployable, in one transaction with the reviewed digest. It checks the deployed definitions before and after installation. A changed baseline or failed lock aborts the transaction.
3. Compare privacy scope, calculator output, financial writer status and historical revision counts. Confirm that no stock, fulfilment or automation setting changed. Re-enable only Financial reconciliation through its existing authorised settings path after explicit owner permission and successful checks. Observe subsequent scheduled runs for timings, signed evidence, canonical receipts, audit history, absence of duplicate charges and genuine stops. If required, pause via settings and apply rollback.sql atomically after checking the current definitions. Retain all commercial records, audit events and revisions.

Fixture and regression SQL are only for the disposable CI database. No user identifiers, order references, seller data or secrets belong in the repository.
