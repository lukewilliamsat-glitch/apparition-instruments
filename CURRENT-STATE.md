# CURRENT STATE — Apparition Instruments

Updated 9 December 2026. Read this file first for verified production and the next operational action.

| Reference | Verified production |
| --- | --- |
| Canonical publication branch | `engineering/phoenix66-preview` |
| Storefront and Admin | `5d4dc215-c932-4326-b12f-72e88cdba228` on `daa708b4a8016172d05813c4df6d1fa56627d41d`, [protected publication 48092348372](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48092348372) |
| Immediate recovery | Pages `d7e54c78-d97f-447f-bf10-5d8014bd0856` with accepted Marketplace v20. Retain the additive migration and any recorded evidence. |
| Marketplace Admin and scheduler | Admin v20, [48083239814](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48083239814). Scheduler v15. |
| Marketplace callback | `marketplace116a-deletion` v15 (same signed callback source as v13), source `34aadadc821bafc16d2cc4bde7ea3b55464f9b6f`, [protected gate 47857990476](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47857990476). Temporary challenge diagnostics removed. The live challenge matched the independently verified previous response. |
| Database | `20261208160642 artificer120_typed_precision_workshop` installed above `20261208151943`. ARTIFICER Pages publication pending. |

## Active authorisation and next action

ARTIFICER takes priority ahead of 119 GRIMOIRE and 121 PASSPORT. The owner accepted individual QUARTERMASTER historical packaging and its resulting ECLIPSE calculation. Bulk historical packaging and active fulfilment remain open for owner acceptance.

- Workshop candidate `4cdded81442455c6701ecae91414b32909abe6ea` passed [functional acceptance 48101026532](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48101026532). Artifact `16186750646` includes the tested application, SQL and a fixture QC card.
- [Protected schema gate 48101614766](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48101614766) passed. Migration `20261208160642 artificer120_typed_precision_workshop` is installed. The private RPC denied anonymous access and there were no typed production readings at verification.
- Automatic approval review rejected the Pages trigger because it recognised only 116B authorisation. Publication is awaiting direct ARTIFICER production authorisation. The canonical Pages deployment remains `5d4dc215-c932-4326-b12f-72e88cdba228`, also the recovery point for the candidate.
- The candidate covers typed measurements, history, QC, stock protection for prepared pairs and quartets, and printable cards. Marketplace exact-unit reservation and consumption, exact-cost posting to ECLIPSE, QUARTERMASTER pick handoff and production owner acceptance remain open. The two Marketplace readers are enabled at 60 minutes and the four commercial writers are disabled.



**116B QUARTERMASTER Integration Rectification is live.** SQL and desktop/mobile Chromium acceptance passed on the sealed v20 package. Production readback and anonymous denial passed. Completed orders without verified packing open historical review. Paid unshipped orders continue through active packing. ECLIPSE distinguishes verified and estimated packaging evidence. Both Marketplace readers remain active at 60 minutes. All four automatic commercial writers remain disabled.

**116B Marketplace v20 is published and owner-accepted for manual import, single-order synchronisation and the 60-minute retrieval settings.** The owner rejected v19. The new release fixes MP-01 through MP-04, signed billing routing and manual exception classification. Isolated browser acceptance passed across all ten tabs at desktop and mobile widths. Progress was verified in a production read-only transaction. The failed 11:17:54 UTC run expired with 29 selected and zero observed, prepared or processed.

**116B Commercial Completion is published.** The manual import workflow supports reviewed historical and unfulfilled orders. Existing-order synchronisation continues server-side and applies verified financial and eligible fulfilment evidence. ECLIPSE shows a partial contribution when specific inputs are unavailable. Both scheduled readers remain active and all four automatic writers remain disabled.

**Next action.** Obtain direct ARTIFICER Pages publication authorisation following the automated review rejection. Continue exact-unit order integration separately. QUARTERMASTER bulk and active fulfilment owner checks and the existing AI-010040 reservation review remain open.

116B operational retrieval remains live. The seller `apparitioninstruments` is bound to `EBAY_GB`. Consent was recorded at 20:31:52 UTC on 7 December 2026 and expires at 08:31:52 UTC on 7 June 2028. Production refresh and identity, Fulfillment and Finance scope use all passed. A genuine eBay Ed25519 signing key and JWE are stored in Vault with expiry 6 December 2029 at 20:41:29 UTC. The scheduler checks renewal within 30 days and throttles creation attempts to one per day. Renewal checks a candidate key with one bounded signed Finance GET before swapping the stored key. A failed candidate leaves any usable prior key in place. The active production key was reused.

Order retrieval and Financial retrieval are enabled at the owner’s saved 60-minute cadence. Both completed two real scheduled runs on 7 December. Order retrieval succeeded at 20:44:03 and 20:50:03 UTC, and Financial retrieval at 20:43:03 and 20:49:04 UTC. Existing protected scheduler lease recovery acceptance [46702274767](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46702274767) applies to the same lease, retry and backoff SQL. No forced production failure was introduced. Order import, financial reconciliation, listing stock and dispatch remain disabled.

Production reconciliation run `1bd25fa6-7d0e-4cc2-8d19-cba595b757c2` compared all 29 local eBay orders by exact reference. The 28 returned by eBay agree on totals and fulfilment. AI-010037 was unavailable from eBay. The recent window contained 16 fulfilled provider orders without exact local matches; they were left outside the order book. The financial preview checked all 29 local orders: one unchanged transaction fee and the remaining requested fields blocked by existing evidence and historical-basis safeguards. Only one local order falls inside the initial Finance window, so the earlier financial amounts remain unverified. No historical import or posting occurred.



The QUARTERMASTER source is `daa708b4a8016172d05813c4df6d1fa56627d41d` on `engineering/quartermaster116b-rectification`. [Hosted acceptance 48091035812](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48091035812) sealed artifact `16181518638`. Migration gate [48092007271](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48092007271) and Pages publication [48092348372](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48092348372) passed. There is no unpublished candidate.

## Operational state

| Area | Status |
| --- | --- |
| MARKETPLACE | UK seller bound. Order and signed Finance readers are live and scheduled. Commercial writers remain disabled. Manual new and historical import, resumed sync, audit and exception handling are live. Manual import, single-order synchronisation and settings accepted; QUARTERMASTER historical packing is tracked separately. |
| Inventory | Exact eBay-only Alpha mini path passes eligibility and stock guards in fixtures. Its individual website restriction remains. Both 0.047 µF singles share one pool. The pair requires two accepted measured capacitors and ordinary import remains blocked. |
| Dispatch and privacy | Outbound dispatch disabled. Signed intake and provider test verified. Privacy triage shows coverage gaps. Unresolved cases are retained for private review. |
| IRONCLAD | Procurement editing supports unreceived, partial and received purchases. The financial preview, cost revisions, remaining weighted valuation and consumed-stock reconciliation preserve receipt identities and frozen order costs. Purchase `3078407803444611` unchanged, read-only cost £14.08, postage £3.15, duty £3.34 and total £20.57. |
| ECLIPSE | Owner accepted AI-010044 at £1.45 estimated contribution and 36.34% margin. Isolated regression passed. Estimated sale-time acquisition remains labelled. |
| QUARTERMASTER | Active packing and private historical evidence. Individual and bulk previews, explicit stock treatment and independent packaging and postage evidence. Historical browser owner review is open. |
| ARCHITECT | Les Paul Harness, Installed, X-ray and 2D. Existing 50s, 60s and Modern product configurations and prices. Cavity and switch/jack locations are illustrative. Unverified push/pull, partial splits and private CAD remain restricted. |
| SIGNAL FORGE | Live homepage and full Signal Lab share the circuit and fixed-source model. Responsive volume, tone, nominal bleeds and comparison. Non-Modern combinations, combined pickups and unverified coil-level response are outside the current solver scope. |
| Existing outstanding verification | Existing 3D rights, physical switch continuity, push/pull and partial-split activation and Workshop condition photography remain outstanding. |

## Homepage and roadmap

- The owner accepted 118 homepage and full Signal Forge and PHANTASM grounding. HOME-01 through HOME-05 remain live. ARCHITECT practical Installed and X-ray review is deferred.
- 119 GRIMOIRE, 120 ARTIFICER and 121 PASSPORT remain. The typed capacitance QC and exact-unit allocation prerequisites for matched eBay pairs remain with ARTIFICER.
- [Master roadmap v19](https://chatgpt.com/library?file_id=libfile_e3d96a3b7d248191a386b68ac3db5787&account_id=personal) and [task workbook v25](https://chatgpt.com/library?file_id=libfile_de3688448b9c819185e6a98dd0d9dbf7&account_id=personal) record this release and the remaining acceptance and precision allocation work.

[QUARTERMASTER receipt](docs/operations/marketplace116b/QUARTERMASTER-RECTIFICATION.md) · [116B activation](docs/operations/marketplace116b/ACTIVATION.md) · [118 release](docs/operations/synthesis118/README.md) · [Phase A setup and case review](docs/operations/marketplace116b/PHASE-A.md) · [Release register](docs/operations/astra-succession/02-RELEASE-QUEUE.md) · [Task register](docs/operations/astra-succession/03-ENGINEERING-WORKSTREAMS.md) · [Operating directive](docs/operations/astra-succession/07-OPERATING-POLICY.md).
