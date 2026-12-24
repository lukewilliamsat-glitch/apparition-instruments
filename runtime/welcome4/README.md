# WELCOME IV and HERALD II

This candidate builds on the verified release 68 package. It changes only the 15 paths in `paths.txt`. GitHub requires both owner reviews before publishing the site. The release workflow never applies a production migration, creates a campaign, sends a live email or activates a discount.

## Release checks

1. Review the isolated PostgreSQL, browser and local Auth tests. Screenshots in `commerce-planning-captures` use synthetic data. The local mail test cannot verify the production email provider.
2. With separate approval, apply only `sql/migration.sql` and confirm that the public status returns false while the offer is inactive. SHA-256 is `d0651fad0e82ee984493a775eda68e7242fb03eaad85b87238dec1f757f9a423`. The function returns one boolean. It accepts no customer input and exposes no records. Never apply `authority.sql` or `test.sql` to a live database.
3. Review and publish the site through the normal two owner reviews. Check the home page with and without the referral, guest checkout, account return and HERALD. If the status check is absent or unavailable, a shopper can retry or explicitly continue without a discount. HERALD blocks activation in that case.
4. Keep the campaign off until a controlled shop registration receives a live confirmation email, returns to the original basket and successfully checks eligibility. Test the verified and guest paths. Email delivery failed at the provider during preflight. Recheck it independently before activation.
5. The owner can prepare a draft in HERALD under Amplify. Activation is a separate owner decision. The admin page compares the stored rule and revision, requires three owner checks, then requests final confirmation. Pause remains available when the terms cannot be read and the campaign status is known.

## Offer and recovery

The standard offer covers 10% of eligible components and configured wiring kits on the first qualifying website order. Delivery is excluded. A verified account is required. Checkout remains responsible for eligibility, pricing and reservation. A referral only remembers a preference. Keep promotional links and printed inserts for direct channels and hold distribution until release checks are complete.

For recovery, pause any active campaign first. Restore the known release 68 deployment `18f81529-810b-4595-b13a-85fc900cc726` if needed. Remove the separate status function with `sql/rollback.sql` only if installed and authorised. Retain all order, claim and campaign records.
