# 115E Addendum A — operational simplification

Published and verified on 1 December 2026. [Current production, source, workflow and recovery](../../../CURRENT-STATE.md).

IRONCLAD weights the landed costs of eligible received batches by their remaining quantities, carrying known and total unit counts separately. The pool reads the existing acquisition, consumption, return and correction state. The receiving ledger supplies the recorded landed amount. Unreceived, cancelled and uncosted values do not enter the average. Existing acquisition batch and measurement records remain intact.

When a new paid order is fulfilled, its frozen order BOM and the pre-consumption pool recorded in the stock transaction provide the weighted order cost. Individual lines and saved pair, assembly, harness or kit BOMs use their actual constituent quantities once. Existing verified cost snapshots take precedence. Legacy orders with incomplete valuation history do not receive a fabricated historical rate. The current rate can be selected as an explicitly labelled estimate and persisted by the usual audited save. An absent or incomplete BOM or pool can still leave acquisition unknown.

ECLIPSE shows the four requested money fields and a single Save action. New manual discount entries reduce revenue. Existing included discounts and other recorded amounts retain their historical treatment. Unknown underlying financial evidence can still prevent a complete contribution calculation. Revision history is accessible from Financial audit. The packing link sits in the Order Profitability panel.

QUARTERMASTER keeps packing measurements, postal format, tracking and consumed packaging. Its ordinary workspace has no postage expenditure entry or ECLIPSE approval step. A packing command uses the existing optional estimate parameter with null. Legacy postage is available within ECLIPSE.

| Order | Verified packaging | Recorded actual postage | Acquisition |
| --- | ---: | --- | --- |
| AI-010044 | £0.10 | £0.91 in QUARTERMASTER, with a persisted command receipt | Verified sale-time cost unavailable |
| AI-010046 | £0.10 | £0.91 in ECLIPSE revision 1 | Verified sale-time cost unavailable |

Each sale contains one `cde-022`. Live IRONCLAD readback returned £0.398457 per unit across 115 costed units. ECLIPSE offers that rate as an explicitly selected historical estimate. Neither order was changed. No postage retry is required for either reference.

The observed evidence read error occurred before the network request because the finance RPC was absent from the Admin transport allowlist. The browser acceptance test exercised the real transport with an isolated response. The server allows packaging and postage evidence to return even if the optional acquisition projection errors. Both reference reads confirmed completed packaging independently of any ECLIPSE save or postage record.

Tests covered unequal landed inventory quantities and prices, cancelled and uncosted exclusions, consumption and cost changes, frozen order BOM values, separate packaging evidence, anonymous denial, four-field finance and a single save at desktop and mobile widths. A separate browser fixture submitted one packing completion with no postage or financial prerequisites and verified the order backlink. Protected publication compared changed files and critical routes with the exact seal. Production instrumentation relies on normal business use for a live new-order cost snapshot.

116 remains outside this release. Preserve the existing fee and discount document contract for the future integration.
