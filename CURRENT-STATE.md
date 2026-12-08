# CURRENT STATE — Apparition Instruments

Updated 8 December 2026. Read this file first for verified production and the next operational action.

| Reference | Verified production |
| --- | --- |
| Canonical publication branch | `engineering/phoenix66-preview` |
| Storefront and Admin | `d59d207f-d9cc-4cae-bc06-28c7d2d64c22` on `28e3978dc8bb12d33fa8c0b14da28cb8d444b521`, [48033703509](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48033703509) |
| Immediate recovery | Pages `be9e011c-1631-410a-b5ea-e5b2a3c03da1` with Marketplace Admin v17. Pre-Addendum recovery is Pages `c16849a2-efb0-40d2-9d0e-947f7e40167f` and Admin v16. |
| Marketplace Admin and scheduler | Admin v18, [48033556495](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48033556495), and scheduler v15, [47915766471](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47915766471) |
| Marketplace callback | `marketplace116a-deletion` v15 (same signed callback source as v13), source `34aadadc821bafc16d2cc4bde7ea3b55464f9b6f`, [protected gate 47857990476](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47857990476). Temporary challenge diagnostics removed. The live challenge matched the independently verified previous response. |
| Database | `20261208094503 marketplace116b_manual_sync` applied above `20261207204038 marketplace116b_operational_reads`. No unpublished migration. |

## Active authorisation and next action

**116B Commercial Completion — implementation in progress on 8 December 2026.** The owner acceptance processed 29 orders and updated 24 financial records. The signed run retained 28 sale and 28 postage records. Advertising charges lack exact order attribution in the prior Finance feed, no packaging preset is configured, and the client-driven orchestration paused for roughly 32 minutes between two groups of seconds-long writes. Next action is isolated acceptance of separately authorised manual order import, authoritative order sync, and partial profitability before protected publication. No live commercial mutation is part of engineering acceptance.

**116B Commercial Operations Addendum A is published.** [Sync existing orders](https://apparitioninstruments.co.uk/admin/marketplace/#sync-existing-orders) supports all filtered existing eBay orders across pages and selected orders. Each deliberate sync reads verified seller Fulfillment and signed Finance evidence, records per-order results and applies eligible financial revisions in ECLIPSE. Signed Finance windows advance in bounded 28-day intervals from the oldest exact match through run start. The existing five-minute reader jobs and four disabled writer settings remain independent.

**Next action.** In Production choose one known matched order, select **Synchronise selected orders**, and review its summary, audit and ECLIPSE profit breakdown. Repeat the same order to confirm no duplicate charges or refund. Then use **Synchronise all orders** within the intended filters. Verify AI-010037 in eBay Seller Hub. Its recorded external reference is `123-456-789`; eBay did not provide an exact match and no replacement has been inferred.

116B operational retrieval remains live. The seller `apparitioninstruments` is bound to `EBAY_GB`. Consent was recorded at 20:31:52 UTC on 7 December 2026 and expires at 08:31:52 UTC on 7 June 2028. Production refresh and identity, Fulfillment and Finance scope use all passed. A genuine eBay Ed25519 signing key and JWE are stored in Vault with expiry 6 December 2029 at 20:41:29 UTC. The scheduler checks renewal within 30 days and throttles creation attempts to one per day. Renewal checks a candidate key with one bounded signed Finance GET before swapping the stored key. A failed candidate leaves any usable prior key in place. The active production key was reused.

Order retrieval and Financial retrieval are enabled at the existing five-minute cadence. Both completed two real scheduled runs on 7 December. Order retrieval succeeded at 20:44:03 and 20:50:03 UTC, and Financial retrieval at 20:43:03 and 20:49:04 UTC. Existing protected scheduler lease recovery acceptance [46702274767](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46702274767) applies to the same lease, retry and backoff SQL. No forced production failure was introduced. Order import, financial reconciliation, listing stock and dispatch remain disabled.

Production reconciliation run `1bd25fa6-7d0e-4cc2-8d19-cba595b757c2` compared all 29 local eBay orders by exact reference. The 28 returned by eBay agree on totals and fulfilment. AI-010037 was unavailable from eBay. The recent window contained 16 fulfilled provider orders without exact local matches; they were left outside the order book. The financial preview checked all 29 local orders: one unchanged transaction fee and the remaining requested fields blocked by existing evidence and historical-basis safeguards. Only one local order falls inside the initial Finance window, so the earlier financial amounts remain unverified. No historical import or posting occurred.



The release candidate was `28e3978dc8bb12d33fa8c0b14da28cb8d444b521` on `engineering/marketplace116b-manual-sync`, sealed by [acceptance 48033315754](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48033315754). The protected publication source is `c678201b86140605daf5a9cb26de06fc2c278615` on `engineering/phoenix66-preview`. There is no unpublished candidate.

## Operational state

| Area | Status |
| --- | --- |
| MARKETPLACE | UK seller bound. Order and signed Finance readers are live and scheduled. Commercial writers remain disabled. One-click sync, audit and exception handling are live. First owner-selected production run pending. |
| Inventory | Exact eBay-only Alpha mini path passes eligibility and stock guards in fixtures. Its individual website restriction remains. Both 0.047 µF singles share one pool. The pair requires two accepted measured capacitors and ordinary import remains blocked. |
| Dispatch and privacy | Outbound dispatch disabled. Signed intake and provider test verified. Privacy triage shows coverage gaps. Unresolved cases are retained for private review. |
| IRONCLAD | Procurement editing supports unreceived, partial and received purchases. The financial preview, cost revisions, remaining weighted valuation and consumed-stock reconciliation preserve receipt identities and frozen order costs. Purchase `3078407803444611` unchanged, read-only cost £14.08, postage £3.15, duty £3.34 and total £20.57. |
| ECLIPSE | Owner accepted AI-010044 at £1.45 estimated contribution and 36.34% margin. Isolated regression passed. Estimated sale-time acquisition remains labelled. |
| QUARTERMASTER | Separate packaging and history links, explicit millimetres, tracked and untracked fulfilment retained. Existing dimensions preserved. |
| ARCHITECT | Les Paul Harness, Installed, X-ray and 2D. Existing 50s, 60s and Modern product configurations and prices. Cavity and switch/jack locations are illustrative. Unverified push/pull, partial splits and private CAD remain restricted. |
| SIGNAL FORGE | Live homepage and full Signal Lab share the circuit and fixed-source model. Responsive volume, tone, nominal bleeds and comparison. Non-Modern combinations, combined pickups and unverified coil-level response are outside the current solver scope. |
| Existing outstanding verification | Existing 3D rights, physical switch continuity, push/pull and partial-split activation and Workshop condition photography remain outstanding. |

## Homepage and roadmap

- The owner accepted 118 homepage and full Signal Forge and PHANTASM grounding. HOME-01 through HOME-05 remain live. ARCHITECT practical Installed and X-ray review is deferred.
- 119 GRIMOIRE, 120 ARTIFICER and 121 PASSPORT remain. The typed capacitance QC and exact-unit allocation prerequisites for matched eBay pairs remain with ARTIFICER.
- [Master roadmap v13](https://chatgpt.com/library?file_id=libfile_e3d96a3b7d248191a386b68ac3db5787&account_id=personal) and [task workbook v19](https://chatgpt.com/library?file_id=libfile_de3688448b9c819185e6a98dd0d9dbf7&account_id=personal) record this release and the remaining acceptance and precision allocation work.

[116B activation](docs/operations/marketplace116b/ACTIVATION.md) · [118 release](docs/operations/synthesis118/README.md) · [Phase A setup and case review](docs/operations/marketplace116b/PHASE-A.md) · [Release register](docs/operations/astra-succession/02-RELEASE-QUEUE.md) · [Task register](docs/operations/astra-succession/03-ENGINEERING-WORKSTREAMS.md) · [Operating directive](docs/operations/astra-succession/07-OPERATING-POLICY.md).
