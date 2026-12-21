# IRONCLAD III

The protected Pages job changes only Procurement, its entry module and the admin page revision. It has no database migration step. The editor requires the new preview response to apply corrections.

After owner approval and Pages verification, compare storage.sql with the Actions digest. Check current purchase totals, stock, movement and pool fingerprints and apply only storage.sql via the migration service. It replaces the existing admin function in place, checking the previous function and allocation planner first. Verify grants and compare the fingerprints again. Never run fixtures in production.

In Procurement open Edit purchase. Enter the corrected invoice details, check actual payment and explain the change. Preview correction or Preview void. Voiding acts on the saved order and retains its reference, receipt records and audit history. It makes no refund. A cancelled order cannot be edited.

Physical stock stays fixed. Unchanged lines retain receipts. A change of component, removal, explicit unlink or a quantity below the receipt count releases all receipt links for that line. Any remaining units retain their identity with unknown cost. The original links and amounts remain in the private audit. Replacements start at zero received. The order reopens for outstanding quantities. Use Review purchase and Record purchase for stock already counted to attach evidence to eligible uncosted loose stock. Only receive actual new deliveries. Use Stock control separately if the physical count is wrong. Never recreate historical builds to move costs. Review consumed differences in purchase history. Existing orders, manufacturing snapshots and measurements stay intact.

To revert, restore the preceding Pages release and apply rollback.sql only after verifying this is still the active function. It restores the previous editor and leaves posted corrections in place. Use another reviewed correction for data changes. All other SQL files here are disposable tests.
