# SENTINEL | Marketplace warning lifecycle

Database-only extension of HORIZON. The existing owner-reviewed five-minute reconciliation and the completion of a manual sync re-evaluate the seller's local order warnings. No provider action, extra schedule, new role, page or background worker.

## Operator behaviour

- Recheck every reason behind a warning. An unrecognised reason, changed reference, incomplete coverage, missing receipt or conflicting evidence keeps the financial item open. A successful job alone cannot close an issue.
- Match a report-confirmed organic sale to the saved zero and signed sale. Missing evidence stays unknown. Recognise the narrow HORIZON full refund only with the recorded adjustment, signed debit, fee credit, net fee, owner-confirmed advertising, audit and current revision.
- Retire both known lookup warnings for an archived order. Keep one visible if restored and still unmatched. Leave unrelated alerts alone. Exclude archived records from bulk sync. An explicit order history lookup remains available.
- The active sync list and status lookup reflect current automated decisions. Historical runs, their totals, original results and issue observations remain intact. A later contradiction reopens an automatic closure. Preserve operator dismissals of the same warning and respect a new successful provider check. The private activity log records decisions, reversals and any deferred scan.
- The authorised historical sale has two items at £3.59, already net of an 80p discount on £7.98. Pin its seller, order, reference, prior document, revision and basis. Require the matching completed provider sync, three consistent transactions, the original receipt and local net lines. The standard writer can then save £7.18 customer gross with 80p included, once. No other values change. This does not verify a protected fee estimate or promote advertising coverage. All other protected price discrepancies remain manual.
- The ordinary planner and writer retain their lease, authoriser, privacy, exclusion, revision, integrity and receipt gates. Only the sealed proposal needs extra locks. If its evidence expires or changes, the issue stays open. No financial entry is made by installing the migration.

## Protected release

Run the existing protected GitHub workflow against the pinned MASTERCRAFT Pages release. Both owner reviews, a successful run and exact target readback precede installation. Confirm all file digests and apply only `migration.sql` as one transaction. `fixture.sql`, `prior.sql` and `check.sql` are restricted to the disposable CI database.

Check the private plan, the next normal five-minute job, the canonical before/after revision, order and stock invariants, closure activity and an unchanged second cycle. Check for new open warnings and any `sentinel-deferred` entries. The existing advertising attribution review is independent of discount reconciliation.

For rollback apply `rollback.sql` as one transaction. It checks all modified entry points, restores prior code, reopens automatic closures and retains human decisions, historical receipts and committed accounting. Reversing an approved accounting correction would require a new audited revision.
