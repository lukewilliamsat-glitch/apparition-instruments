# MARKETPLACE 116B — Operational checkpoint

Updated 7 December 2026. Read-only production operations are live. 116B remains open for unresolved data and separately gated writers.

## Production and recovery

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