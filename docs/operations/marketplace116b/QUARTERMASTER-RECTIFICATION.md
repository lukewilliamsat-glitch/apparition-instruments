# 116B QUARTERMASTER integration rectification

## Production baseline

MARKETPLACE v20 import and one-order sync accepted by the owner. Its two retrieval intervals were independently verified at 60 minutes. Four automatic commercial writers remain disabled. Pages deployment `d7e54c78-d97f-447f-bf10-5d8014bd0856` is the immediate recovery point for this change.

## Engineering checkpoint

Completed orders without packing evidence were using a route that requires the active fulfilment marker. The replacement entry asks the server whether an order belongs in active packing, historical review, a verified packing record or an explanatory state. The historical register records the current evidence date and does not change order status or create a pack. It estimates costs from evidenced current packaging batches, or records a supplied verified GBP amount and its evidence on an individual order.

A separate historical movement type records explicit batch-backed adjustments, after a preview and under the same stock locks as active packing. The order lock and unique historical record protect against duplicate consumption and preserve existing financial evidence. ECLIPSE reads the historical values from the same evidence contract as normal consumed-packaging costs.

The isolated SQL check covers three sales channels, existing and absent records, stock adjustments, replay, confirmed and estimated costs, protected evidence and server access. The integrated browser test covers the sealed v20 application in a fixture environment. Production migration and publication depend on passing the protected gate.

## Owner acceptance after publication

From a completed eBay order in Marketplace, open its Orders record and choose the packing link in ECLIPSE. Review the order's historical packing workspace. Use QUARTERMASTER Historical packaging for a bulk preview. Choose stock already accounted for unless there is specific evidence to reconcile a purchase batch. Apply a preview only for genuine business evidence.
