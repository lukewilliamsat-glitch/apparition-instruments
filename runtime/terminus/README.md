# NEXUS · TERMINUS

Final operational acceptance and one bounded stock coverage correction.

The live APEX Pages release and commercial workers are recovery/continuity
anchors. The remaining genuine engineering gap is that an active item can
have authoritative quantity without a tracking row when entered through
catalogue inventory rather than IRONCLAD's enrolment path. TERMINUS reuses
the existing `ironclad69.enrol` function and existing AFTER UPDATE stock
ledger. It enrols current positive active item counts, captures the old
count before the first item change, and handles first positive insert and
reactivation. Unknown acquisition costs stay NULL. There is no purchase,
sale, adjustment to the authoritative inventory quantity, financial
revision, notification, or provider write.

Fixtures use the exact original enrolment and stock movement routines
against disposable tables. Check both original fingerprints, preserved
quantities, identity, existing receipts, zero counts, archived and non-item
units, activation, stock addition/deduction, repeated/no-op writes,
permission denial and rollback without deleting history. Re-run the
existing NEXUS health and APEX read contracts over the exact APEX seal.
The static files are untouched and verified APEX storefront/publication
evidence is retained. All prior commercial transport and workflow tests
remain relevant because no provider operation, calculation or checkout
code changes.

Both current protected owner approvals are required, including the
preview publishing environment (which checks the live target read-only
rather than unnecessarily uploading the same static package).
Only after the approved run has passed, recheck production Pages source,
old function hashes, enabled original trigger, protected scheduler,
and private pre-release aggregates. Apply migration.sql once through
the established production migration service. Verify installed private
triggers and denied client EXECUTE; compare unchanged physical inventory,
order, finance, acquisition evidence and delivery records, excluding
only the newly created unknown-cost opening balances/movements.
Use SENTINEL/RELAY after activation and verify at least the next cycle.
If the first reconciliation post-deployment has a natural sale, assess
the real event instead of incorrectly asserting unchanged data.

Rollback removes only the new automatic entry points; opening records
and any subsequent inventory history remain authoritative. Do not delete
these records to restore the previous untracked appearance. Existing
APEX static deployment remains unchanged.

## Acceptance boundaries

- The commercial pass is complete when current provider matching,
  inventory allocation, financial calculation, refund reconciliation,
  current listing observations, job recovery, private access checks,
  and positive item pool coverage are verified.
- Unpriced acquired units, historical fee or tax coverage, unknown
  packaging, conflicting local/provider discounts and unmatched
  historical references remain distinct operator/evidence issues. An
  observed signed advertising charge is included without asserting that
  its breakdown has independently been proven complete. Do not set
  unknown evidence to zero, import historical sales twice, or adjust a
  protected local discount to force agreement.
- Pending privacy cases require their existing review pathway. An
  unmatched event is not proof of resolution; do not discard the queue.
- The dispatch poll's successful no-op does not establish outbound
  dispatch end-to-end. Verify the next real shipment with an actual
  provider receipt, never create one as a test.
- Do not add indexes just to silence informational advisories. Continue
  least-privilege private access and review password-policy availability
  separately. Public catalogue uses the existing narrow approved
  projection; changing its grants is not required for this correction.
