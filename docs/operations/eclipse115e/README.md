# 115E — ECLIPSE refinement

Published and live-verified 1 December 2026. Workspace `/admin/orders/`, through the existing Order profitability panel.

## Delivered behaviour

Opening an order reads its frozen acquisition attribution through the existing IRONCLAD cost projection, the completed QUARTERMASTER consumed packaging batch cost, and recorded actual postage. It fills missing draft values without creating a financial record. Historical confirmed costs are retained. Conflicts appear in advanced reconciliation. Today's acquisition references are excluded from automatic historical costing. The frozen line-cost allocation is used where available so unit rounding cannot change its recorded pennies.

The compact editor provides Transaction Fee (£GBP), Ad fee (£GBP), Discount (£GBP) and manual Actual postage (£GBP) where required. Explicitly entered zero stays distinct from a blank unknown amount. Recorded postage is read-only; corrections and other direct costs remain in advanced reconciliation. Historical combined charges are kept intact and counted once without presenting them as a verified transaction-fee breakdown. The existing expandable financial revision history remains accessible.

The breakdown presents product and customer postage income, discounts, refunds, net sales revenue, component acquisition, packaging, actual postage, separate fee categories, total direct costs, contribution profit and margin. Discounts already included in recorded prices remain informational. An explicit additional discount uses one existing revenue adjustment, preserving the original buyer payment. No fee or stock accounting architecture was replaced.

One Save financial record action saves manual values and copied costs through the existing audited financial writer. New copied fulfilment evidence is rechecked within the transaction. Existing QUARTERMASTER reconciliation remains compatible. Saved revision, basis, idempotency and uncertain-outcome protections remain active. No historical record was mass-rewritten.

## Read-only production reference

AI-010044 has 10p consumed packaging and 91p actual postage. The `cde-022` component line lacks an order cost snapshot, constituent trace and consumed-batch provenance. The live private reader returned zero attributable acquisition rows and financial revision zero. A genuine order-to-batch attribution is required to complete acquisition cost evidence. These values were inspected without creating or editing any production financial record.

## Publication and validation

| Reference | Value |
| --- | --- |
| Production | `547a501d-dbcc-4f7d-b8f3-77480a43ad8b` |
| Published source | `a01b3c7c9d23ffc3a92c78488f3667380e2168f4` on `engineering/eclipse115e` |
| Protected publication / live verification | [46641845775](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46641845775) |
| Publication commit | `55ea8c2fbfaeba78928f4c283a1f35f0e043b764` on `engineering/phoenix66-preview` |
| Isolated acceptance | [46641395242](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46641395242), artifact `15484652946` |
| Static seal SHA-256 | `733939c2239c5f1a9f0867cd183d021bcd6e90c64d6b50ea56e59db33c514da7` |
| Inventory SHA-256 | `963c231829ef179687ab949c4a438305d39ad225dc20816f9e033a9213c2d20e` |
| Installed migration | `20261201115808` `eclipse115e_order_cost_evidence` |
| Immediate recovery | Accepted 115D `5bf07b29-f627-4f3c-bf60-35cfc0d2b271`, publication `46633914804` |

The migration creates the private Admin-authorised read projection and an internal evidence validator used by the existing save. The reader is unavailable to anon and service_role; its helper has no direct authenticated EXECUTE. Anonymous and non-Admin denial passed in isolated SQL. A live Admin-role read confirmed the reference costs without changing revision zero. Live HTTP denied anonymous access with 401/42501. Security review found the expected authenticated-definer advisory for the explicitly guarded reader, with no additional schema permission changes.

Isolated tests covered automatic costs before any financial record, original batch values, missing evidence, exact fractional allocations, postage and explicit zero, included/additional discounts, refunds, advertising, historical combined charges, duplicate prevention, idempotence, stale edits, append-only revisions and compatibility with legacy QUARTERMASTER evidence. Desktop 1360px and mobile 390px tests used the normal financial order entry point and verified a visible workspace, a single save and responsive layout.

The protected publisher uploaded once, compared all six changed files and the new evidence module against the sealed bytes, checked critical routes including Orders, and retained the permanent redirects and shared assets. Independent Cloudflare readback confirmed the exact canonical deployment and source.

## Remaining limits and next programme

Genuinely missing acquisition, postage, fee or tax evidence stays Unknown. Existing confirmed conflicts, complex fee credits and combined historical statements require advanced reconciliation. Other direct-cost evidence remains preserved there. The owner reviews the published interface through normal use.

116 MARKETPLACE CONVERGENCE will populate the existing fee categories, charge references and discount basis from authoritative eBay records under separate authorisation. No eBay connector, stock movement, payment, order or financial posting was introduced by 115E. The static recovery keeps the compatible 115E migration and any later financial revision evidence.

[Rolling state](../../../CURRENT-STATE.md) · [Roadmap](ROADMAP.md).
