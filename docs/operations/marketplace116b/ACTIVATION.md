# MARKETPLACE 116B — Operational checkpoint

Updated 8 December 2026. Rectification is live. Authenticated owner acceptance remains open.

## 116B MARKETPLACE Rectification · 8 December 2026

The owner rejected operational acceptance of v19. This release fixes MP-01 through MP-04 and retains owner acceptance as an open item.

| Defect | Finding and correction |
| --- | --- |
| MP-01 | Historical review called `append` on an array. The review now opens and displays batch and per-order stock treatment. A failed action has visible feedback. |
| MP-02 | The two HTTP 409s at 11:17:54 and 11:18:04 UTC wrapped a PostgREST HTTP 405. The `STABLE` progress function delegated to a query containing `SELECT FOR UPDATE`, which raised SQLSTATE `25006` in a read-only transaction. Progress now reads without a lock, resumes active runs on reload and identifies expiry. Run `a6a2c7f2-fadb-4999-a69f-195ffb0422e5` expired with 29 selected and zero observed, prepared or processed. A new run is appropriate. |
| MP-03 | Interval changes lived in temporary UI state until an off-screen Save button was pressed. Settings now save on change, show the pending state, and report success only after server readback. Stale revisions restore the current value and disabled writers remain disabled. |
| MP-04 | Wide tables and horizontally scrolling navigation hid controls. Wrapped navigation, responsive row cards and reachable dialog actions keep controls in view. |
| Additional | The Finance transport and signer both excluded the signed billing route. Exact billing evidence now reaches eligible charges. Manual retrieval now classifies exceptions from manual eligibility. Dispatch deferral and privacy test confirmation show action-specific feedback. |

**Isolated browser acceptance.** [48082908559](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48082908559), artifact `16177671762`. All ten tabs opened at 1280 and 390 pixels. The browser imported two historical orders with distinct stock treatment, one new order, and demonstrated insufficient-stock handling, a stale duplicate retry and linked financial evidence. It exercised individual and cross-page sync selection, an idempotent repeat, and a 61-order run after interruption and reload. Settings persisted through refresh, navigation and a fresh sign-in. The saved interval changed the scheduler due time. The stale revision and blocked writer tests passed. Product mapping changes, exception dismissal, dispatch deferral, signed Finance reads, activity display and privacy test review passed against isolated fixtures. Zero unexpected browser exceptions, console errors or network failures were recorded. eBay consent and genuine transactions were outside the isolated browser flow.

**Verified production.** Pages `d7e54c78-d97f-447f-bf10-5d8014bd0856`, source `3c020b8ac5b71e0e074367560e6a7b047ee8b6d6`, [protected publication 48083563224](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48083563224). Admin v20 matched the sealed sources after [backend gate 48083239814](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48083239814). Migration `20261208143610 marketplace116b_rectification_progress` is installed. The previous failing run returned its expired status in a production read-only transaction. Access to the progress function is restricted to the existing service role. Protected publication read back Marketplace HTML, JavaScript and CSS. Both genuine scheduled readers remain enabled at five minutes and all four automatic writers remain disabled. Authenticated production browser verification was unavailable. No live import, sync, preference change or other commercial mutation was performed for release verification.

**Recovery.** Restore Pages `5759d2ce-9497-42ae-95c8-cefa8dbef93e` and Admin v19 from source `50b438186440db8bc18a09945078820622edb6dc` through the protected procedure if necessary. Retain the additive migration and existing records. The recovery pair predates the four rectification fixes.

**Outstanding owner verification.** Open [Sync existing orders](https://apparitioninstruments.co.uk/admin/marketplace/#sync-existing-orders) and start a fresh sync. Review a genuine historical order in [Add new orders](https://apparitioninstruments.co.uk/admin/marketplace/#add-new-orders). Cancel the review to verify it without writing, or confirm the correct stock treatment for an intended import and check its completed order and ECLIPSE revision. [Settings](https://apparitioninstruments.co.uk/admin/marketplace/#settings) shows the saved interval inline. The existing unmatched order, refund differences, missing historical costs and genuine signed billing coverage remain evidence-dependent. Keep precision-matched pairs gated on ARTIFICER.


## 116B MARKETPLACE commercial operations · 8 December 2026

| Reference | Verified production |
| --- | --- |
| Pages | `5759d2ce-9497-42ae-95c8-cefa8dbef93e` on `50b438186440db8bc18a09945078820622edb6dc` |
| Protected publication and served-byte verification | [48045551193](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48045551193) |
| Admin | v19, [protected backend 48044913342](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48044913342) |
| Migration | `20261208110004 marketplace116b_commercial_completion` |
| Integrated isolated acceptance | [48044692311](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48044692311) and sealed artifact `16159793170` |
| Immediate recovery | Pages `d59d207f-d9cc-4cae-bc06-28c7d2d64c22` with Admin v18 source `28e3978dc8bb12d33fa8c0b14da28cb8d444b521`. Retain additive schemas, the original stock and financial histories and the private privacy record. |

The owner can retrieve, select and import new paid eBay orders and historical fulfilled orders. Import writes the order and financial revision together. Historical stock treatment can be selected for the batch or overridden per order. Historical orders are completed on import, omit historical shipping address duplication, and suppress active packing, dispatch and customer messages. Stock correction uses the established inventory authority. Exact seller references, refunds, VAT or pricing evidence, mappings, consent, buyer privacy cases and measured-pair requirements remain validated. Manual imports are separately authorised from scheduled writers.

The owner run began 09:57:30 and finished 10:30:06 UTC. It processed 29 existing orders, updated 24 and recorded 48 financial field changes. The retained evidence had 28 sale charges, 28 postage charges, two refunds and no exact advertising fee evidence. The separate existing Finance feed has 15 classified advertising entries without an order ID. Function request logs show 24 Marketplace requests in the 09:57 minute, three in 10:29 and seven in 10:30. The SQL writes were grouped in two bursts lasting only seconds. The new workflow pumps server-side for a bounded interval and retains progress and the resume action. No new owner bulk run was initiated during live verification, so elapsed production time for the new pathway is unmeasured.

The new release checks signed billing records for explicit order-level ad fees and credits. It keeps unresolved advertising unknown, uses verified shipment evidence for eligible order fulfilment and tracking, preserves historical acquisition and reads QUARTERMASTER evidence. It can use a supported current weighted estimate where sale-time cost is unavailable. ECLIPSE shows known contribution with exclusions when a full margin cannot be supported. AI-010035 has verified £1.03 transaction fees and £0.91 postage. There is no recorded weighted acquisition or current weighted pool for `bleed-duncan`, and no completed packing record or saved packaging preset. Its known subtotal after those two costs is £3.05 before unavailable amounts. AI-010037 has `123-456-789` and no verified eBay match. Two refund discrepancies in the first run remain subject to exact evidence.

Order and Financial retrieval stay enabled. Automatic order import, automatic finance reconciliation, listing stock and dispatch remain disabled. The current consents and mapping authority remain in place. ARTIFICER measured pair gating, privacy case coverage and the GRIMOIRE, PASSPORT and ARCHITECT backlog remain open.

**Owner acceptance.** Open [Add new orders](https://apparitioninstruments.co.uk/admin/marketplace/#add-new-orders). Retrieve the desired date range, select one fulfilled order, review the stock treatment and confirm the import. Review the completed order and its ECLIPSE revision. Then use [Sync existing orders](https://apparitioninstruments.co.uk/admin/marketplace/#sync-existing-orders) on that same order, including a repeat to check no duplicate cost or stock movement. Perform the unfulfilled flow on a genuine eligible order when available. No live import or warehouse stock deduction was performed during release acceptance.


## 116B Commercial Operations Addendum A · 8 December 2026

| Evidence | Reference |
| --- | --- |
| Production Pages | `d59d207f-d9cc-4cae-bc06-28c7d2d64c22` on `28e3978dc8bb12d33fa8c0b14da28cb8d444b521` |
| Protected publication and live byte verification | [48033703509](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48033703509) |
| Protected backend | `marketplace116` v18, [48033556495](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48033556495) |
| Isolated acceptance and sealed artifact | [48033315754](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48033315754), `16155178011` |
| Migration | `20261208094503 marketplace116b_manual_sync`, service-only private workflow and row-level security |
| Immediate recovery | Pages `be9e011c-1631-410a-b5ea-e5b2a3c03da1`, authenticated Admin v17 from `f62b3547350ef6dbc74dcd3ff851b8cfb6bb02e1`; retain the additive migration and all evidence |
| Pre-Addendum recovery | Pages `c16849a2-efb0-40d2-9d0e-947f7e40167f` with authenticated Admin v16. Scheduler v15 and deletion v15 are independent. |

**116B Commercial Operations Addendum A is published.** [Sync existing orders](https://apparitioninstruments.co.uk/admin/marketplace/#sync-existing-orders) supports all filtered existing eBay orders across pages and selected orders. Each deliberate sync reads verified seller Fulfillment and signed Finance evidence, records per-order results and applies eligible financial revisions in ECLIPSE. Signed Finance windows advance in bounded 28-day intervals from the oldest exact match through run start. The existing five-minute reader jobs and four disabled writer settings remain independent.

**Next action.** In Production choose one known matched order, select **Synchronise selected orders**, and review its summary, audit and ECLIPSE profit breakdown. Repeat the same order to confirm no duplicate charges or refund. Then use **Synchronise all orders** within the intended filters. Verify AI-010037 in eBay Seller Hub. Its recorded external reference is `123-456-789`; eBay did not provide an exact match and no replacement has been inferred.

The owner action can apply verified GBP transaction and advertising fees, actual seller postage, included discounts, and refunds when exact original and signed evidence reconcile. ECLIPSE records revisions against the existing order basis and preserves historical acquisition, packing, and protected manual values. The order snapshot keeps buyer-paid postage separate from label expense and retains verified listing/variation, payment, cancellation, fulfilment and tracking evidence. A discrepancy in the historical order record goes to Requires attention. The documented non-cancelled state is `NONE_REQUESTED`. Missing or ambiguous inputs remain unavailable, and an existing order with no verified reference is never imported as part of manual sync.

Isolation verified all pages of 69 orders, persisted runs, lease ownership and retry, historical windows, manual conflict, repeated evidence, exact ECLIPSE totals, and refunds counted once. Protected live verification checked deployment bytes, denied anonymous Admin access, and preserved commercial routes. At release verification, 29 local eBay orders and four existing eBay financial records were present, with zero manual sync runs. No live bulk financial changes were performed for acceptance. The first real owner-authorised sync will establish actual historical provider coverage and applied amounts.

Order and Financial retrieval stay enabled. Order import, automatic financial reconciliation, listing-stock sync and dispatch stay off. Privacy triage and the ARTIFICER measured-capacitor and exact-unit allocation dependency remain open.


## 7 December baseline and scheduler recovery

Pages `c16849a2-efb0-40d2-9d0e-947f7e40167f`, source `7d54e39167f7579d217b69afaa07d76bd35d47a0`, [protected release 47914638412](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47914638412), immediate Pages recovery `e17c128d-93d2-4d59-bd17-2adf33a6d91e`. Marketplace Admin v16 from `3141eaae08c9ef40d95b2c1896271f5198413558`, [protected backend 47913981265](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47913981265). Scheduler v15 from `4862b213f11bbad2960be5bfeab2a9634c47a523`, [protected signing-key renewal 47915766471](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47915766471). Immediate scheduler recovery v14 from `799b281cd0aceecf11e324c45bcce9857128f8e1`, [protected reconciliation 47914836174](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47914836174). Previous authenticated Admin v15 source `2f4f664ceabce19121ea576d84f244c7fceac195`. Retain migration `20261207204038 marketplace116b_operational_reads`, Vault material and signed evidence when rolling back. Pause both readers before any rollback to the dormant pre-operational backend.

## Seller, retrieval and mappings

The seller `apparitioninstruments` is bound to `EBAY_GB`. Consent was recorded at 20:31:52 UTC on 7 December 2026 and expires at 08:31:52 UTC on 7 June 2028. Production refresh and identity, Fulfillment and Finance scope use all passed. A genuine eBay Ed25519 signing key and JWE are stored in Vault with expiry 6 December 2029 at 20:41:29 UTC. The scheduler checks renewal within 30 days and throttles creation attempts to one per day. Renewal checks a candidate key with one bounded signed Finance GET before swapping the stored key. A failed candidate leaves any usable prior key in place. The active production key was reused.

Initial signed production run `daa4a022-6a4f-4590-aafb-14df95f02288` covered 23 November 20:41 to 7 December 20:41 UTC. It returned 17 fulfilled orders, 18 lines, 17 customer postage values, 6 discount values and 54 Finance transactions across multiple pages, with 3 payouts. Finance evidence included 17 transaction-fee, 15 advertising, 17 postage and 4 general-listing amounts, plus 1 unclassified item. No refund amounts were returned in this window. The Finance read is bounded to 31-day application windows and up to 8 pages of 50; order reads use up to 10 pages of 50 and the existing 90-day guard. A truncated or unavailable result remains unavailable.

Genuine order lines confirmed seven listing IDs and three observed variation IDs, including the two 0.047 µF choices. The existing canonical rules and aliases resolved the supported offers, and two SKU-bearing variations were recorded as provider evidence. Both 0.047 µF singles resolve to the same physical pool. The measured pair remains blocked pending ARTIFICER exact-unit allocation. One Alpha mini line lacked the required exact seller SKU, so its import remains blocked. Active mapping overrides, outbound writes and duplicate inventory creations are zero. Coverage is limited to the observed listings and variations.

## Order and Finance reconciliation

Production reconciliation run `1bd25fa6-7d0e-4cc2-8d19-cba595b757c2` compared all 29 local eBay orders by exact reference. The 28 returned by eBay agree on totals and fulfilment. AI-010037 was unavailable from eBay. The recent window contained 16 fulfilled provider orders without exact local matches; they were left outside the order book. The financial preview checked all 29 local orders: one unchanged transaction fee and the remaining requested fields blocked by existing evidence and historical-basis safeguards. Only one local order falls inside the initial Finance window, so the earlier financial amounts remain unverified. No historical import or posting occurred.

## Scheduled read operations

Order retrieval and Financial retrieval are enabled at the existing five-minute cadence. Both completed two real scheduled runs on 7 December. Order retrieval succeeded at 20:44:03 and 20:50:03 UTC, and Financial retrieval at 20:43:03 and 20:49:04 UTC. Existing protected scheduler lease recovery acceptance [46702274767](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46702274767) applies to the same lease, retry and backoff SQL. No forced production failure was introduced. Order import, financial reconciliation, listing stock and dispatch remain disabled.

## Private cases and erasure

The Privacy tab now shows pending counts by evidence, oldest receipt and legacy coverage gaps. At 20:46 UTC, 486 pending cases had no linked order evidence and 29 existing local eBay orders had no account-specific buyer-link coverage. eBay broadcasts deletion events for the developer programme, including unrelated accounts. Review exact positive identity matches and limited-identifier cases first. Review unresolved sources in batches by coverage gap, including historical orders, related correspondence and financial or supporting records. Record the source and coverage evidence before any no-local-data conclusion. Unlinked cases stay open. No cases were classified in bulk or erased, and the signed production callback remains free of temporary diagnostics.

[Established private case procedure](PHASE-A.md#private-cases-and-erasure).

## Remaining work

Review unavailable order AI-010037 and older Finance evidence by bounded date range. Keep unresolved privacy cases in evidence-based triage. Commercial writers remain a separate verified-control and approval decision.

Retain ARTIFICER precision QC and exact-unit allocation, GRIMOIRE, PASSPORT and the outstanding ARCHITECT review.