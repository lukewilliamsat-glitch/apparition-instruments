# CURRENT STATE — Apparition Instruments

Updated 7 December 2026. Start here for live production and the next operational action.

| Reference | Verified production |
| --- | --- |
| Storefront | 118 — SIGNAL FORGE: SYNTHESIS, `53ac710c-3538-4ed1-9abe-4f4e885462ac` at `df5803c92b4aaefab8721c312af07731aa2e2c72`, [46870780245](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46870780245) |
| Storefront recovery | 117 `77cea4aa-e7fd-4c12-b3f0-c59033076787` |
| Backend Phase A | `marketplace116a-deletion` v2 at `6b59391b6f8d4667f7a00835ab42b073fd45b2f8`, [acceptance 47841537447](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47841537447) and [protected gate 47841806175](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47841806175) |
| Database | `20261207143032 marketplace116b_phase_a_privacy_intake`; prior `20261201172425` |
| Backend recovery | Sealed 116A callback v1. Preserve the additive migration. |

## Active work and next action

The owner obtained eBay Developers Program approval and created the Production keyset. The alert email is saved. Phase A v2 callback and the private review/redaction functions are deployed. Direct public HTTPS GET and POST remain dormant at 404. The endpoint is awaiting owner secret entry and exact challenge verification before eBay registration.

**Next action** Follow the [secure owner steps](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/marketplace116b-phase-a/docs/operations/marketplace116b/PHASE-A.md#owner-side-secret-entry-and-verification), verify the live challenge, save the exact endpoint in eBay and confirm a genuine signed test in the private privacy-case review queue. The callback only records verified cases. The legacy 29 manually entered eBay orders require account-to-order evidence before any case can affect them. No buyer keys, production privacy cases or seller consent exist yet.

Seller OAuth and genuine Finance verification remain separate. Six Marketplace automation settings are disabled, with no capability approvals, imports or provider writes. The owner accepted the available 116A and Addendum A capabilities previously.

## Operational state

| Area | Status |
| --- | --- |
| MARKETPLACE | Compact dashboard and nine tabs, actionable exceptions, catalogue-backed product selector, reviewed imports and safe paged reconciliation. Settings retain independent intervals. Cron, secure job dispatch and retries are installed, dormant. Date-specific signed financial retrieval uses 31-day internal windows. |
| Inventory | Exact eBay-only Alpha mini path passes eligibility and stock guards in fixtures. Its individual website restriction remains. Both 0.047 µF singles share one pool. The pair requires two accepted measured capacitors and ordinary import remains blocked. |
| Dispatch and privacy | Durable dispatch review and Send later retained. Extra eBay email and provider writes disabled. Signed deletion challenge and deduplicated intake deployed dormant. Phase A v2 and scoped case review are deployed dormant. Secure configuration and genuine provider delivery remain pending. |
| IRONCLAD | Procurement editing supports unreceived, partial and received purchases. The financial preview, cost revisions, remaining weighted valuation and consumed-stock reconciliation preserve receipt identities and frozen order costs. Purchase `3078407803444611` unchanged, read-only cost £14.08, postage £3.15, duty £3.34 and total £20.57. |
| ECLIPSE | Owner accepted AI-010044 at £1.45 estimated contribution and 36.34% margin. Isolated regression passed. Estimated sale-time acquisition remains labelled. |
| QUARTERMASTER | Separate packaging and history links, explicit millimetres, tracked and untracked fulfilment retained. Existing dimensions preserved. |
| ARCHITECT | Les Paul Harness, Installed, X-ray and 2D. Existing 50s, 60s and Modern product configurations and prices. Cavity and switch/jack locations are illustrative. Unverified push/pull, partial splits and private CAD remain restricted. |
| SIGNAL FORGE | Live homepage and full Signal Lab share the circuit and fixed-source model. Responsive volume, tone, nominal bleeds and comparison. Non-Modern combinations, combined pickups and unverified coil-level response are outside the current solver scope. |
| Existing outstanding verification | Existing 3D rights, physical switch continuity, push/pull and partial-split activation and Workshop condition photography remain outstanding. |

## Homepage and roadmap

- The owner accepted 118 homepage and full Signal Forge and PHANTASM grounding. HOME-01 through HOME-05 remain live. ARCHITECT practical Installed and X-ray review is deferred.
- 119 GRIMOIRE, 120 ARTIFICER and 121 PASSPORT remain. The typed capacitance QC and exact-unit allocation prerequisites for matched eBay pairs remain with ARTIFICER.
- [Master roadmap v8](https://chatgpt.com/library?file_id=libfile_e3d96a3b7d248191a386b68ac3db5787&account_id=personal) and [task workbook v14](https://chatgpt.com/library?file_id=libfile_de3688448b9c819185e6a98dd0d9dbf7&account_id=personal) record the 116B progress and owner acceptance.

[118 release](docs/operations/synthesis118/README.md) · [Phase A setup and case review](docs/operations/marketplace116b/PHASE-A.md) · [Release register](docs/operations/astra-succession/02-RELEASE-QUEUE.md) · [Task register](docs/operations/astra-succession/03-ENGINEERING-WORKSTREAMS.md) · [Operating directive](docs/operations/astra-succession/07-OPERATING-POLICY.md).
