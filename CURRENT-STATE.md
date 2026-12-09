# CURRENT STATE — Apparition Instruments

Updated 9 December 2026.

## Verified operational publication

Pages `075246e4-5af9-4f25-a5f4-60d88a34aca6`, accepted source `1225f0a881c3793a4d21ad0c5728572780dca701`. Frontend publication and live verification `48330970582`. Marketplace Edge v21, JWT enabled, publication `48330363751`. Quartermaster migration `20261209141031`, protected publication `48330363235`. Immediate Pages recovery `9ed4a23d-5e37-4794-ae38-4adaa0d48f82`. Owner acceptance pending. Remove the temporary Quartermaster database deployment secret following successful verification. Both readers enabled at 60 minutes and all four writers disabled. See [publication receipt](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/main/docs/operations/operational119a/PUBLICATION.md).

The following continuity entries describe the preceding checkpoint and are superseded by the verified publication above.
 [Permanent operating continuity](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/marketplace116b-consolidated/CURRENT-STATE.md) · [116C release and work register](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/marketplace116c/docs/operations/marketplace116c/PROGRESS.md) · [ARTIFICER receipt](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/artificer120/docs/operations/artificer120/README.md)

| Area | Verified production |
| --- | --- |
| Canonical publication branch | `engineering/phoenix66-preview` |
| Pages and Orders financial summaries | `9ed4a23d-5e37-4794-ae38-4adaa0d48f82`, source `5d4dc4aefc70c6071052ed0ac45817e0cfb37d35`. [Publication and live verification 48276978416](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48276978416). |
| Live recovery | Pages `0666c035-6029-4108-89f2-50d43e2f388d`. For the pending release, retain current Pages `9ed4a23d-5e37-4794-ae38-4adaa0d48f82` and the current Marketplace v20 source. |
| Database | `20261209105248 marketplace116c_import_receipts_order_retention` installed after [protected backend gate 48282286951](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48282286951). It registers the private controls. Zero specific test-deletion approvals exist. |
| Edge | `marketplace116` v20, JWT verification on. Scheduler v15. The attempted replacement was rejected by automatic approval review, which requires a sanctioned protected Edge deployment route. |
| Automations | Order retrieval and Financial retrieval enabled at 60 minutes. Automatic order import, automatic financial reconciliation, listing stock and dispatch disabled. |

## 119 Addendum A — operational stability

Production remains on Pages `9ed4a23d-5e37-4794-ae38-4adaa0d48f82` and Marketplace Edge v20. The historical packaging movement ID mismatch and the Marketplace discount validation rollback have tested corrections on `engineering/operational119a`. [Hosted acceptance 48320461312](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48320461312) passed. [Database gate 48320876534](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48320876534) passed. Automatic approval review blocked direct replacement of the live Quartermaster database function. The staged protected workflows require independently reviewed environments and credential custody before release. AI-010064 remains unassigned. [Operational receipt](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/operational119a/docs/operations/operational119a/RECEIPT.md).

## Active Authorisation 116C

The existing Orders financial summaries are published. Manual import and Orders retention continuation passed isolated transactions and desktop/mobile Chromium interactions in [48281916757](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48281916757). Accepted candidate `8f54ff0dd6a5051e05f6490c7e4d00ed9ca2dc7c`, artifact `16271342924`. The migration is installed. The new Edge handler and Pages frontend await release together. The tested deletion path requires specific evidence-backed owner approval and zero linked commercial effects. No production order was deleted or archived.

Production recorded AI-010077, AI-010083 and AI-010084 at about 09:56 UK on 9 December. The old route ran concurrent commits and discarded failed tickets. Surviving source evidence cannot determine the historic failure cause. The candidate persists each import occurrence and wraps order, inventory and financial changes in one transaction with a durable rollback result.

Unpublished [core engineering](https://github.com/lukewilliamsat-glitch/apparition-instruments/tree/engineering/marketplace116c/runtime/marketplace116c-core) starts from `e0f2d7a6444a6c188cc5d0ed8f8cda7019e14e91`. Isolated checks cover exact-pair planning using typed ARTIFICER readings and the shared pool, account-specific evidence review without case closure, and commercial writer preflight. Exact reservation and consumption, ECLIPSE exact-cost posting, QUARTERMASTER label picking, privacy administration and production writer scheduling remain open.

Privacy observation on 9 December reached 2,824 pending and one confirmed provider test. There are 42 local eBay orders and one without account-link evidence. No pending cases were closed. AI-010037 still needs its genuine external reference. Production has zero typed physical readings and zero prepared sets. Existing source coverage does not justify a no-local-data determination.

**Next actionable step.** Release the pinned continuation Edge bundle through a sanctioned protected production operation, verify JWT and RPC behaviour, then publish the sealed Pages artifact and compare live bytes. Continue exact-unit order-to-pick integration and audited privacy review. Stock and dispatch also require the respective eBay write permissions and validated listing/fulfilment identity. Keep the commercial writers disabled until their independent gates pass.

ARTIFICER visual acceptance is recorded. Physical acceptance awaits workshop use. GRIMOIRE, CORONATION and THE HERALD remain next priorities.
