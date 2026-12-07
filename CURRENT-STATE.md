# CURRENT STATE — Apparition Instruments

Updated 7 December 2026. Read this file first for verified production and the next operational action.

| Reference | Verified production |
| --- | --- |
| Canonical publication branch | `engineering/phoenix66-preview` |
| Storefront and Admin | `e17c128d-93d2-4d59-bd17-2adf33a6d91e` on `2f4f664ceabce19121ea576d84f244c7fceac195`, [47908054082](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47908054082) |
| Immediate Pages recovery | `7d4a882b-f2b1-40f7-b9e2-963478159378` |
| Marketplace Admin backend | `marketplace116` v15, [backend gate 47907840756](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47907840756), prior v14 recoverable |
| Marketplace callback | `marketplace116a-deletion` v15 (same signed callback source as v13), source `34aadadc821bafc16d2cc4bde7ea3b55464f9b6f`, [protected gate 47857990476](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47857990476). Temporary challenge diagnostics removed. The live challenge matched the independently verified previous response. |
| Database | `20261207150932 marketplace116b_private_operator` applied over `20261207143032 marketplace116b_phase_a_privacy_intake`. No unpublished migration. |

## Active authorisation and next action

eBay’s test delivered at 15:55:04 UK time on 7 December and the saved case was resolved as provider-test at 16:11:06. The production privacy RPC confirms one completed test, and the automation RPC returns six rows. The 409 request logs did not record an exact command failure. Settings previously used the broad overview and rendered unavailable data as an unmet privacy prerequisite. It now loads its own protected status and operations and distinguishes an unavailable response from an unmet prerequisite. [Hosted consent and UI acceptance 47865178583](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47865178583). At runtime the RuName and expected seller settings are visible. Finance signing is not configured.

At the 20:08 UK time inspection, 438 pending signed cases carried 438 distinct identity sets, with no linked orders or recorded redactions. Gateway and signature evidence attributed the sampled deliveries to eBay. Genuine and uncertain cases remain in the private review queue. The callback v15 bundle matches the previously verified v13 source without temporary challenge diagnostics.

**Next action** In [Marketplace Settings](https://apparitioninstruments.co.uk/admin/marketplace/#settings), choose **Production → Connect or reauthorise eBay**. Approve consent as the Apparition UK seller, then choose **Verify UK seller connection**. The endpoint and privacy test are already complete. Secure Finance key provisioning, genuine seller reads and mapping and reconciliation previews remain pending after consent. All six automations remain disabled.


## Operational state

| Area | Status |
| --- | --- |
| MARKETPLACE | Compact dashboard and nine tabs, actionable exceptions, catalogue-backed product selector, reviewed imports and safe paged reconciliation. Settings retain independent intervals. Cron, secure job dispatch and retries are installed, dormant. Date-specific signed financial retrieval uses 31-day internal windows. |
| Inventory | Exact eBay-only Alpha mini path passes eligibility and stock guards in fixtures. Its individual website restriction remains. Both 0.047 µF singles share one pool. The pair requires two accepted measured capacitors and ordinary import remains blocked. |
| Dispatch and privacy | Durable dispatch review and Send later retained. Extra eBay email and provider writes disabled. Signed deletion callback and deduplicated private intake deployed, with Admin privacy case discovery and provider-test closure. Endpoint registration and signed provider test are confirmed. Remaining cases await private review. |
| IRONCLAD | Procurement editing supports unreceived, partial and received purchases. The financial preview, cost revisions, remaining weighted valuation and consumed-stock reconciliation preserve receipt identities and frozen order costs. Purchase `3078407803444611` unchanged, read-only cost £14.08, postage £3.15, duty £3.34 and total £20.57. |
| ECLIPSE | Owner accepted AI-010044 at £1.45 estimated contribution and 36.34% margin. Isolated regression passed. Estimated sale-time acquisition remains labelled. |
| QUARTERMASTER | Separate packaging and history links, explicit millimetres, tracked and untracked fulfilment retained. Existing dimensions preserved. |
| ARCHITECT | Les Paul Harness, Installed, X-ray and 2D. Existing 50s, 60s and Modern product configurations and prices. Cavity and switch/jack locations are illustrative. Unverified push/pull, partial splits and private CAD remain restricted. |
| SIGNAL FORGE | Live homepage and full Signal Lab share the circuit and fixed-source model. Responsive volume, tone, nominal bleeds and comparison. Non-Modern combinations, combined pickups and unverified coil-level response are outside the current solver scope. |
| Existing outstanding verification | Existing 3D rights, physical switch continuity, push/pull and partial-split activation and Workshop condition photography remain outstanding. |

## Homepage and roadmap

- The owner accepted 118 homepage and full Signal Forge and PHANTASM grounding. HOME-01 through HOME-05 remain live. ARCHITECT practical Installed and X-ray review is deferred.
- 119 GRIMOIRE, 120 ARTIFICER and 121 PASSPORT remain. The typed capacitance QC and exact-unit allocation prerequisites for matched eBay pairs remain with ARTIFICER.
- [Master roadmap v11](https://chatgpt.com/library?file_id=libfile_e3d96a3b7d248191a386b68ac3db5787&account_id=personal) and [task workbook v17](https://chatgpt.com/library?file_id=libfile_de3688448b9c819185e6a98dd0d9dbf7&account_id=personal) record the registered endpoint and signed intake checkpoint.

[116B activation](docs/operations/marketplace116b/ACTIVATION.md) · [118 release](docs/operations/synthesis118/README.md) · [Phase A setup and case review](docs/operations/marketplace116b/PHASE-A.md) · [Release register](docs/operations/astra-succession/02-RELEASE-QUEUE.md) · [Task register](docs/operations/astra-succession/03-ENGINEERING-WORKSTREAMS.md) · [Operating directive](docs/operations/astra-succession/07-OPERATING-POLICY.md).
