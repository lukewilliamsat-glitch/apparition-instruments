# IRONCLAD V

The protected Pages workflow verifies the IV manifest, runs isolated PostgreSQL and browser tests, and publishes only the new admin files after owner approval. The GitHub job has no production database credentials. Roll Pages back to the deployment pinned by the workflow if needed.

## Activation

After approval and Pages readback, compare the storage.sql digest with the verify summary. Install only storage.sql through the reviewed Supabase migration service. No records are seeded, corrected or merged. Check both authenticated wrappers, anonymous denial, non-admin denial, the private schema grants and unchanged movement and purchase totals. Confirm the production read-only check and preview through an admin session. The site reports missing activation explicitly. The rollback script removes V's functions only. It leaves committed Foundry records in place. Do not use fixture.sql or check.sql on production.

## Day-to-day use

Open Stock health for coverage across all pages. The page checks again every five minutes while visible. This is a live view without a background worker. Movement and receipt exceptions, accounting reviews, orders and marketplace totals require activation. Order flags use saved records and can differ from estimated on-screen costs. Similar names are review suggestions. Check component identities, shaft lengths, stock, order mappings and kit dependencies before retiring an unused catalogue record. Do not combine counts on that basis alone.

Open Procurement and review a purchase. Receiving a delivery adds loose parts. Recheck the on-hand increase and cost before confirming. References use purchase ID and revision so a second tab generates the same default. A genuine new receipt gets the next revision. Check received quantities before changing a reference after an error. Use counted receipt linking only for eligible existing loose stock. The red bin opens a cancellation review of the saved purchase and requires a reason and a separate confirmation.

In Manufacturing select the finished product. Check any suggested parts against the build sheet before saving. A saved recipe alone moves nothing. Only record new builds for newly assembled units.

For previous work, select Reconcile an earlier build. Use only a complete unpriced, unmeasured adjustment that can be attributed to a single recipe with verified receipts. Enter the current finished count, actual loose counts and evidence. Confirm only when the input overstatement is exactly the full original run. Each input decreases once. Finished quantity stays unchanged and only remaining units enter the current valuation. Costs use the current fully documented input pool, not reconstructed sale-time rates. Separately review any consumed difference in purchase history. Do not force a match by editing counts. Mixed lots, opening evidence, inputs shared across multiple unresolved runs, missing costs and mismatched counts require individual review.

## Verification

Run the isolated fixture chain in the workflow against an empty PostgreSQL database. The dynamic checks are read-only. Tests cover a partially consumed build, capacitor only, held inputs, changed revisions, permission checks, replay, duplicate submission and existing orders. The web journeys use synthetic data and block external traffic.
