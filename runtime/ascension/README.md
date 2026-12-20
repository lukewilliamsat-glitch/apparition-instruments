# ASCENSION I–III

This is a static Cloudflare Pages release built on the protected SENTINEL III package. No production SQL, provider operation, eBay configuration, credentials, inventory or worker change is shipped.

## Operating the release

The engineering workflow verifies the previous artifact and its source, reconstructs the deployment, runs four suites, and limits publication to the verified package after owner review. The public site relies on the approved catalogue projection, the existing checkout and order services, and the existing Cloudflare domain. The worker stays independent. The previous digital storefront, instrument scenes, kit builder and stock and finance procedures remain the regression baseline.

Run the build once in a clean checkout with the parent static.zip extracted to static. Store the parent's FILES.sha256 as baseline.sha. Run node runtime/ascension/build.mjs then python3 runtime/ascension/audit.py. The --record flag is for deliberately regenerating the manifest during development only. Run node runtime/ascension/journey.cjs with CHROME and Playwright configured as in CI. Keep the previous archive and its checksum in the release history. Never use customer exports or database dumps as repository fixtures.

* AEGIS adds response policies for private sections, checks the approved parent deployment before publishing and pins artifact actions. The disposable runner restores a synthetic PostgreSQL archive to another local database, then compares schema, grants and table data. This cannot certify a hosted backup, storage objects, authentication settings, scheduled jobs or point-in-time recovery.
* VELOCITY provides versioned WebP alternatives to existing PNG artwork. Original sources remain available. The focus layer keeps the skip link visible and honours reduced motion without changing normal animation. The audit compares actual asset sizes. These are resource budgets, not field performance metrics.
* VISIBILITY checks canonical destinations and fragments, updates the public sitemap and publishes structured offers from the same validated item as the visible purchase controls. No extra price lookup or fixed availability. Verify product changes against the current catalogue before future releases. Retire obsolete pages explicitly. Indexing and rich result eligibility are not guaranteed.

## After publication

Check the production comparison and independent privacy job. Open a component on mobile, tab to the skip link and verify price and availability. For an unavailable product there must be no stale offer. Check headers on the actual domain, including no-store for private areas. If a check fails after publication, identify the current canonical deployment before acting. Do not run the publish step again blindly.

For a Pages incident, freeze competing publishes. Verify the current deployment belongs to this release and the preceding successful release is the pinned SENTINEL III deployment in the workflow. With owner approval select that saved production deployment for rollback. Recheck the domain, catalogue, basket, privacy and COMMAND. Pages rollback cannot undo commercial transactions.

For a database incident, separately confirm the latest provider restore timestamp, retention and scope in the project dashboard. Establish an isolated target with no external connections, no email, no marketplace traffic and no active schedules before any authorised restore. Check roles, policies, storage, order totals, inventory allocations, fee receipts and migration history. Compare the recovery point to provider events before resuming writers. Reconcile intervening sales by immutable reference. Keep a separate incident record with times, verifications and sign-off. Do not overwrite production as a rehearsal.

During permission review, evaluate deliberate public projections and their callers together. Do not revoke a catalogue dependency or enable direct table access solely to clear an advisory. Recheck policy and provider settings separately from a Pages release.
