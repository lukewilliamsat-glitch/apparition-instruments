# NEXUS B1 · Financial Core · 14 December 2026

## Engineering register and decisions

Independent review only. No production installation. The temporary feature freeze remains. Scope follows [Luke's B1 authorisation](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/nexus-a/docs/architecture/nexus-a/AUTHORISATION-NEXUS-B1.md) and the linked A1 and A2 inventories. No subsequent engine started.

1. Read main CURRENT-STATE, A1/A2 reports, relation, access, SQL and Edge metadata. Reused structural scan 49292554088 / 16753985814. Recorded Pages ca8ad19e-ed1f-4fbe-9944-25e0f15f29c1, source a50f0facf2585ce95ea11bb1a4e8239e208d97d1, package 16745166879, last migration 20261214112258. No new production acceptance claimed.
2. Created engineering/nexus-b1-financial-core directly from bdd661be631e0d830743cf9e8d8cbe1f22f0ac85. Initial checkpoint 60e21e77866bac3312fd8f9ecd165515aaaf9601. Downloaded the exact B2 archive 16751805994, verified SHA-256 74753b36294b47d044fa41c4eb37268765c52a873cf253903ca0e4b7e2e2d533, inspected its overlay, eligibility, consumer modules and billing fallback. Kept B2 unpublished and separate. No blind rebuild of an obsolete dist tree.
3. Read function definitions and column metadata through read-only catalog queries. No production business rows copied. Legacy evidence catches acquisition exceptions and substitutes empty arrays. New projection uses existing underlying sources directly and reports failure. SQL contract revision nexus-b1.1. Initial source e8bbdab07a6f5a34e788a3e9af383d5f4e2f5b78, [first native run](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49309467311). Fixed a variable ambiguity during embedded database rehearsal. First local Chromium harness hit an unrelated catalogue import. Removed that dependency from the fixture and blocked remote HTTPS. Only the local fixture endpoint receives browser RPCs.
4. Extended checks through the actual saved-record RPC and audit history. Found Reload stayed disabled after a committed save when the prior view was disposed. Release the busy state after evidence settles without dropping the stale-basis lock. Corrected JSON null handling for missing advertising. Kept read-derived lines and packing out of explicit fee edits, reduced response contents, moved transaction totals and display discount to SQL, added a second PostgreSQL session and direct RLS exercise. Final results below.

## Code and contract

All paths below are relative to runtime/nexus-b1. The workflow .github/workflows/nexus-b1.yml runs only on this isolated branch, with read-only contents/actions access, disposable PostgreSQL 17 and no deployment or seller credentials. It verifies both B2 checksums and byte equality of eligibility.sql, rebuilds candidate.sql and rejects generator drift. The artifact is for inspection only. Never install fixture.sql, fixture/* or seed.sql outside a disposable test database.

* build.py instruments the exact pinned command63_finance_validate source (fixture/validate.sql SHA-256 54a6efc633ac28fc2add466ec122d6b4908da8119757df8e17565c93670c955f). It retains identity, category, amount, currency, provenance, discount and snapshot checks and exposes intermediate values from the same arithmetic. No dynamic SQL generation on a request. The original validator still owns writes. Pin and diff again on changes to that validator or its helpers before cutover. There is no new balance or ledger table.
* core.sql and generated candidate.sql add private eclipse_finance.nexus_b1_calc and nexus_b1_row plus public.command63_financial_nexus. Only authenticated callers can execute the public facade. It first requires command63_finance_actor membership. Internal execution revoked for app roles, fixed search paths, stable reads, eight-second statement timeout setting plus bounded client requests. No grants to tables or changes to existing RPCs. B2 eligibility.sql is a separate prerequisite replacing watchtower_b_test_orders only. Preserve the existing archive, dependency and deletion controls.
* Supply p_order_ids (1–100 distinct UUIDs, Orders requests 50), or p_from and p_to for a London period of at most 366 days / 500 paid or refunded orders. Up to 4 MiB of projected records, fail on excess. One stable query snapshot includes all relevant report evidence, groups and an existing omniscience74_orders page. The report carries omniscience92_scope revision to compare against the original saved ledger. Use p_expected with scopeRevision for subsequent pages or detail rechecks. SHA-256 fingerprints include the source documents, identities, costs, classification and basis, excluding observedAt. A changed scope raises 40001. No claims of incremental caching. Internal work scales with order count. The 500-row bound avoids unbounded current projections, verified reports retain their prior limits.
* overlay.py applies checked edits to the exact B2 static package. Modified files under admin/orders are index.html, app.mjs, summary-loader.mjs, financial-order.mjs, financial-record.mjs, finance-ui.mjs, profitability.mjs and new nexus.mjs. Under admin/omniscience they are index.html, entry.mjs and watchtower-repository.mjs (report.mjs). Under admin/marketplace they are index.html and workspace.mjs. backend/providers.mjs adds one exact RPC allowlist entry. No new browser calculation authority. Draft previews are explicitly local. Saved audit and verified ledger paths retain legacy V2 for compatibility, including the prior OMNISCIENCE Edge report. Failed current reads cannot silently substitute saved results.
* ECLIPSE retains its original history read and compares basis and revision with the projection. A scope check precedes manual save. The existing write RPC still owns request replay, revision conflicts, basis validation and recorded-cost locks. This preflight is not a new atomic cross-domain write lock. Display-only derived acquisition and packing do not flow through a fee edit. OVERSEER uses one projection per bounded batch. OMNISCIENCE shares the initial period request and checks the fingerprint again on page changes. MARKETPLACE adds a read-only contribution column beside existing local sync status. No provider writer changes.
* Exact physical traces, allocated historical batch values, saved manual values, matching frozen item hashes and restricted ordinary current estimates retain distinct sources. No ordinary current substitution for identified exact sets. Unknown weighted provenance remains estimated. Opening evidence lacks a reliable typed landed/material distinction. Treat affected unverified pools conservatively. Explicit raw-material descriptions stay estimated. Conflicts require review. QUARTERMASTER packed cost precedes historical packing, recorded postage precedes historical postage, independent of packing. A differing protected amount triggers review. No sale, receipt, stock adjustment or fulfilment event is generated.

## Policy comparison

| Area | Legacy rule and B1 treatment |
| --- | --- |
| Money and quantities | GBP integer pence. 1 GBP = 1,000,000 acquisition micro-units. Multiply unit micro by sold quantity then round once per line at 10,000 micro per penny. SQL numeric round and JS BigInt ratio use nearest, ties away from zero. Margin in integer basis points only on positive net revenue. |
| Discounts | Net unit prices and included discounts are informational. Before-discount lines reduce products once. Manual and percentage order discounts reduce the product basis. Existing additional revenue adjustments remain separate. |
| Gross / net | Actual payment precedes the expected breakdown. Gross includes pass-through. Seller-net adds it for comparison. Missing pass-through with matching gross gives a labelled estimate. Unknown pass-through otherwise blocks net. Seller tax affects contribution, not settlement. Unreviewed tax is provisional. |
| Fees | Actual beats fixed/percentage. Explicit bases products, seller gross or custom. Credits subtract once. Duplicate references, combined coverage with an extra charge, malformed reversals and invalid identity fail validation. Incomplete coverage cannot imply zero. Absent optional other expense retains V2 semantics. |
| Refund / returns | Refunds reduce revenue once. Return credit reduces acquisition once and cannot exceed known cost. Unknown adjustments block revenue. Canonical payment/refund disagreement requires review. |
| Settlement | Seller revenue less fees plus statement-only adjustments. A mismatch suppresses profit instead of exposing the numerical result legacy JS still carries with an unreconciled status. |
| Completeness | Partial arithmetic is shown only when revenue is available. Never add it to profit. Complete estimated and confirmed sums are distinct, grouped by currency. No covered orders yields null. Explicit eBay advertising evidence or combined coverage is required even when an old feesComplete flag is true. |
| Performance vs cash | Exclude classified tests only from current commercial groups. Cash, saved history, refunds and archived genuine orders remain. Website and Direct eligibility are subject to Marketplace and buyer link vetoes. |

## Provider and review boundary

The first hosted job read the official [eBay Finances OpenAPI](https://developer.ebay.com/api-docs/sell/finances/openapi/3/sell_finances_v1_oas3.json) without seller access. The documentation step records the billing endpoint's single orderId filter, braced identifier syntax and separate transactionDate filter with a 120-day start boundary. Transaction date queries have different limits. The existing B2 GET path and orderId:{reference} convention are retained for investigation. fees.mjs consumes already signed seller-scoped pages via an injected adapter, requires exact identifiers, stable totals, bounded pagination and consistent debit/credit evidence. It is a review helper only, not installed into Marketplace Edge. A missing page, empty response, conflicting identity or ambiguous duplicate cannot establish zero. No fresh signed query, provider reconciliation or backfill occurred. Validate actual response shape, offset, total, fee codes, credit relationships, fees previously included in transactions and signature acceptance before any recovery. Keep the initial eight missing categories and 27 unattributed charges independent.

## Independent comparison and recovery

1. Wizard should verify source, archive SHA-256, inner manifest and unchanged baseline. Compare the pinned validator, permissions and domain signatures against the authoritative migration before any installation. Use a restricted isolated comparison environment for the candidate. Do not install it in production for this review.
2. At a separately authorised read-only comparison point, enumerate all eligible orders on one consistent snapshot with a real authorised actor. Refresh counts rather than assuming 66. Use existing saved reads and evidence, compare candidate and previous views per UUID, basis and revision. Capture redacted discrepancies by cause including acquisition provenance, paid/refund state, estimated packing, exceptions, archive and tests. Compare card, list, commercial totals and all-order cash by currency, reject changed scopes, and reconcile all 38 observed gap candidates individually. No automatic repair.
3. Independently verify signed provider attribution, negative access, actual PostgREST, full authenticated screens, production-shaped exact traces, opening provenance and known historical exceptions. Owner acceptance and a new protected cutover decision are outstanding. ANCHOR and workbook reconciliation remain with Wizard.
4. Nothing to roll back in production. Preserve Pages ca8ad19e-ed1f-4fbe-9944-25e0f15f29c1 and B1 artifact 16745166879, B2 archive and Edge v21. Discard the fixture after use. For a separately approved future rollback restore the accepted static artifact first, restore B1 classification function from runtime/watchtower-b/test-orders.sql if replaced, then revoke the new facade and remove only its exact signature followed by the two private helpers after dependency review. Never cascade or rewrite historical evidence.

## Sealed handover

[Sealed review candidate](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49310322660/artifacts/16763138008) · [isolated acceptance](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49310322660) · [engineering log and review plan](REVIEW.md).

Branch `engineering/nexus-b1-financial-core`, source `eac9603f16b908fa5567418a23285d2703beeda0`. Artifact 16763138008, SHA-256 `b3dd8b794926b28693e96bd4549620d6ebcf11c25cca8401ba07905a5a6c1871`. Unpublished. PostgreSQL 17 and Chromium transport fixture passed. One backend effective projection for Orders, ECLIPSE, OMNISCIENCE and Marketplace contribution preview. Replayed 38 synthetic gaps. AI-010051 returned 145p estimated or 155p partial without packing. 260-order fixture report 190 ms. No production migration or deployment, no stock, provider or financial edits. Recovery remains the accepted B1 hotfix and held B2 package. Discard isolated database after use.

Next action is independent Wizard V5 review against [the authorisation](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/nexus-a/docs/architecture/nexus-a/AUTHORISATION-NEXUS-B1.md). Full live comparison, signed fee validation, provenance review, owner acceptance and any cutover remain open. Eight missing fee categories and 27 unattributed charges remain separate. Freeze active. ANCHOR and workbook reconciliation remain with Wizard.

[Native job and full logs](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49310322660/job/151725815422). Final archive downloaded independently. Outer SHA, inner SHA256SUMS, FILES.sha256 and a recursive comparison with the isolated build passed. GitHub reports retention to 14 March 2027. Source, fixtures and workflow retained in Git. Original sealed B2 dependency is required to regenerate this exact overlay.

```text
review.zip: OK
SOURCE: OK
nexus-static.zip: OK
candidate.sql: OK
eligibility.sql: OK
acceptance.txt: OK
FILES.sha256: OK
eac9603f16b908fa5567418a23285d2703beeda0
f8b6f3b6b5fe7a6986c8a23a8b270330bcdd2566d7326bb3bef45a23ebef36bf  SOURCE
ec8c36b6b7749236e2b6c2e28d9f960d0c09e8cc08e9cd6f620245a0e0290722  nexus-static.zip
29075c1c7baee6642356e07d265b5479e34bbc07a6633207108c18b1f8b93cec  candidate.sql
ec0fef7f49c243efbd8164f64d11d4f36e347b7b8ea815dd641e2a93624d36b5  eligibility.sql
572d318948c27841ed6e566ba15c5640310768140746b27844fc982f0ac006fd  acceptance.txt
d79ae7cb96bb454ed9e137a977fec81dcd40a062c3dd790ffede4d40e866ef59  FILES.sha256
Legacy validator + V2 JS + NEXUS 20 policy cases passed, conflict suppression intentional
1 orders 2 ms 5058 bytes
50 orders 51 ms 240960 bytes
100 orders 125 ms 475560 bytes
260 orders 190 ms 170319 bytes
Concurrent packing update hidden until commit, prior fingerprint rejected after commit
Real save/read, replay, stale revision, changed basis, packing race, separate confirmed/estimated, material only and zero controls passed
38 gaps, revision consistency, refunds, classification, archive, exact unit, conflicts, actor, bounds and grants passed
145 estimated db7d125220fdf9a838fd28e86f01376d83035f576204359d6f2e36200335e72f Orders, ECLIPSE, OMNISCIENCE, Marketplace preview, clean draft, 5 calls
155 partial 769798429004cff03078702ddb507c0f033b990527fbe1e15a09d8fb5b3f5a0e Orders, ECLIPSE, OMNISCIENCE, Marketplace preview, clean draft, 5 calls
Authenticated save, single audit revision, persisted reload OK
Explicit edit dirty, no browser exceptions or failed requests.
B2 exact billing identity, pagination, missing, zero, duplicate, debit/credit and failure fixtures passed. Provider access not exercised.
```

### Limits on what passed

The PostgreSQL fixture uses actual pinned definitions for the actor, basis, saved read, save, evidence locks, validator, average line logic and reporting page/scope. Domain tables are reduced shapes. Stored acquisition trace and pool responses are fixture adapters. Browser interaction exercises the Orders summary loader and cell, mounted ECLIPSE editor, actual OMNISCIENCE repository and Marketplace preview adapter via a loopback HTTP bridge to PostgreSQL with an isolated bearer and role. No real customer records, owner sessions, hosted Auth, PostgREST, Stripe or eBay traffic required. The browser harness renders projection results in an isolated shell. Full page navigation, unchanged verified report Edge aggregation and all real supplier allocation variants are outside that evidence. SQL fixture costs and the 38 gaps reproduce shapes and amounts, not actual recovered orders. Timings are single native fixture samples excluding the public network. See initial hosted run for public OpenAPI findings.

### Task register

| Item | Status |
| --- | --- |
| Contract, migration candidate, B2 reuse, four read adapters | Implemented on branch |
| Calculation parity, evidence precedence, permissions, bounded reads, concurrent edit, browser and audit regression | Passed within limits above |
| Independent package and access review, all-order comparison, signed provider evidence | Wizard pending |
| B2 fallback, historical repairs, stocktake and provenance reconciliation | Held |
| Production migration, deployment, owner acceptance, later engines | Outside B1 execution authority |

## Addendum A · Financial integrity

The Wizard’s independent review accepted the architecture in principle and reproduced four financial boundary defects. The original source, first seal and acceptance evidence remain in the preceding sections. The 14 December read-only review counted eight missing advertising categories and **28** unattributed charges. These are distinct populations. [Independent review](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/nexus-b1-independent-review/docs/architecture/nexus-b1/WIZARD-REVIEW.md)

| Finding | Correction |
| --- | --- |
| W1 · Transaction coverage | A charge must cover marketplace and advertising for eBay, payment for Website, and payment or marketplace for Direct. Supported combined charge evidence contributes once. Credits alone and legacy completeness flags cannot complete the fee basis. |
| W2 · Unreferenced zero | A zero requires a confirmed amount and a specific operator-supplied statement or receipt reference in the existing audited financial revision. The editor makes this reference a condition of saving a newly entered zero. Generic, inferred and incomplete provider zeros suppress complete contribution. Validation of sold-order results remains server-side in the projection. The existing write RPC and its permissions are retained. |
| W3 · Material-only cost | Keep the saved cost intact. The effective projection reports the material-only subtotal separately and marks full landed acquisition unknown. Partial contribution excludes that subtotal alongside unresolved landed costs. |
| W4 · Constituent provenance | A synthetic constituent digest identifies the allocation but cannot prove the original landed basis. The effective projection checks the sold BOM against opening evidence even when the trace is verified. If an affected BOM contains untyped opening evidence, landed acquisition remains unknown. This conservative rule can flag an otherwise costed allocation where overlapping opening stock cannot be ruled out from the available trace. |

The corrected branch runs the Wizard’s four unchanged tests and added controls for Website and Direct, combined charges, credits alone, supported manual zero, retained saved evidence and mixed versus clean constituent provenance. The fixture uses the actual `ironclad69.constituent_projection` definition to create the assembly trace digest. Chromium verifies that an unsupported zero blocks saving and a referenced zero goes through the existing audited save path. Real provider zero coverage and full hosted acceptance are still separate review items.

### Corrected seal

- Source `1e517a36470b132517cf55fba82142e3790fd235`, native PostgreSQL 17 and Chromium job `151733710242`. [Acceptance run](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49312544622)
- Artifact `16765600763`, archive SHA-256 `98313e83bfa23b4c6591faf1df3ff347187f8c7c157dbdc813624e3efa645837`. Download verified against the outer digest, inner manifest, source commit, byte-identical migration and eligibility files and all static files. [Archive](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49312544622/artifacts/16765600763)
- Wizard regression output recorded four passed. The package includes acceptance.txt with the W1 and W2 partial results, the W3 material-only result and the W4 unknown acquisition result. The original seal and logs are retained in the record above.

## Addendum B · 14 December 2026

[Operational Core register](../nexus-operational-core/REGISTER.md) records the isolated comparison, independent B2 and B3 seals, hosted dependencies and recovery. Original corrected seal preserved. Hand back to Wizard V5 for independent review. No production approval or publication.
