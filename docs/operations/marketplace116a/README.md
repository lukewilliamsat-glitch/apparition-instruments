# 116A — MARKETPLACE: REFINEMENT and Addendum A

[7 December 116B Phase A update](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/marketplace116b-phase-a/docs/operations/marketplace116b/PHASE-A.md). The notes below record the historical 116A release.

## Publication

| Reference | Value |
| --- | --- |
| Production deployment | `85b91d0d-fef3-45c9-ad74-07cca0b9a804` |
| Sealed application source | `2e1a5b91e16c7adaadb2530678fde2cce2f2c566` on `engineering/marketplace116a` |
| Protected acceptance | [46702274767](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46702274767), artifact `15517368742` |
| Protected publication and live verification | [46703063342](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46703063342), preview branch commit `0bbe09da1b611d1850f45e820da366dd2f9b12e5` |
| Database migration | `20261201172425` `ironclad_marketplace116a_operational_refinement` |
| Immediate static recovery | 116 `95b29a49-5123-4510-977a-6ff9a8594303` and publication [46692547703](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46692547703) |
| Edge | `marketplace116` v2, `marketplace116a-jobs` v1, `marketplace116a-deletion` v1 |

## IRONCLAD and QUARTERMASTER inspection

- Open [IRONCLAD → Procurement](https://apparitioninstruments.co.uk/admin/ironclad/?view=purchases). Use **Review purchase** or **Edit purchase** on the same row. New purchase order and Quick stock purchase use the same component cost, postage, total and unit cost terminology. Component cost applies to the full purchased quantity. Supplier invoice, duty, taxes, credits and evidence remain available in optional details.
- The read-only reference `3078407803444611` has 50 ordered and zero received. Component cost £14.08, postage £3.15, import duty £3.34, total £20.57, £0.4114 per component. These are the existing recorded classifications. No genuine purchase was edited.
- Unreceived purchases can be edited without a physical stock receipt. Partially and fully received purchases show a before/after financial preview. Received components and physical quantities are protected. Number changes that affect physical stock still use IRONCLAD's audited stock workflow. Supplier-scoped reference uniqueness, revision checks and replay guards apply.
- Cost edits preserve receipt IDs, measurements, reservations, movements and frozen historical sale costs. Changed receipt batch valuations flow to the remaining weighted-cost pool. Where units have already left stock, Review purchase shows a separate consumed-stock difference and an audited record of an accounting review or external accounting reference. Recording that outcome creates no second spend or ledger posting.
- In [QUARTERMASTER → Packaging](https://apparitioninstruments.co.uk/admin/quartermaster/?section=packaging), Inspect or manage packaging and Receipt history are separate actions. Dimension inputs and display use millimetres. No envelope dimensions were changed. Tracked and untracked fulfilment remain available.
- In [Orders → ECLIPSE](https://apparitioninstruments.co.uk/admin/orders/), the owner accepted AI-010044 at £3.99 net revenue, £2.54 direct costs, £1.45 contribution and 36.34% margin. The test reproduces the values with estimated acquisition evidence. Verified sale-time acquisition evidence remains unavailable.

## MARKETPLACE inspection

Open [Marketplace](https://apparitioninstruments.co.uk/admin/marketplace/). Select **Overview**, **Add new orders**, **Sync existing orders**, **Product mappings**, **Requires attention**, **Dispatch**, **Finances**, **Activity** or **Settings**.

- The dashboard distinguishes an unavailable retrieval from a returned zero. **Add new orders** preserves reviewed imports and includes the manual external order link. **Sync existing orders** searches by either reference, filters dates and status and selects one page or all eligible filtered records. Internal comparisons use 30-order requests. The browser fixture compared 73 orders through three requests.
- **Product mappings** uses live catalogue names with UK listing links and a name, SKU or category search. Listing identity, SKU aliases, revision and genuine observed variations are retained. **Requires attention** persists unresolved order, mapping, retrieval and financial issues and links to the relevant workflow.
- **Settings** persists six independent 5, 10, 15, 30 or 60-minute interval preferences. The native minute tick, secure dispatcher, durable leases and retry backoff are installed. All six settings are disabled and no genuine capability is approved. Reviewed Order retrieval and Financial retrieval are the supported scheduled operations once separately activated. Remaining automation and all outbound provider writes stay gated.
- **Finances** accepts explicit historical dates. eBay documents five years of retention, a 36-month request range limit and up to 1,000 transaction rows per page. Apparition uses 31-day windows and bounded pagination. A dense window requires a narrower selection. A missing provider period stays unavailable. [eBay Finances limits](https://developer.ebay.com/api-docs/sell/finances/static/release-notes.html) and [transaction pagination](https://developer.ebay.com/api-docs/sell/static/finances/transaction-info.html).
- The Alpha mini uses the exact eBay listing and SKU with a private transaction-scoped eligibility check. Stock deduction follows the established order controls. Website availability is preserved. The two 0.047 µF singles keep one stock pool. Precision pairs require two measured capacitors. There are no accepted measured capacitor units or prepared pairs for this offer. The existing IRONCLAD bench model stores resistance. Typed capacitance QC and exact-unit reservation/consumption are still needed for operational pair imports.
- **Dispatch** retains the popup, queue and Send later. Orders links to the queue. Extra dispatch email is disabled. The stock budget and dispatch payload contracts are fixture-tested. Provider listing type, per-offer identity and genuine outbound permissions remain unverified, and the live write transports are not activated.

## 116B activation checkpoint

The verified deletion callback and private deduplicated notification intake are deployed dormant. No keyset, notification subscription or erasure processing is active. Before activation, validate eBay's signed test callback, confirm lawful retention and erasure handling for linked and older orders and complete the controlled evidence review route. The intake stores keyed identity matches without raw event bodies. [eBay account deletion requirements](https://developer.ebay.com/develop/guides/sell/marketplace-user-account-deletion).

After developer approval, configure the production server secrets and callback verification, verify the genuine UK seller and signing, and check listing variations and rights. Keep `EBAY116_ACTIVATION_APPROVED` and scheduler credentials unset until the authorised activation step. Activate individual capabilities only after a successful genuine read and permission verification. No test purchases, stock movements, eBay orders, emails, refunds, payments or provider writes were created in production.

Static recovery restores the preceding application. Preserve the compatible migration and any later genuine purchasing evidence. The accepted 116 backend source is recorded in its release receipt if service recovery is required.
