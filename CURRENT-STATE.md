# CURRENT STATE — Apparition Instruments

Updated 1 December 2026. Read this before historical handovers.

| Reference | Verified value |
| --- | --- |
| Current release | 115E Addendum A — ECLIPSE and IRONCLAD operational simplification |
| Production | `c95b0352-843f-48ce-8f73-99da9ad08aab` on `apparitioninstruments.co.uk` |
| Source | `engineering/eclipse115ea` at `70b80cc63ab6d9ff975d527fe274da7ea25b82c0` |
| Protected publication and live verification | [46647345620](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46647345620) on `engineering/phoenix66-preview` at `a6f28c768b80e5a9532931f9cc88e1d8303ff0c8` |
| Isolated acceptance | [46646975916](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46646975916), sealed artifact `15488555637` |
| Installed migration | `20261201123137` `eclipse115ea_weighted_landed_costs` |
| Immediate application recovery | 115E `547a501d-dbcc-4f7d-b8f3-77480a43ad8b`, source `a01b3c7c9d23ffc3a92c78488f3667380e2168f4`, publication `46641845775` |

IRONCLAD shows the weighted landed rate and evidenced stock coverage in the inventory overview. ECLIPSE uses original order costs first and new frozen weighted rates where the stock transaction and saved BOM support them. Partially evidenced or pre-release pools may require explicit estimated reconciliation. QUARTERMASTER completes packing independently of postage or finance and links back to the Order. ECLIPSE is the everyday entry point for actual postage and the three other financial inputs. Financial revision history is reachable through Financial audit.

| Order | Verified packaging | Recorded actual postage | Acquisition |
| --- | ---: | --- | --- |
| AI-010044 | £0.10 | £0.91 in QUARTERMASTER, with a persisted command receipt | Verified sale-time cost unavailable |
| AI-010046 | £0.10 | £0.91 in ECLIPSE revision 1 | Verified sale-time cost unavailable |

Each sale contains one `cde-022`. Live IRONCLAD readback returned £0.398457 per unit across 115 costed units. ECLIPSE offers that rate as an explicitly selected historical estimate. Neither order was changed. No postage retry is required for either reference.

Live packaging failure root cause was the shared Admin transport allowlist rejecting the evidence RPC before dispatch. The scoped allowlist is corrected. Optional acquisition projection errors no longer block packaging/postage. No artificial orders, stock movements, accounting entries or payments were made.

Next action is normal-use review of the addendum. 116 MARKETPLACE CONVERGENCE awaits separate authorisation. Existing 115D model rights, push/pull and partial-split deferrals and Workshop secure photography remain open.
The recovery is a static application rollback. Preserve compatible additive database state and subsequent financial records.

[Release receipt](docs/operations/eclipse115ea/README.md) · [Release register](docs/operations/astra-succession/02-RELEASE-QUEUE.md) · [Task register](docs/operations/astra-succession/03-ENGINEERING-WORKSTREAMS.md) · [Prior 115E receipt](docs/operations/eclipse115e/README.md) · [Resource Efficiency Directive](docs/operations/astra-succession/07-OPERATING-POLICY.md).
