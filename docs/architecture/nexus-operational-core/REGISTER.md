# NEXUS Operational Core · isolated engineering register · 14 December 2026

[Scope](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/nexus-a/docs/architecture/nexus-a/AUTHORISATION-OPERATIONAL-CORE.md) · [prior B1 register](../nexus-b1/REVIEW.md) · [independent findings](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/nexus-b1-independent-review/docs/architecture/nexus-b1/WIZARD-ADDENDUM-A.md)

## Review checkpoints

Branch `engineering/nexus-operational-core` from B1 continuity `df26178ab67d95c200d34d1150dc7ea3ca44d90b`. Application and production unchanged. Current owner is Wizard V5 for independent review. Feature freeze active. No production permission is implied.

- [5330d5a3f63c74fc3a107825faeaffe1068ecf1e](https://github.com/lukewilliamsat-glitch/apparition-instruments/commit/5330d5a3f63c74fc3a107825faeaffe1068ecf1e) contains the assurance, Forge and joint acceptance seals. Native PostgreSQL 17 jobs 151749512389, 151749513324 and 151749513042 passed respectively. The overall run is red because the first Chain assertion compared int8 text '2' against JS number 2 in job 151749513239.
- [c20f8219c61ea84f6bd2d7539785d42905f5a8bf](https://github.com/lukewilliamsat-glitch/apparition-instruments/commit/c20f8219c61ea84f6bd2d7539785d42905f5a8bf) contains the separate Chain seal. A fixture count is cast to int, additional historical RPC tests are included and only the affected job reran (151750624969). The Chain candidate SQL matches the earlier composition artifact byte for byte. No B1 source or static bundle changed.
- Downloaded each GitHub ZIP, verified the outer SHA-256, SOURCE and all SHA256SUMS entries. Use the named individual packages, not the combined fixture as an installer.

| Package | Run | Artifact | ZIP SHA-256 |
| --- | --- | --- | --- |
| together | [49316964616](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49316964616) | [16769186284](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49316964616/artifacts/16769186284) | `7499b27a24fcea7a1c48321303ed9e156e8634d04e5e08dbfc9a882b779397b3` |
| assurance | [49316964616](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49316964616) | [16768191832](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49316964616/artifacts/16768191832) | `99517666a6d9ae4ddfdfe2bc55fe72d36bca4e79c57e913c3f345a229110748a` |
| forge | [49316964616](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49316964616) | [16766408217](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49316964616/artifacts/16766408217) | `c2c05944095582efab29065159e8af34cc845a551148d112020929b763720a8a` |
| chain | [49317278950](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49317278950) | [16767971854](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49317278950/artifacts/16767971854) | `de8792e6462d8e773b47573262e27bf2a9b89d56b6349d12772b432495b94205` |

Each ZIP contains source archive, commit identity, native output and checksums. Assurance adds comparison.json. Forge and Chain add separate candidate.sql and rollback.sql. Complete source changes relative to the B1 continuity tip follow.

- `.github/workflows/nexus-core.yml`
- `runtime/nexus-core/assurance/billing.mjs`
- `runtime/nexus-core/assurance/domain.sql`
- `runtime/nexus-core/assurance/legacy/commercial-date.mjs`
- `runtime/nexus-core/assurance/legacy/economics-v2.mjs`
- `runtime/nexus-core/assurance/legacy/economics.mjs`
- `runtime/nexus-core/assurance/test.mjs`
- `runtime/nexus-core/chain/candidate.sql`
- `runtime/nexus-core/chain/fixture.sql`
- `runtime/nexus-core/chain/history-fixture.sql`
- `runtime/nexus-core/chain/history.mjs`
- `runtime/nexus-core/chain/rollback.sql`
- `runtime/nexus-core/chain/test.mjs`
- `runtime/nexus-core/db.mjs`
- `runtime/nexus-core/forge/boundaries.mjs`
- `runtime/nexus-core/forge/candidate.sql`
- `runtime/nexus-core/forge/fixture.sql`
- `runtime/nexus-core/forge/rollback.sql`
- `runtime/nexus-core/forge/test.mjs`
- `runtime/nexus-core/together.mjs`

Continuity-only follow-up changes CURRENT-STATE.md, docs/architecture/nexus-b1/REVIEW.md and this register. No dist, provider, Edge, ACL expansion or deployed infrastructure changes.

## P0 · Assurance

- Reuse the independent corrected B1 seal 16765600763. Frozen B1 setup plus assurance/domain.sql pins the affected actual IRONCLAD actor, integer, weighted, order line, projection and cost reader functions in a reduced schema. No production rows copied. Legacy commercial date and economics modules from the held bundle run beside the B1 RPC in a repeatable-read, read-only comparison transaction. Use a fresh disposable loopback database named nexus_fixture for each entry, as shown in the workflow. Fixture SQL includes simulated roles and test doubles. Never apply any fixture to staging or production.
- Synthetic 260 rows. 222 retained 145p estimated contribution. 37 missing packaging results became 145p estimated, one became 150p estimated. Packaging total 375p across 38. Report excludes one classified Direct test, includes archived commercial evidence, preserves 103740p gross fixture cash after refunds and reports 37560p estimated contribution on 259 records. Per-row saved revision, basis and document matched. Report and detail evidence hashes matched. This compares the legacy saved document calculator with B1 projections, not live seller books.
- No hosted comparison. Staging lacks watchtower_b.test_orders, marketplace116a.order_archive, quartermaster79.historical_packaging and ironclad69.order_average_cost. No authorised compatible development branch available. Requires an approved isolated compatible schema with authenticated PostgREST and application transport. Reuse prior B1 Chromium evidence only for unchanged paths. The recorded 66 orders, 60 paid/refunded, 57 financial records, 38 gaps at 375p, eight missing ad categories and 28 unattributed charges are unchanged baseline evidence, not fresh findings.
- Private diagnostic factory takes host-only owner, bound production seller, verified order and signed GET adapters. Exact ref, order filter, 100 per page up to six pages, no write action. Failed and empty responses remain unavailable or unknown. Owner denial, fixed request and failure exercised with injected fixtures. Existing deployed Marketplace actions can persist reconciliation state. An approved read-only host binding using the existing signer, real owner session and independent review of genuine billing shape are outstanding. No signed live request, attribution, recovery or endpoint deployment.

## P1 · Forge contracts and compatibility

- IRONCLAD repository weighted RPC in admin/ironclad/repository.mjs retains the actor and 100-component guard. Its existing mapping now uses private ironclad69.nexus_stock(text). Keys units, costedUnits, unitMicro remain. Adds onHand from inventory, reserved from held lines, protected as remaining DOMINION exclusions, available as physical less unavailable, consumedDominion from consumed provenance only and balanceDelta against batches. No second deduction of picked units. No claim that consumedDominion covers pre-DOMINION sales.
- Costed remaining units require a linked received or partial purchase, matching receipt and line, nonnegative cost, sound quantities and no opening evidence. Sum remaining times batch cost divided by original batch quantity, then divide by covered remaining units and round once at 10000 micro per penny. Partial coverage is labelled. Unbalanced quantities suppress the rate. Unpriced returns do not dilute costs. No inferred receipt for opening counts. The rate is always an estimate for current financial reads. Existing sold snapshot writers retain their separate historical policy.
- Private ironclad69.nexus_acquisition(public.orders,jsonb) owns B1 line resolution. Returns document, traces, material and issues. Distinguishes unknown, material_only, estimated_landed, verified_landed and exact_historical_allocation. Reuses exact and constituent traces, saved lines and item-hash-bound frozen costs. No current fallback for explicit dominionSetId or other protected selections. Existing historical amounts and payments are never rewritten.
- Native evidence includes actual ironclad69_write partial/full receive and replay, stale adjustment, unpriced return, corrected count, 403333 micro weighted rate and later 533333 with frozen 40p unchanged. Price change was injected in a fixture, not a new purchase edit writer. W1–W4 passed with native constituent snapshots and a landed positive control. DOMINION reserve, expiry release, guard, tracking and consume used pinned routines. Two connections observed actual database blocking before the losing last-unit request was refused. Amount mismatch, failed settlement rollback, paid replay, conflicting event, negative count and measured set isolation passed. Payment boundary is a test double. Set membership was seeded. No claim of provider or physical acceptance.
- Retained writers include purchase edit, receipt correction, stocktake, measurement and set creation, legacy weighted_pool for frozen snapshots, DOMINION and Stripe. The existing financial save validator and legacy command63_financial_evidence are unchanged. Do not retire these until write-side parity and independent approval. No checkout rewrite, new reservation authority or automatic commercial writer.

## P2 · Chain contracts and compatibility

- Private quartermaster79.nexus_fulfilment(public.orders) returns orderId, packaging, shipping, issues, orderStatus, payment, trackingRecorded and a SHA-256 revision over the relevant packing, postage, history and order state. It exposes no tracking string. Actual packed batch and actual postage take precedence. Historical estimates retain their state. Missing remains null. Conflicting overlapping sources block contribution under B1. Saved signed shipping and manual amounts stay intact. No new save prerequisite.
- Both packages plug into eclipse_finance.nexus_b1_row, so command63_financial_nexus detail and report use the same evidence before redaction. The held B1 Orders/OVERSEER, ECLIPSE and OMNISCIENCE readers inherit the contract. QUARTERMASTER remains the command authority. Its route, receive, complete and historical RPC are exercised in isolated fixtures. No changes to the administration shell, dispatch, return, Marketplace, save or payment writers.
- Tests cover synthetic AI-010051, 38 estimates totalling 375p, missing evidence, purchase replay, invalid parcel, consumed material once, conflicting replay, signed-source preservation, changed postage fixture and protected conflicts. Two accounted historical assignments, protected skips, stale preview, single 11p validated adjustment with one stock movement, replay and request audit passed. Workshop access/mode adapters are doubles. Refunded/dispatched status blocks repacking and stale saved basis goes to review. No automatic restock or reversal. Correction and refund state changes were simulated, not a full end-to-end returns, correction writer or carrier test.

## Dependency and recovery

- Independent starting point is the accepted B1 Addendum A plus its documented prerequisites and matching existing domain functions. Assurance adds no migration. B2 and B3 each require B1, neither requires the other. Private functions use invoker rights, empty search path and revoked external execution. Existing facade replacement preserves its ACL. Check exact domain definitions, owners and schema against the target before any separately approved installation.
- Review only the root candidate.sql in each individual ZIP. Forge SHA-256 45fbd9236ff3d9d70a36ff9762fce9baff60cc62224f86cdab0afa5f1b751400. Chain SHA-256 67bbeed4230b98f7567c28aa7952b0b1d40f60adc01b2b28abc72e15e85a52d9. Both transactional patches require exactly one matching source block. Stop on drift. No data backfill.
- In a disposable review database take the pre-change function definitions and ACLs, apply the chosen candidate with stop-on-error, compare report/detail and check role denial. Reverse with that same artifact's rollback.sql, then check definitions, grants and baseline outputs. Reverse most recent first. Combined native tests verified both installation orders, removal of the outer package preserving the inner result, full baseline restoration and anon/nonmember denial. Production Pages ca8ad19e-ed1f-4fbe-9944-25e0f15f29c1 and existing recovery stay unchanged.
- Next step is Wizard V5 independent assurance. Hosted comparison, live billing and residual legacy writer coverage remain open. No B4/B5 expansion. ANCHOR health and workbook reconciliation remain separately tracked.
