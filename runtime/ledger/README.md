# SENTINEL III

This Pages release changes the IRONCLAD and Marketplace admin clients only. No migration, worker activation or scheduled write is part of this release. The relay database rehearsal runs in a disposable CI database.

## Operator checks

- In IRONCLAD open Acquisition review. Reconcile inconsistent balances first. Outside tracking includes inactive components. A cost gap counts units, not an estimated currency loss.
- Inspect evidence compares current stock, history and outstanding purchase lines. An upper bound does not prove a purchase belongs to this stock. Check the original supplier evidence, receipt date, quantity and entry before confirming. Leave unknown costs open if evidence is missing.
- For a delivery already counted, use Review counted stock. It uses the existing server-validated receipt path. A partly consumed entry is ineligible. Do not receive it again as new stock. Refresh after a conflict or ambiguous response and check history before any further action.
- In Marketplace open Dispatch. The view uses recent activity. Absence of a receipt cannot prove an order is unfulfilled. On the next genuine shipment compare the order with eBay and refresh. Check holds with the seller record before any retry.

## Release

Use the pinned SENTINEL II Pages archive in nexus-ledger.yml. Extract static.zip into static in a clean checkout. Run node runtime/ledger/build.mjs once, then node runtime/ledger/logic.test.mjs and node runtime/ledger/journey.test.cjs with Playwright and CHROME configured. The browser fixtures intercept requests. CI checks the seven file hashes and preserves every other file in the parent manifest.

After protected approval verify Pages readback. If needed restore the pinned prior Pages deployment using the existing production rollback process after verifying it is still the immediate predecessor. A Pages rollback does not reverse operator transactions.
