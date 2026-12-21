# FOUNDRY and VELOCITY release

Pages is gated and has no database credentials. The current procurement path remains usable while the new RPC is absent. Only activate manufacturing after owner approval and verification of the sealed Pages deployment.

## Database activation

* Compare the reviewed storage.sql digest with the release. Check that the existing weighted_pool function still matches the embedded definition. Apply storage.sql as a single migration through the existing migration service. It checks that precondition and aborts on lock timeout. Run no fixtures against a real account.
* Check the new tables are empty, the anonymous role has no execute privilege, a non-admin is denied and the admin list returns existing item components. Compare stock, purchase and movement counts and weighted pools against the preflight, allowing for independent sales. No historic order, receipt or opening count is rewritten.
* The manufacturing recipe is separate from the customer kit resolver. An output SKU is the same finished item sold through both storefronts. Raw stock can be inactive. Select the actual raw parts and save a recipe per product. One capacitor and one resistor are required except for explicitly confirmed capacitor-only builds. Save a revision to change future builds.
* A purchase draft pre-fills raw lines and a recipe reference. Adjust quantities and supplier details against the invoice. Receiving adds loose parts. Preview only newly completed good units, enter waste with a reason and confirm once. Shared inventory movements still use the central hold guard and tracking triggers. A stale preview must be refreshed. Repeat an uncertain request with its original reference or check recent builds before submitting again.
* Units with incomplete input coverage stay uncosted. Waste is logged outside the finished acquisition value. The run stores each weighted unit cost in millionths of a pound, with the overall legacy evidence rounded once to pence. Pooled sale accounting retains that precision. Existing historical snapshots are untouched. Inspect or measure completed output separately in ARTIFICER. QUARTERMASTER continues to consume finished items through the existing order and packing paths. No automatic certification or dispatch occurs.
* The isolated check covers protected stock, mixed cost, failure after deductions, duplicate submission and selling two finished units. No live test build is required.

## Recovery

* Previous Pages deployment is fbef786c-5b30-4198-8bbf-cadeb8e4acb4 at 0f2d047785c0caa13d97e4d0f37b352e9833f4ad. Restore it using the existing Pages rollback control if needed. Check canonical source and readbacks.
* For database rollback after activation, use rollback.sql in a controlled window. It stops the new RPC. With empty history it restores the original pool function and removes the additions. With any recipe or run recorded, it keeps all history, evidence protection and costing intact. Resume by reinstating only the reviewed RPC and its grants in that case. Never reverse physical stock by deleting records. Reconcile exceptions using the existing stocktake workflow.
* Public photos are WebP renditions bound to the exact source identity in catalogue_delivery_v2. Changed photos fall through to the existing photo reader. Fontsource variable Latin fonts are distributed with their original licences. Home and Workshop show approved stills until exploration starts the 3D scene. The continuous Workshop signal remains independent.
