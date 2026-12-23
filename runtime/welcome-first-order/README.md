# WELCOME II — first direct order campaign (protected review candidate)

Baseline: MONOLITH release 41, e5a2b61555b3283706cec05f4f0477d4fb9c6e29. Production create-checkout Edge version 41 matched the repository byte-for-byte. Existing CORONATION pricing, checkout holds and claim releases remain authoritative. No production mutation or campaign activation is included.

## Approved journey

The offer requires an existing verified Apparition account or creation and confirmation of a new account through the established account page. The customer chooses Create account or Sign in from checkout, uses the existing password/Google sign-in and signup/confirmation workflows, then returns automatically to checkout with the unchanged basket and code. An account-return preference expires after 24 hours; the customer may apply the code manually after that. Normal guest checkout remains available without the code. No passwordless auth method or template is introduced. The same verified account and normalized email fingerprint are both checked; prior paid/refunded website orders and simultaneous active claim attempts are rejected. Different email identities remain a possible workaround. No eBay contact data is used.

One shared code APPARITION10 gives 10% off eligible individual components and configured wiring kits, no minimum, no expiry, no global cap. Bundles/add-ons already carrying price savings are not stacked; the guarded quote checks that its only discount is the welcome offer. Delivery rates remain authoritative and undiscounted by the code. Existing kit pricing snapshots are preserved alongside discount evidence.

The stable link https://apparitioninstruments.co.uk/?ref=welcome pre-fills the code in this browser session. HERALD Campaigns reports paid redemptions, discount, revenue net of refunds, and order value, plus draft/activate/pause controls. QR visit counts and physical card distribution are not measured. Do not infer conversion rates.

## Deployment gate

Do not activate until staging authentication is repaired (or equivalent isolated database), the existing Supabase registration, email confirmation callback and verified sign-in are checked with a controlled staging test identity, and complete provider/hold/refund checkout and mobile browser regression tests pass. The SQL fixture is deliberately synthetic, does not access the live database, and tests the claim guard, pricing math and report permissions, not the full live checkout lifecycle. Publication must use the existing protected release workflow with both owner approvals. The static build is pinned to release 41; rebase if production changes. Deploy and verify the database migration before the edge and static versions so a public code cannot get ahead of enforcement. Create a draft and activate only once verified; do not distribute eBay inserts until their policy treatment is confirmed.

## Recovery

Pause the welcome rule in HERALD first. Do not delete claims or eligibility evidence, backfill historical orders, or alter other discounts. Restore the prior exact Edge bundle and Pages deployment only after assessing existing active claims. Existing claim release after verified provider expiry must remain in place. No live test orders.
