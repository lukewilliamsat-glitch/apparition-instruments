# AUTONOMY — exact maintenance release intent
Owner has explicitly authorised deletion of AI-010037 twice in chat. This intent is restricted to that single archived test order. It is not a general exception to commercial deletion policy.
 
## Accepted fixture
Run 49568079508, source b1216a003bb8f5b7bc396d3092071b0175a23a2c, completed success. Exact removal, stale-state rejection, replay and preservation of unrelated orders and stock history exercised on synthetic relationships. Actual production transaction not yet accepted.

## Live release basis (15 December 2026)
Order fingerprint 47f91b75cbc8e15283fefb7bfb48d487; archive ffb54611f4b5eaf63cd15815cbcb8ca2; six sync rows a08734b29baedc46642ee33538aa41ff; historical packaging ba7487efc730d5a8c02f206b15de0db6; movement aef1ffbd869daea81ce115e893709315. Fingerprints are private integrity checks, not identity evidence. Freshly compare all five before any transaction. One unfinished parent sync started 8 December 11:17 UTC, no lease, no outcome or finished timestamp on target row. Must prevent resumption during cleanup, preserve shared sync parent and other order rows; verify its take/lease path before execution.
 
## Approved scope requested
- Exact order reference only, archived, owner-attested test, no buyer or provider link, no Stripe reference; verify all 39 dependency counts, further unstructured reference checks and unchanged source.
- Remove order, archive, six matching sync records, historical packaging record. Preserve stock movement, batch and quantity; detach movement's nullable order reference, preserve original order reference and movement linkage in maintenance audit. No automatic replenishment, financial refund or provider call. Do not claim physical stock correction.
- No changes to existing deletion gate, actor impersonation, unrelated records, financial docs, privacy notifications, automation toggles or service privileges.
- Execute only after exact maintenance transaction reviewed and tested, recorded owner approval in existing protected production environment, verified genuine owner/maintenance actor and recovery evidence. No direct ad hoc deletion. Abort on stale state, new dependency, active lease or unexpected effect. Verify live readback for exact order absence, retained movement, unrelated orders, no new effects. 
- Approval-only workflow is NOT a deployment or authorization to apply arbitrary SQL; it records scope. A final transaction and rollback/recovery evidence are still needed.
