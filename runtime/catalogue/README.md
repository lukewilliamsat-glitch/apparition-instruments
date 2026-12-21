# COMMAND · Catalogue refinement and IRONCLAD VI

The release workflow extends the confirmed GRAND CONVERGENCE manifest. The catalogue is served from the original /admin/ workspace. Assembly management, exports, private sign-in and the COMMAND navigation remain available. The dashboard, scheduled jobs, public shop, API contracts of existing readers and acquisition rules have no new dependencies.

## Behaviour

- All rows are filtered and sorted before rendering. In the mixed view manufacturer and category are always the first keys. Pick a category in Configure sorting to edit just its levels. Per-category rules and grouping use browser storage only. Readiness flags missing maker, channels, price, copy and specifications. They never publish or suppress records.
- A single form holds all six tabs. Product and photo persistence uses the existing catalogue repository. Existing records use an optional metadata-only path, with a fresh comparison before the write. The current stock quantity, stock unit and legacy internal cost are omitted from those writes. Initial quantity uses the existing creation flow. Use Stock for an explicit physical count or adjustment. Use IRONCLAD for receipts, cost evidence and reconciliation.
- Specimen selection is independent of the search term. The selected option stays visible. Vault revisions, compatibility, verified exact-match rules and permissions remain authoritative. Unavailable reads cannot silently clear a link. When details and model are both changed, the two existing services commit separately. The editor checks the readback of each operation and stays open on partial failure. Retry a rejected link after resolving its cause. Reopen on a stale revision. The unchanged component is not created a second time. The preview is indicative. Artwork follows the shared illustration resolver.
- Delete opens a single confirmation for a component with zero physical stock and no protected references. Fully depleted, uncosted opening balances and manual corrections are retained in the private deletion log. Any model link is removed through the Vault service. The model itself is preserved. Confirmation rechecks the selected identity, stock, movements, links and model revision under lock. A failed check or refusal by the existing deletion service rolls back all changes. Orders, kits, receipts, cost evidence, measurements and other commercial links remain protected.

## Approval, activation and recovery

1. Check the protected workflow, including its isolated PostgreSQL test. Both environments retain their existing approval requirements. Publishing Pages does not alter the database.
2. After approval, apply delete.sql once through the Supabase migration channel as command_catalogue_direct_delete. It replaces the existing review function and adds a private journal with row level security. Installation changes no business rows. To inspect a component, omit p_confirm or supply null. Never send a confirmation as a probe.
3. Verify the production deployment, changed assets, anonymous denial and signed-in read-only review. Use the intercepted journeys and disposable database for writes.
4. For recovery restore Pages deployment 4e2e6102-26c2-4984-a8dd-83bd295d6ba5 and use the function definition from review.sql with CREATE OR REPLACE FUNCTION in place of CREATE FUNCTION. Keep the journal and all operator changes.

Reproduce locally from the verified 769-file static directory with python3 runtime/catalogue/build.py, sha256sum -c runtime/catalogue/files.sha256, node runtime/catalogue/test.mjs and CHROME set to Chromium for node runtime/catalogue/journey.cjs. The fixture and check SQL files are for disposable CI databases only.
