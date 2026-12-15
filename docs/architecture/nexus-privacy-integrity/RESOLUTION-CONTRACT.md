# Privacy resolution — evidence adapter and release contract

Review-only prototype; not wired to the application or a closure RPC.

## Implementation
resolution-classifier.mjs: pure fail-closed recommendation function. All outputs deny closure and commercial activation. 24 synthetic cases exercised against the same function in the Wizard JavaScript execution environment; Node test file retained for independent CI execution (not yet run through Node or GitHub Actions).

## Evidence adapter requirements
Construct the classifier input exclusively inside a trusted server boundary from verified sources. Do not accept caller-supplied booleans as proof; this is not an authorisation interface. The adapter must verify signed intake provenance, current and recorded matches, explicit provider-test provenance, legal retention review, seller scope, typed identity comparability, salt continuity, complete inventory of applicable stores, a fresh revision, concurrency and reimport controls, and approved disposition policy. A positive match is always routed for review. An explicit test requires independently authenticated provider-test evidence; structural eligibility is not sufficient. Unknown values remain held.

Each coverage assertion must have bounded source scope, provenance, comparison namespace, timestamp/revision and an auditable verification result. The eight classifier store categories are minimum review categories, not an exhaustive inventory. Backups require documented restoration/erasure controls, not indiscriminate scanning or deletion. No raw identity, secret, customer name, or tracking value in reports. Do not introduce a perpetual suppression registry without an approved retention basis.

## Seller-scoped identity recovery
AI-010037 has an external reference but no reliable retained identity. The first legitimate recovery route is the existing authenticated seller-scoped order retrieval path, using only that exact known order reference. Capture field-presence, source contract, and typed comparison coverage; do not disclose raw identifiers. If the order is unavailable, no fabricated identity or fuzzy name matching. Provider documentation: https://developer.ebay.com/develop/guides/sell/marketplace-user-account-deletion and https://developer.ebay.com/api-docs/static/data-handling-update.html . Some username fields now contain immutable IDs for affected users; do not hash into both namespaces indiscriminately. Verify actual API contract and affected seller context.

## Integration and acceptance
1. Read-only adapter and per-case evidence; default holds all unresolved coverage. Run synthetic tests in existing CI; add actual intake and historical import fixture paths. No new paid infrastructure.
2. Establish a trusted local-data coverage revision, and atomically recheck matching and relevant store revisions against concurrent import and sync at disposition time. A pure classifier is not a transaction lock.
3. Verify case disposition and lawful retention policy; preserve minimum audit evidence, enforce replay/reimport and backup restoration controls. No closure until separately authorised and fully tested.
4. Verify five-routine guard candidate against recovered Astra work, run actual database path acceptance and recovery. No hosted mutation until established release gates are met.
5. Only then request owner-authorised import/finance activation and observe genuine scheduled execution. Stock and dispatch remain separately held.

## Boundaries
No provider call, identity recovery, automatic case resolution, production mutation, browser interaction, or deployment occurred in this pass. All existing pending cases remain unresolved. The prototype has no database or network access. No full end-to-end acceptance claimed.
