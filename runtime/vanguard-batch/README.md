# VANGUARD — bounded reconciliation follow-up

The original protected VANGUARD release published successfully; its exact
private evidence migration and jobs v43 are live. Production's first
reconciliation confirmed a statement timeout with no committed revisions.
The eight initial corrections exceeded the existing bounded transaction.

This follow-up changes only the two planning functions. The special planner
stops internally after one actionable record in a scheduled batch (Postgres
materialises a set-returning function, so a caller LIMIT alone is insufficient).
An ordinary batch emits at most two financial revisions. The original
per-order recheck remains intact. Completed special records are filtered
before planning, but late signed debits remain eligible. No timeouts, leases,
owner authorisations, stock, provider calls, historical evidence, refunds,
cron schedules or static pages are modified. Partial backlog progress is
safe and deliberately spread over natural five-minute cycles.

Both existing protected gates remain required. CI reruns the complete prior
VANGUARD fixtures and checks successive single-record correction batches,
targeted revalidation, normal signed debits, no duplicate mutations, unchanged
postage and late evidence. On successful protected approval, recheck the two
live function fingerprints; apply the exact reviewed migration once. Observe
natural scheduler history and the eight financial revisions, keeping any
unknown costs unresolved. No profit or financial completeness claim is made
until real records are verified. The previous Pages deployment remains live.
