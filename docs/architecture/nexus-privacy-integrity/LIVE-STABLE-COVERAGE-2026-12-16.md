# RESOLUTION — live stable identity evidence, 16 December 2026

Owner-supplied aggregate report from the published authenticated control; no raw identifiers or hashes copied into engineering records. Not a separately persisted signed server receipt. Corrected Pages run 49768331900, publish job 153320962598 success 09:52 UTC, deployment e21462eb-24a9-45c3-b324-d412fe177fb8 source dde308e5f78464ff3015f8e895c21812356b98e6. Workshop C parent preserved and live Marketplace route and script matched.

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
    "pending": 14135,
    "observedMatches": 0,
    "recordedMatches": 0
  },
  "snapshotStable": true,
  "stableEvidence": {
    "status": "observed",
    "eligible": 59,
    "exact": 59,
    "usernameAgreement": 59,
    "sellerMismatch": 0,
    "identityMismatch": 0,
    "stableObserved": 59,
    "unavailable": 0,
    "matchingNotifications": 0,
    "pendingAtComparison": 14135,
    "mayClose": false,
    "mayActivate": false
  },
  "mayClose": false,
  "mayActivate": false,
  "observedAt": "2026-12-16T09:54:09.381Z"
}
```

Independent production read 09:54:38 UTC: 60 eBay orders, only AI-010037 has no buyer links, 14,136 pending all three typed keys, zero persisted-link matches. Both readers enabled, zero failures, latest successes 09:43/09:44; four writers disabled. Unavailable order strongly indicated to be test, not directly identified by aggregate. No commercial record discrepancy demonstrated.

## Acceptance and next implementation

- Live functional stable evidence success: 59 exact/eligible, 59 username agreements, 59 EIAS tokens observed, zero conflicts and zero EIAS matches at comparison. No remaining permission issue demonstrated for these historical orders. Immutable userId absent; all pending notifications contain three keys. Aggregate success is not proof of complete retained-store coverage or lawful disposition.
- Hosted v40 readback still omitted deno.lock. Successful invocation proves functionality, not exact frozen dependency enforcement. Resolve source/bundle assurance without unnecessarily repeating provider diagnostics.
- Exact deployed source review: coverage-candidate.mjs at 769d11af412bd3f24f9eb64b852cff6f72ae120c keeps recovered typed EIAS hashes in an ephemeral Map only and compares aggregate counts. Neither linkage nor evidence persisted. Before any genuine linkage update, redesign eligibility: current stable check requires every saved key in Fulfillment's current observation; adding EIAS to stored links would otherwise make it ineligible because Fulfillment does not return EIAS. Use explicit namespace/provenance-aware verification, preserve existing evidence, compare stable keys using the source that can actually return them, and reject conflicts rather than interpreting absent namespace as changed identity.
- Build a bounded owner-authenticated server-side evidence capture and guarded disposition pathway with exact order/identity linkage, fresh signed-case inventory and concurrency checks; use the established token, seller and admin guards, no caller-supplied raw identity or hash, no secrets or tokens exported. Establish retention justification, relevant communication and sync copies, unknown/unavailable identities and backup/restoration policy. Treat each outcome according to evidence; no mass close from aggregate zero-match counts, no weakening pending guard simply to enable automation.
- AI-010037 remains pending the genuine authenticated native retention pathway; no repeat of blocked privileged deletion and no inferred stock reversal.
- No new deployment, provider call, backfill, case closure, deletion, automation activation or commercial writes in this turn. No full backup verified. No new GitHub approvals requested.
