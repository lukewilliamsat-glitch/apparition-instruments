# 116 — MARKETPLACE: CONVERGENCE

Engineering checkpoint. Production remains 115E-A until protected publication succeeds.

The administration workspace uses the existing sign-in and shared Orders lifecycle. Provider-facing actions use `marketplace116`, with UK Seller OAuth, separate sandbox configuration, server-only refresh and UK Finances signing. Independent automation switches remain off. Publication is separate from provider activation.

The owner evidence covered seven listings, ten offers and nine distinct canonical SKUs. The reports show 42 distinct orders, with one summary row separate from 43 item rows, and 150 financial rows. No raw reports or private customer information are included in the source or fixtures.

## Installation order

Apply and verify the additive migration only after isolated acceptance. Deploy the `marketplace116` Edge function with gateway verification. Publish the exact sealed artifact through the existing protected publication branch. Verify application routes, deployment identity and anonymous denial. The 115E-A static deployment is the immediate application recovery.

## Provider setup after approval

1. In the eBay Developers Program production keyset, register the supported UK Seller OAuth redirect back to `https://apparitioninstruments.co.uk/admin/marketplace/`. Use its generated RuName. Complete the applicable marketplace account deletion subscription or approved exemption before production activation.
2. Configure `EBAY116_CLIENT_ID`, `EBAY116_CLIENT_SECRET`, `EBAY116_RUNAME` and `EBAY116_SELLER` in protected Supabase Edge Function secrets. Use the genuine seller username or account ID. Set `EBAY116_CUTOVER` to the reviewed ISO timestamp for new manual order import. Leave import unavailable until the cutover is approved. Use the `EBAY116_SANDBOX_` prefix for isolated sandbox credentials.
3. Provision genuine UK Finances signing material and configure `EBAY116_SIGNING_PEM`, `EBAY116_SIGNING_JWE` and `EBAY116_SIGNING_EXPIRES_AT`. Rotate before expiry. Keep secrets outside Git and operator messages.
4. In MARKETPLACE → Settings, use Connect eBay seller. Verify the account, read orders and financial transactions, confirm exact variation identities, inventory mappings, and eligible order state before importing anything. Use Add new orders, Sync existing orders, Product mappings, Dispatch and Finances to review. Check actual fulfilment in shared Orders and QUARTERMASTER.
5. Use eBay Seller Hub or eBay Messages for dispatch communications until an approved transactional sending route is verified. Leave unattended imports, adjustments, listing updates and outbound dispatch off pending genuine verification.

## Evidence and guardrails

The Alpha mini potentiometer retains its local ineligibility for individual sale. The two single 0.047 µF offers map to the same inventory pool. The precision pair represents two measured units and stays blocked from ordinary stock allocation. Product and variation identity must be confirmed with genuine provider data before activation.
