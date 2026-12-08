# CURRENT STATE — Apparition Instruments

Updated 8 December 2026. Read this file first for verified production and the next operational action.

| Reference | Verified production |
| --- | --- |
| Canonical publication branch | `engineering/phoenix66-preview` |
| Storefront and Admin | `d7e54c78-d97f-447f-bf10-5d8014bd0856` on `3c020b8ac5b71e0e074367560e6a7b047ee8b6d6`, [48083563224](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48083563224) |
| Immediate recovery | Pages `5759d2ce-9497-42ae-95c8-cefa8dbef93e` with Admin v19 from `50b438186440db8bc18a09945078820622edb6dc`. Retain the additive migration and order history. |
| Marketplace Admin and scheduler | Admin v20, [48083239814](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48083239814). Scheduler v15. |
| Marketplace callback | `marketplace116a-deletion` v15 (same signed callback source as v13), source `34aadadc821bafc16d2cc4bde7ea3b55464f9b6f`, [protected gate 47857990476](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47857990476). Temporary challenge diagnostics removed. The live challenge matched the independently verified previous response. |
| Database | `20261208143610 marketplace116b_rectification_progress` applied above `20261208110004`. No unpublished migration. |

## Active authorisation and next action

**116B QUARTERMASTER Integration Rectification is in implementation.** The owner accepted the separate MARKETPLACE v20 manual import, single-order synchronisation and 60-minute retrieval settings. Both retrieval automations were confirmed enabled with the persisted 60-minute intervals. The four automatic writers stay disabled. Active packing required a fulfilment marker even when a completed order only needed historical evidence. Candidate source and tests are on `engineering/quartermaster116b-rectification`. Isolated SQL and integrated desktop/mobile Chromium checks passed against the sealed v20 build. Next verify the hosted acceptance receipt, install the additive migration and publish via the protected gate. The production and recovery references above describe the current deployed system.

**116B Marketplace v20 is published and owner-accepted for manual import, single-order synchronisation and the 60-minute retrieval settings.** The owner rejected v19. The new release fixes MP-01 through MP-04, signed billing routing and manual exception classification. Isolated browser acceptance passed across all ten tabs at desktop and mobile widths. Progress was verified in a production read-only transaction. The failed 11:17:54 UTC run expired with 29 selected and zero observed, prepared or processed.

**116B Commercial Completion is published.** The manual import workflow supports reviewed historical and unfulfilled orders. Existing-order synchronisation continues server-side and applies verified financial and eligible fulfilment evidence. ECLIPSE shows a partial contribution when specific inputs are unavailable. Both scheduled readers remain active and all four automatic writers remain disabled.

**Next action.** Finish hosted QUARTERMASTER acceptance and gate the exact additive migration before publishing. Marketplace operational acceptance was recorded separately. AI-010037 still needs an exact eBay reference and earlier refund and cost evidence remains under review.

116B operational retrieval remains live. The seller `apparitioninstruments` is bound to `EBAY_GB`. Consent was recorded at 20:31:52 UTC on 7 December 2026 and expires at 08:31:52 UTC on 7 June 2028. Production refresh and identity, Fulfillment and Finance scope use all passed. A genuine eBay Ed25519 signing key and JWE are stored in Vault with expiry 6 December 2029 at 20:41:29 UTC. The scheduler checks renewal within 30 days and throttles creation attempts to one per day. Renewal checks a candidate key with one bounded signed Finance GET before swapping the stored key. A failed candidate leaves any usable prior key in place. The active production key was reused.

Order retrieval and Financial retrieval are enabled at the owner’s saved 60-minute cadence. Both completed two real scheduled runs on 7 December. Order retrieval succeeded at 20:44:03 and 20:50:03 UTC, and Financial retrieval at 20:43:03 and 20:49:04 UTC. Existing protected scheduler lease recovery acceptance [46702274767](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46702274767) applies to the same lease, retry and backoff SQL. No forced production failure was introduced. Order import, financial reconciliation, listing stock and dispatch remain disabled.

Production reconciliation run `1bd25fa6-7d0e-4cc2-8d19-cba595b757c2` compared all 29 local eBay orders by exact reference. The 28 returned by eBay agree on totals and fulfilment. AI-010037 was unavailable from eBay. The recent window contained 16 fulfilled provider orders without exact local matches; they were left outside the order book. The financial preview checked all 29 local orders: one unchanged transaction fee and the remaining requested fields blocked by existing evidence and historical-basis safeguards. Only one local order falls inside the initial Finance window, so the earlier financial amounts remain unverified. No historical import or posting occurred.



The accepted source is `3c020b8ac5b71e0e074367560e6a7b047ee8b6d6` on `engineering/marketplace116b-rectification`, sealed by [48082908559](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48082908559). The protected publication commit is `85736097993b275e9b23d037f12c2f15ec095a0a` on `engineering/phoenix66-preview`. The QUARTERMASTER candidate is `daa708b4a8016172d05813c4df6d1fa56627d41d`. Hosted acceptance and protected publication are pending.

## Operational state

| Area | Status |
| --- | --- |
| MARKETPLACE | UK seller bound. Order and signed Finance readers are live and scheduled. Commercial writers remain disabled. Manual new and historical import, resumed sync, audit and exception handling are live. Manual import, single-order synchronisation and settings accepted; QUARTERMASTER historical packing is tracked separately. |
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
- [Master roadmap v16](https://chatgpt.com/library?file_id=libfile_e3d96a3b7d248191a386b68ac3db5787&account_id=personal) and [task workbook v22](https://chatgpt.com/library?file_id=libfile_de3688448b9c819185e6a98dd0d9dbf7&account_id=personal) record this release and the remaining acceptance and precision allocation work.

[116B activation](docs/operations/marketplace116b/ACTIVATION.md) · [118 release](docs/operations/synthesis118/README.md) · [Phase A setup and case review](docs/operations/marketplace116b/PHASE-A.md) · [Release register](docs/operations/astra-succession/02-RELEASE-QUEUE.md) · [Task register](docs/operations/astra-succession/03-ENGINEERING-WORKSTREAMS.md) · [Operating directive](docs/operations/astra-succession/07-OPERATING-POLICY.md).
