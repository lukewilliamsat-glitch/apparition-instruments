# OMNISCIENCE II

Open **COMMAND → Overview → Financials → Channel pricing**. Pick a reporting period, then a product. The planning panel appears immediately below the period controls. An IRONCLAD link can preselect the exact SKU and product ID. A product absent from the period opens as a manual scenario. Where several variants match a partial link, select the right record manually. **Open purchasing** passes the product ID and SKU together when both are available. Records without a SKU use the product ID alone. No prices or costs appear in the link.

## Interpreting the historical figures

The workspace reuses the existing reconciled financial projection. It requests no additional customer records. Its scope covers paid GBP website and eBay orders. Test orders, archived payments, other currencies and other channels stay outside the planner. Missing evidence or a period beyond the 500-record projection limit leaves manual comparisons available without attributing results to products.

The historical key combines product ID and recorded SKU. Changing a SKU or reusing a product ID therefore preserves separate histories. Related identifiers are displayed alongside the selection. A missing SKU can be shown by product ID, but it cannot automatically match a newly named variant.

Gross units and line sales include mixed orders. Only complete single-line orders receive contribution, including the effect of refunds. Estimated, provisional, held and unresolved evidence stays separate. The review list ranks each product and channel by the total shortfall from the entered contribution target on covered orders. Its initial £0 target identifies loss-making groups. A group with no complete orders remains unranked. The margin target applies to scenarios only.

The form proposes prices from each channel's average recorded line sales per unit, and acquisition cost from the combined unit-weighted average. Both suggestions use complete, non-refunded, single-line orders of the exact selected variant. They are rounded to the nearest penny. Check the current acquisition cost, pack size and desired list prices before using them. Selecting a different product resets prices and acquisition while leaving the other scenario assumptions in place.

## Modelling a sale

1. Enter the acquisition cost of the selling unit. For a matched pair use the cost of the pair. Enter quantity, packaging and any extra direct costs. The latter two apply once per order.
2. Enter each channel's price, actual and buyer postage, percentage fees, advertising and fixed fees. These are explicit assumptions. No live fee schedule is inferred. Enter zero only for a cost known to be zero.
3. Enter the minimum contribution and percentage margin. To model the welcome offer on an eligible website order, select **Try APPARITION10**. This replaces the simulated website discount. It cannot configure the campaign or issue a claim.
4. Inspect the delivery threshold and rate limits. Set volume and total overhead for the period. Export the comparison before reloading the period. The export uses the existing CSV safeguards and includes inputs, channel results, price floors, ad limits and volume projections.

The model works in integer pence and basis points. Percentage discounts round to the nearest penny on the item subtotal and preserve a penny per selling unit. A blank threshold keeps buyer postage. A threshold of £0 gives free delivery. Thresholds apply after discount. Combined percentage fees and ads round up on the customer payment including postage. The intended targets apply after those deductions, the fixed fee and the direct costs.

The minimum unit price is the first valid penny price satisfying both targets. It is calculated separately in the paid and free delivery bands because crossing the threshold can reduce contribution. Test the desired price even when it exceeds the minimum. The maximum ad percentage replaces the ad input while preserving both targets. The suggested free delivery point is the first discounted spend at which all same-product quantities from that spend through 99 units meet both targets under free delivery.

Volume projections assume identical orders with the same charges and deduct the period overhead once. The output is a planning estimate. It excludes any costs or tax not entered. Different basket mixes, carrier price bands, discounts, refunds and varying provider fee schedules require separate scenarios. The planner neither changes any catalogue, campaign or accounting data nor sends anything to a provider.

## Verification

From a built release tree, run `node runtime/commerce-planning/tests/omni.mjs` and `node runtime/commerce-planning/tests/omni-ui.cjs`. The latter needs Chromium in CHROME and Playwright on NODE_PATH. It uses intercepted local files, synthetic data and an injected read-only repository. No live checkout, order, customer address, external request or authenticated provider session is required. Review captures are written under `review/omni/`.
