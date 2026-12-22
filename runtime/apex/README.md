# APEX — Operational refinement

Extends the exact ASCENDANCY static seal. The previously approved
Cloudflare production deployment remains the recovery target until
both existing owner approvals and successful publication.

- Orders no longer load the current wiring-kit catalogue solely to read historical snapshots and static labels. The original pure validation and label exports are reused without catalogue I/O.
- Scope private Orders reads to their destination. Lists request the
  fields they display and page by a stable identity, including exact refund
  review evidence and pending/claimed notification eligibility. Detail and
  invoice reads request their individual order. Aftercare and creation do
  not request unrelated order collections.
- Refresh focus events are coalesced; explicit post-write refreshes
  supersede passive requests, stale responses cannot repaint the workspace,
  and passive reads do not replace dirty detail edits or open dialogs.
  Read failures remain visible until a verified refresh.
- Saved historical financial reporting explicitly reads the selected date
  and channel scope, up to 5,000 loaded identities, in batches of at most 50.
  Truncated responses are resolved with smaller batches; unavailable evidence
  is not assumed zero. OMNISCIENCE remains the current commercial report.
- No schema, database privilege, financial writer, checkout Edge, scheduled
  worker, eBay stock, shipping, email, or dispatch change. Security advisors
  are not automatically remediated by this static release; intentional
  catalogue projection and authentication policy are separate reviews.
- Tests use only isolated fixture data; do not create production orders
  or make provider calls. Run `python3 runtime/apex/build.py` once against
  the exact ASCENDANCY tree, then verify `runtime/apex/files.sha256`,
  run `node runtime/apex/read.test.mjs` and
  `node runtime/apex/journey.cjs` with Playwright/Chrome in the protected
  workflow. The recovered prior seal is the complete static rollback.
