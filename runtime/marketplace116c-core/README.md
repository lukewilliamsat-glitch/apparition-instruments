# 116C commercial integration engineering

These files are unpublished and have no new production caller.

- `exact-pair-plan.sql` uses the inventory row lock, ARTIFICER current typed capacitor readings, existing active measured-set membership and authoritative acquisition batches. It rejects measured sets reserved elsewhere and accounts for loose stock within the same physical pool. The planning result includes exact batch evidence. It does not yet write reservations, consume stock, post ECLIPSE acquisition costs or require a label scan in QUARTERMASTER.
- `privacy-review.sql` records audited account-specific checks across eBay orders, linked communications, packing and financial records. It retains the gap for unlinked legacy orders and the requirement to review other sources. It never closes a case. Neither the UI nor a production migration calls these functions yet.
- `writer-preflight.mjs` validates claimed operation, seller binding and production scope, checks active import cutover, budgets shared stock across distinct verified Inventory API offers, and recognises exact duplicate or overlapping dispatch. It is not a scheduler or an external mutation client. Automatic financial reconciliation still needs to reuse the accepted manual policy through a scheduler-specific transactional authority.

The fixtures cover private planning, account-specific review and fail-closed preconditions. They do not establish readiness for commercial activation.

Next integrate the typed pair plan into the paid-order transaction before making a matched offer eligible. The transaction must deduct the selected measured units from their own IRONCLAD batches and reconcile aggregate inventory without delegating those units to FIFO. Persist immutable basis alongside physical pick labels, then use the same evidence for ECLIPSE and QUARTERMASTER. Keep the four writers disabled until their cutover and accuracy gates, provider permissions and accepted recovery checks are met.
