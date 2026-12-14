# AUTHORISATION — NEXUS B1: THE FOUNDATION — FINANCIAL CORE

Date: 14 December 2026
Owner: Luke Williams
Engineering: Astra V9
Independent assurance: The Wizard V5
Status: prepared for owner submission to Astra; isolated implementation only. Production publication is NOT authorised.

## 1. Mandate

Establish the first authoritative backend business engine for Apparition. Implement one effective order-finance projection used by ECLIPSE, OVERSEER and OMNISCIENCE, with a compatible read contract for MARKETPLACE reconciliation. Consolidate evidence interpretation and arithmetic, rather than adding another browser-side resolver or financial ledger. One production PostgreSQL database already exists; preserve it and its canonical identifiers, histories and domain boundaries.

The feature freeze remains in force. Reliability, correctness, consistency and maintainability take precedence over new features or cosmetic changes.

## 2. Read these records first; reuse completed evidence

Repository: lukewilliamsat-glitch/apparition-instruments.
Start with main:CURRENT-STATE.md. Then engineering/nexus-a:docs/architecture/nexus-a/BLUEPRINT.md, ARCHITECTURE.md, production-inventory.json, critical-dependencies.json, remaining-edge-dependencies.json and access-and-write-paths.json.

Exact accepted production Pages: ca8ad19e-ed1f-4fbe-9944-25e0f15f29c1; application source a50f0facf2585ce95ea11bb1a4e8239e208d97d1; artifact 16745166879, SHA256 b990c532b82a4a4a7a8aaf981726040b794ebb75c6be81f57d004ee1a28ec4cc; protected publication 49278912033.
Structural inventory: run 49292554088, graph artifact 16753985814. Reproduce only if artifact unavailable or material baseline change; do not repeat discovery.
WATCHTOWER B2 bridge: source bdd661be631e0d830743cf9e8d8cbe1f22f0ac85, run 49288518270, artifact 16751805994, SHA256 74753b36294b47d044fa41c4eb37268765c52a873cf253903ca0e4b7e2e2d533. Accepted in isolation, unpublished. Preserve its eligibility/UI refinements and regression evidence. Inspect the exact candidate before reusing changes; do not assume its advertising fallback has live provider acceptance.

Live recorded backend baseline: checkout Edge v30, Stripe webhook v27, Marketplace Edge v21 (JWT enabled), Marketplace jobs v15, OMNISCIENCE report v12. Latest recorded migration 20261214112258 watchtower_b1_test_order_management. Confirm material baseline changes only; do not reopen already accepted checkout, reservation, import or publication tests without a relevant regression reason.

## 3. Execution scope

A. Validate the contract and choose a single server-side calculation authority. Compare existing economics.mjs/economics-v2.mjs and SQL command63_finance_validate field-by-field, including rounding, discounts, refunds, fee credits, settlement, pass-through, incomplete and estimated semantics. Preserve accepted policy where correct; explicitly document inconsistencies and chosen corrections. Reuse financial actor, order basis, financial revision and recorded-cost concurrency controls. Do not create independent implementations of the same rules. Prefer a thin, bounded backend API over a new infrastructure layer; justify any new persistent objects.

B. Implement a shared read-only effective finance projection. Single-order, bounded batch and reporting access must use the same authoritative logic and evidence precedence. Return canonical order identity, policy version, order basis hash, saved finance revision, deterministic evidence fingerprint, currency, classifications, source provenance, effective amounts, unknown/conflict reasons, contribution and margin. Preserve historic verified saved results as a separate view. Use integer minor units, documented micro-unit acquisition scale and deterministic rounding. Partial contribution must not be counted as profit. No silent fallback to stale or incomplete results. Transaction-consistent reads and detectable report-scope changes; benchmark batching and reporting.

C. Wire ECLIPSE, OVERSEER and OMNISCIENCE to the same result. Remove independent authoritative client calculations from migrated read paths; editing previews may be explicitly labelled non-authoritative, with backend validation. Automatic evidence retrieval must not dirty financial drafts or require manual saving. Preserve explicit revisioned edits, conflict handling and audit history. MARKETPLACE consumes the same contract for reconciliation preview; do not widen provider write access. Keep rollback-compatible legacy reads until independent acceptance.

D. Connect existing IRONCLAD acquisition and QUARTERMASTER packing/postage evidence. Preserve exact unit/set allocations, confirmed historical snapshots and manual evidence. Distinguish material-only estimate, estimated landed cost and confirmed historical landed cost. Unknown remains unknown. Do not record invented purchases, change stock counts or fabricate acquisition evidence. Surface conflicting evidence and failed reads.

E. Prepare exact-reference fee recovery and zero-fee semantics using B2 evidence. Validate signed provider query syntax and completeness against official API documentation; real provider retrieval is a separate controlled read-only acceptance step, not implied by fixtures. No price/date/listing guesses, fee duplication, or unverified zero. Preserve manual charges and credits. Do not backfill live records in this package.

F. Website/Direct test classification only; reject eBay and actual Marketplace-linked orders. Archive is separate from classification. Commercial performance excludes classified tests explicitly; actual payments, refunds, provider records and financial audit remain intact. Retain B2 eligibility corrections and strict permanent deletion safeguards; do not widen deletion. Make verified vs effective reporting scope explicit.

## 4. Mandatory acceptance

- Reproduce AI-010051: revenue 399p; acquisition 40p estimated; packaging 10p estimated; postage 91p; transaction fee 89p; advertising fee 24p; contribution 145p estimated across all three actual consumer paths. Removing packing evidence gives 155p partial only. Do not coerce old incorrect results to match.
- Replay 38 saved packaging gaps using existing evidence without rewriting saved financial documents. Protect previously verified history. Test source precedence, correction, conflict, stale revision, read failure and no false dirty warning.
- Compare SQL/JS legacy policy with new authoritative computation across a documented parity suite: gross/net, discounts, rounding, tax/pass-through, refunds, credits, combined fees, settlement, exact-unit acquisitions, estimates, unknowns and zero. Resolve discrepancies explicitly; report remaining ones.
- Known/unknown/authoritatively confirmed zero advertising, exact reference mismatch, duplicate transaction, refunds/credits, provider failure and pagination; preserve 8 missing entries and 27 unattributed charges as separate unresolved populations unless verified evidence links them.
- Paid/refunded/partially refunded/unpaid, archived and test scopes; verified cash/accounting totals unchanged by classification. Test Website/Direct eligibility and eBay rejection.
- Real transport and actual backend integration from Orders, ECLIPSE and OMNISCIENCE, not mocked callbacks alone. Same order/scope/evidence revision produces identical contribution and basis, and report sums reconcile. Concurrent changes yield explicit stale/retry.
- Test admin/non-admin/anonymous/service permissions, direct grants, RLS, relevant existing RPCs, search_path, bounded requests and no unauthorized writes. Maintain existing webhook authentication and checkout/stock invariants; only targeted regression tests where touched.
- Run native isolated database and browser acceptance. Use anonymized production-shaped fixtures. Benchmark bounded batches and a 250+ order report; demonstrate no N+1 per-screen evidence retrieval. If isolated environment unavailable, use CI fixture; do not substitute production.
- Produce read-only live comparison plan for all eligible current orders, then independent Wizard review and owner acceptance before requesting production cutover. Explicitly list untested real-provider behavior and blockers.

## 5. Hard boundaries

No production database migration, data repair, Edge deployment, Pages publication, new secrets, credential rotation, permission broadening, external provider mutation, commercial writer activation, stock adjustment, backup/restore or destructive cleanup. No disabling approval protections. No full-platform rewrite, unrelated features, rebranding, new event infrastructure or broad redesign. No deletion of legacy paths until replacement accepted. Preserve current production and B2 recovery artifacts. Staging changes require an appropriate isolated environment and restoration plan; prefer native isolated CI fixtures.

## 6. Delivery and continuity

Create an isolated engineering branch (suggested engineering/nexus-b1-financial-core) and implement within it. Commit code, migration candidate (not applied in production), tests, design decision/parity report, dependency changes, acceptance evidence, exact release artifact and rollback instructions. Record confirmed completed tasks, limitations and next action in CURRENT-STATE.md with links to the branch and artifacts; maintain a package progress/task register. Report baseline, source commit, artifact digest, tests actually run, exact scope and gaps. Do not call the programme complete from isolated acceptance alone.

The Wizard retains independent acceptance, provider reconciliation, production approval coordination and master workbook reconciliation. ANCHOR health remains separate. Do not repeat structural discovery or automatically proceed to acquisition/inventory/fulfilment engine rewrites. Stop at a sealed, independently reviewable candidate and request the next owner decision.

Deliver implementation, not another general architecture proposal. If a technical blocker prevents implementation, complete the safe subset, record evidence and identify the exact blocker.
