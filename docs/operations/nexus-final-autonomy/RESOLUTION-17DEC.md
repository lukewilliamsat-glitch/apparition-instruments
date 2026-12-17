# Consolidated production reconciliation

The stock-count repair is already applied. Do not execute the audit script again. It is retained as evidence.

The historical refund SQL is a candidate for protected release, not a production migration instruction. The two cases use one confirmed provider refund each; a blank UNKNOWN placeholder in each provider array has neither ID nor amount. Net marketplace fee credits are already reflected in the financial document. The candidate leaves those amounts unchanged, validates the revised document and journals the correction atomically, with no payment API call. The authenticated Admin membership check is mandatory.

Rollback-only test: install candidate routines in a single transaction, assert two candidate rows and total 303 minor units, assert unauthenticated mutation fails with 42501, rollback. Production readback found no candidate functions. This does not establish an authenticated write acceptance.

Before actual publication, inspect protected deployment requirements, validate authenticated preview/apply/replay behavior in fixtures and integrate the action in a genuine Admin workflow. Re-read provider evidence if the basis changes. Do not use this procedure as a generic refund importer. Complete the separate privacy, stock allocation and transport prerequisites before activating scheduled writers.

No privacy cases closed. No external emails or exports modified. No shipment or listing updates.
