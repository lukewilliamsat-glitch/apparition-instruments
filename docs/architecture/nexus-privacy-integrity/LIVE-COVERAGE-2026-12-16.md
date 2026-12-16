# RESOLUTION — genuine owner-authenticated identity coverage, 16 December 2026

Provenance: owner supplied aggregate output from published Marketplace Privacy control. This is genuine provider-backed owner-reported evidence, not an independently retained signed server receipt. Production Pages publication run 49596340808 completed successfully; canonical deployment fcfdd8e5-0e78-44cd-99b0-995239741f7c source dac07d0b1b1034a1ea673ada018c8489881fcfcd, live Marketplace HTML and workspace bytes matched. Scheduled reader successes 08:42 and 08:43 UTC on 16 Dec verified independently, zero failures under jobs v29.

```json
{
  "counts": {
    "orders": 60,
    "exact": 59,
    "unavailable": 1,
    "ambiguous": 0,
    "invalidReference": 0,
    "withoutIdentity": 0,
    "storedAgreement": 59,
    "missingStoredKeys": 0,
    "newKeys": 0,
    "storedKeysNotObserved": 0
  },
  "namespaces": {
    "id": 0,
    "username": 59,
    "eias": 0
  },
  "privacy": {
    "pending": 14118,
    "observedMatches": 0,
    "recordedMatches": 0
  },
  "snapshotStable": true,
  "mayClose": false,
  "mayActivate": false,
  "observedAt": "2026-12-16T09:33:15.650Z"
}
```

Independent live SQL at 09:33:50 UTC: 60 eBay orders, one unlinked (AI-010037), 14,120 pending, zero current stored-link matches, all 14,120 pending cases contain three typed keys. Since report shows 59 exact and 59 stored-key agreements, zero missing stored keys and stable inventory during read, and live SQL shows 59 linked orders, the sole unavailable order is strongly indicated to be AI-010037, not independently identified in the aggregate. Do not assert exact provider identity without targeted observation. No evidence of genuine commercial order mismatch.

## Narrow next evidence gap

59/59 retrieved usernames agree; neither immutable ID nor EIAS token returned by current Fulfillment API. eBay documents changeable usernames and stable EIAS token: https://www.developer.ebay.com/api-docs/user-guides/static/trading-user-guide/user-mgmt-user-info.html ; https://developer.ebay.com/Devzone/XML/docs/reference/ebay/GetOrders.html documents conditional OrderArray.Order.EIASToken for seller's order. https://developer.ebay.com/develop/guides/sell/authorization documents Trading API support for OAuth user tokens. This offers a targeted alternative seller-authorized read-only test, not evidence of availability in our account. Validate exact order-ID format, current supported API version, seller authorization, response completeness, type semantics, bounded XML parsing and no retention of raw identifiers; use existing trusted handler and keep scope restricted to known local orders. If not permitted by current consent or API, seek provider guidance rather than guessing identifiers or expanding consent silently. Do not treat EIAS or immutable ID absence as interchangeable namespace evidence. No Trading call or new permissions requested in this turn.

## Acceptance boundaries

Zero observed matches is not proof of no local data; need defensible identity coverage for actual retained stores, username-change handling, test order retention review, lawful retention/backup and concurrent intake/reimport controls. Do not mass close or relax global activation guard. No provider write, case closure, buyer backfill, test-order deletion, activation, new deployment or credential changes. Full backup not independently verified. Next engineering should specifically address the documented stable-identifier gap rather than repeat the successful Fulfillment coverage mechanism.
