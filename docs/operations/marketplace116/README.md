# 116 — MARKETPLACE: CONVERGENCE

## Release receipt

| Reference | Verified value |
| --- | --- |
| Production | `95b29a49-5123-4510-977a-6ff9a8594303` |
| Application source | `engineering/marketplace116` at `1de264f0bed7c200ca788d551624b6a47e5ab6e2` |
| Protected publication and live verification | [46692547703](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46692547703) |
| Publication branch and commit | `engineering/phoenix66-preview` at `cb00068b75a72a9b65dfd8f59a15b7d032e5005a` |
| Isolated acceptance | [46691667366](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46691667366), artifact `15512051486` |
| Installed migration | `20261201163138` `marketplace116_convergence` |
| Edge | `marketplace116` v1, JWT verification enabled |
| Immediate static recovery | 115E Addendum A `c95b0352-843f-48ce-8f73-99da9ad08aab`, publication [46647345620](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46647345620) |

## Delivered and verified

The [MARKETPLACE workspace](https://apparitioninstruments.co.uk/admin/marketplace/) uses the existing sign-in and Orders lifecycle. It includes Overview, Add new orders, Sync existing orders, Product mappings, Investigations, Dispatch, Finances, Activity and Settings. Orders has channel filtering and eBay reference links. Reviewed order import and selective fee/postage reconciliation use the existing order and financial writers. SQL and provider fixtures verified private access, one-use consent, duplicate import and dispatch guards, deferred notifications, channel-only communication, signed Finances requests, historical estimate handling and the IRONCLAD invoice/payment difference. Desktop and mobile synthetic browser tests passed. The static artifact has 583 files, with 23 changed or added administration files. Protected live verification checked served bytes and private endpoints.

Eight existing component records received canonical visible SKUs, with stable component IDs preserved. Ten offers resolve to nine commercial SKUs. The two 0.047 µF single offers share one local pool. The precision pair needs two appropriately matched units and is blocked from ordinary stock allocation. The Alpha mini retains its existing individual sale restriction. Four known aliases and safe listing/variation fallbacks preserve historical matching. Genuine variation IDs must be retrieved after seller connection.

The supplied reports were used as independent reference evidence. The orders report contains 42 distinct order identities, 43 product rows and one summary row. Its summary row contributes no additional order or revenue. The transaction report contains 150 rows: 46 order, 36 advertising, 42 label, 16 insertion fee, two refund and eight payout rows. No raw report or buyer details were committed. No historical data was imported. No test orders, refunds, dispatches, emails, payments or stock movements were created in production.

ECLIPSE calculates available net revenue independently of direct costs. An empty hidden Other direct costs field no longer blocks contribution, while recorded other costs and historical revisions remain available. AI-010044 was checked read-only. Its recorded revenue basis is £3.99, with £0.10 packaging and £0.91 actual postage. With an explicitly accepted historical acquisition estimate of £0.398457 per unit and the recorded fees, the equivalent isolated fixture estimates £1.45 contribution (36.34%). Verified sale-time acquisition evidence remains unavailable. IRONCLAD retains the invoice basis and allows evidenced actual GBP payment reconciliation. QUARTERMASTER distinguishes tracked and untracked fulfilment.

## Provider setup after eBay approval

1. In the [eBay Developers Program](https://developer.ebay.com/), open the production application keyset. Confirm the required Identity, Fulfillment read and Finances scopes. Configure the OAuth accepted URL as `https://apparitioninstruments.co.uk/admin/marketplace/` and use the generated RuName. Complete [eBay marketplace account deletion/closure requirements](https://developer.ebay.com/develop/guides/sell/marketplace-user-account-deletion) before connecting. Standalone deletion callback registration and processing are pending.
2. In Supabase → Edge Functions → Secrets, configure `EBAY116_CLIENT_ID`, `EBAY116_CLIENT_SECRET`, `EBAY116_RUNAME` and `EBAY116_SELLER` for the genuine UK selling account. Use separate `EBAY116_SANDBOX_*` secrets for sandbox. Set `EBAY116_CUTOVER` to the approved ISO timestamp for new manual imports only after reviewing existing local orders. Set `EBAY116_SIGNING_PEM`, `EBAY116_SIGNING_JWE` and `EBAY116_SIGNING_EXPIRES_AT` from the genuine UK Finances key. Keep secrets out of Git and chat.
3. Open Marketplace → Settings → Connect or reauthorise eBay. Confirm the displayed UK seller, then read one bounded order range and signed Finances evidence. Check Product mappings, shared stock exposure, exact variations and the proposed cutover. Review genuine orders in Add new orders and Sync existing orders. Review a provider-observed status change in Dispatch and the linked shared Order. Use ECLIPSE, IRONCLAD and QUARTERMASTER to inspect the retained local evidence.
4. Use eBay Messages for permitted dispatch follow-up. The durable review queue records newly observed transitions and Send later without sending anything. Extra send is disabled until a permitted, verified transactional route exists.

## Operational limits and recovery

No genuine seller, signed API response or live provider variation identity has been verified. The owner reports that the new developer account awaits approval. Order retrieval, order import, financial retrieval, financial reconciliation, external dispatch and listing quantity automation are independently represented and all off. Scheduled retrieval and live listing/dispatch write activation are still outstanding. Manual import requires a verified seller and configured cutover, and ordinary imports exclude unsupported, already fulfilled, refunded, matched-pair or unresolved orders. Provider Finances evidence is limited to the last 14 days in this release. Payouts, insertion fees, and refunds requiring ledger review are surfaced as evidence. They do not post new revenue or refunds. Stock, checkout, packing and accounting safeguards remain authoritative.

The immediate recovery is static rollback to 115E-A. Preserve the compatible private tables, stable IDs, SKU aliases and any subsequent genuine order/financial transactions. Read [CURRENT-STATE.md](../../../CURRENT-STATE.md) before any resumption.
