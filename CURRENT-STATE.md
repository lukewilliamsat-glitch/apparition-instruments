# CURRENT STATE — Apparition Instruments

Updated 7 December 2026. Read this file first for verified production and the next operational action.

| Reference | Verified production |
| --- | --- |
| Canonical publication branch | `engineering/phoenix66-preview` |
| Storefront and Admin | `7d4a882b-f2b1-40f7-b9e2-963478159378`, source `524a5dac25573fbb75a62ce93a4ad704f0409164`, [protected publication and live verification 47850829249](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47850829249) |
| Immediate Pages recovery | `53ac710c-3538-4ed1-9abe-4f4e885462ac`, accepted 118 |
| Marketplace Admin backend | `marketplace116` v8, [protected gate 47850431914](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47850431914), prior v7 recoverable |
| Marketplace callback | `marketplace116a-deletion` v13, source `34aadadc821bafc16d2cc4bde7ea3b55464f9b6f`, [protected gate 47857990476](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47857990476). Temporary challenge diagnostics removed. The live challenge matched the independently verified previous response. |
| Database | `20261207150932 marketplace116b_private_operator` applied over `20261207143032 marketplace116b_phase_a_privacy_intake`. No unpublished migration. |

## Active authorisation and next action

116B remains open on `engineering/marketplace116b-consolidated`. eBay accepted the endpoint at 15:35:13 UK time on 7 December 2026. Runtime configuration and independent live SHA-256 verification passed. The first signed test reached revision 12 at 15:36:05 and returned 412. The historical gateway logs did not capture the signature validation branch. Hosted Deno reproduced an EC PEM import failure with the previous verifier. Revision 13 imports trusted EC public keys as SPKI DER and verifies original bytes or the compact JSON representation used by eBay’s Node SDK. Hosted Node and Deno checks passed for signatures, tampering, digest mismatch, replay and durable intake. Match the existing eBay portal test receipt to a private case and then complete Production UK seller consent. Genuine signed Finance retrieval and reconciliation remain pending. All six automations are disabled.

Revision 13 verified original-byte signatures, returned 204 and persisted two private cases at 15:47:37 and 15:49:13 UK time on 7 December. Both are pending review. Correlate the eBay portal's test receipt before classifying either one. [Live challenge and Finance fixture 47858837810](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47858837810).

**Next action** Follow the [provider test and OAuth checklist](docs/operations/marketplace116b/ACTIVATION.md#owner-setup). No unpublished migration or release candidate.

## Operational state

| Area | Status |
| --- | --- |
| MARKETPLACE | Compact dashboard and nine tabs, actionable exceptions, catalogue-backed product selector, reviewed imports and safe paged reconciliation. Settings retain independent intervals. Cron, secure job dispatch and retries are installed, dormant. Date-specific signed financial retrieval uses 31-day internal windows. |
| Inventory | Exact eBay-only Alpha mini path passes eligibility and stock guards in fixtures. Its individual website restriction remains. Both 0.047 µF singles share one pool. The pair requires two accepted measured capacitors and ordinary import remains blocked. |
| Dispatch and privacy | Durable dispatch review and Send later retained. Extra eBay email and provider writes disabled. Signed deletion callback and deduplicated private intake deployed, with Admin privacy case discovery and provider-test closure. Endpoint registration passed. Signed delivery confirmation is pending. |
| IRONCLAD | Procurement editing supports unreceived, partial and received purchases. The financial preview, cost revisions, remaining weighted valuation and consumed-stock reconciliation preserve receipt identities and frozen order costs. Purchase `3078407803444611` unchanged, read-only cost £14.08, postage £3.15, duty £3.34 and total £20.57. |
| ECLIPSE | Owner accepted AI-010044 at £1.45 estimated contribution and 36.34% margin. Isolated regression passed. Estimated sale-time acquisition remains labelled. |
| QUARTERMASTER | Separate packaging and history links, explicit millimetres, tracked and untracked fulfilment retained. Existing dimensions preserved. |
| ARCHITECT | Les Paul Harness, Installed, X-ray and 2D. Existing 50s, 60s and Modern product configurations and prices. Cavity and switch/jack locations are illustrative. Unverified push/pull, partial splits and private CAD remain restricted. |
| SIGNAL FORGE | Live homepage and full Signal Lab share the circuit and fixed-source model. Responsive volume, tone, nominal bleeds and comparison. Non-Modern combinations, combined pickups and unverified coil-level response are outside the current solver scope. |
| Existing outstanding verification | Existing 3D rights, physical switch continuity, push/pull and partial-split activation and Workshop condition photography remain outstanding. |

## Homepage and roadmap

- The owner accepted 118 homepage and full Signal Forge and PHANTASM grounding. HOME-01 through HOME-05 remain live. ARCHITECT practical Installed and X-ray review is deferred.
- 119 GRIMOIRE, 120 ARTIFICER and 121 PASSPORT remain. The typed capacitance QC and exact-unit allocation prerequisites for matched eBay pairs remain with ARTIFICER.
- [Master roadmap v9](https://chatgpt.com/library?file_id=libfile_e3d96a3b7d248191a386b68ac3db5787&account_id=personal) and [task workbook v15](https://chatgpt.com/library?file_id=libfile_de3688448b9c819185e6a98dd0d9dbf7&account_id=personal) record the earlier 116B checkpoint. The current provider evidence is in the activation receipt.

[116B activation](docs/operations/marketplace116b/ACTIVATION.md) · [118 release](docs/operations/synthesis118/README.md) · [Phase A setup and case review](docs/operations/marketplace116b/PHASE-A.md) · [Release register](docs/operations/astra-succession/02-RELEASE-QUEUE.md) · [Task register](docs/operations/astra-succession/03-ENGINEERING-WORKSTREAMS.md) · [Operating directive](docs/operations/astra-succession/07-OPERATING-POLICY.md).
