# 116C — Marketplace continuation

## Verified production

Orders financial summaries remain live in Pages deployment `9ed4a23d-5e37-4794-ae38-4adaa0d48f82`, source `5d4dc4aefc70c6071052ed0ac45817e0cfb37d35`, [publication 48276978416](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48276978416). Existing recovery `0666c035-6029-4108-89f2-50d43e2f388d`. The latest database migration is `20261209105248 marketplace116c_import_receipts_order_retention`. [Protected backend gate 48282286951](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48282286951) passed. The direct production Edge replacement was blocked by automatic approval review. Readback confirms Marketplace v20 with JWT, scheduler v15 and the same Pages deployment. Both 60-minute readers remain active and all four writers disabled.

## Accepted continuation candidate

[Hosted acceptance 48281916757](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48281916757), source `8f54ff0dd6a5051e05f6490c7e4d00ed9ca2dc7c`, artifact `16271342924`. Verified shared-stock contention and rollback, persistence of individual outcomes, safe retry, existing-order idempotency, desktop and mobile saved results, archive and restore, and rejection of deletion for genuine orders. Isolated SQL also verified an attested zero-impact fictitious deletion. No production approval for deletion of any specific order was issued.

The three genuine 09:56 imports are confirmed. Missing references are consistent with several database paths and do not prove the failed transactions reached the stock check. The earlier code discarded uncommitted tickets on failures and reported a combined committed/already-present count.

Immediate recovery for the continuation publication remains the current Pages release and Marketplace v20 sealed code. The additive database schema is backward compatible with those versions. Complete the exact Edge replacement through an approved protected route before publishing the candidate Pages artifact.

## Outstanding work

| Item | Status and next dependency |
| --- | --- |
| Imports, archive and restore | Tested. Database installed. Edge and Pages release pending. |
| Fictitious deletion | Confirmed in isolated fixture only. Requires a separate per-order owner authorisation and verified zero commercial effects. |
| Four scheduled writers | Isolated preflight prepared. Scheduler integrations and activation evidence remain open. Stock and dispatch require explicit respective eBay grants and compatible verified listing/fulfilment identifiers. |
| Precision pair order lifecycle | Typed pair planner tested. Exact reservation, physical batch consumption and cost/pick handoff are open. No genuine measured stock is currently available. |
| Privacy | Account-specific source coverage and durable audit tested in isolation. The production Admin review flow and treatment of uncovered sources remain open. Preserve pending cases. |
| Financial exceptions | AI-010037 retains the unmatched external reference. Do not infer missing amounts or alter historical inventory and financial evidence. |

[Unpublished core code and fixture notes](https://github.com/lukewilliamsat-glitch/apparition-instruments/tree/engineering/marketplace116c/runtime/marketplace116c-core). GRIMOIRE, CORONATION and THE HERALD remain in the roadmap.
