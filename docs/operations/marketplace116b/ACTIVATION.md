# MARKETPLACE 116B — Activation checkpoint

Updated 7 December 2026. Authorisation remains open while eBay verification and consent are pending.

## Verified production

| Layer | Live and recovery |
| --- | --- |
| Pages | `7d4a882b-f2b1-40f7-b9e2-963478159378`, source `524a5dac25573fbb75a62ce93a4ad704f0409164`, [protected publication and live verification 47850829249](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47850829249). Immediate recovery `53ac710c-3538-4ed1-9abe-4f4e885462ac` on `df5803c92b4aaefab8721c312af07731aa2e2c72`. |
| Marketplace Admin backend | `marketplace116` v8, JWT required, additive migration `20261207150932 marketplace116b_private_operator`, [protected gate 47850431914](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47850431914). Recover the prior [byte-matched v7 Admin source](https://github.com/lukewilliamsat-glitch/apparition-instruments/tree/c72d78c8313bcee844f03fd282cafb3016c82d4c/tests/marketplace116a/edge) with provider bundle fingerprint `0a11036cd38c9016b126195b0a8a27fc1e58bbdadad5a89a891a661c3d5f6fe7`. Keep the compatible migration installed during a Pages or Edge rollback. |
| Callback | `marketplace116a-deletion` v8, exact Phase A callback with temporary Boolean-only runtime proof under [protected gate 47847768609](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47847768609). The diagnostic trigger expires 7 December 2026 at 15:55 UTC. Restore the Phase A source sealed against artifact `16068574050`, provider v7 bundle fingerprint `63d2ff09ba4aee1038f752ba88ca53fe00a4a0d0c4ce0bb3441c53e36cb7dc12`. This creates a new provider version. Record that version after restore. Phase A migration `20261207143032` remains installed. |
| Acceptance | [47850147023](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47850147023), sealed artifact `16072517385`. Isolated privacy roles, signed-case closure gate, known UK identity and refresh, and commercial write denial passed. Live protected publication compared the two new Marketplace files, checked public commerce routes and confirmed denial of anonymous requests to private RPCs. |

The production callback returned generic HTTP 404 without a redirect. All five settings were visible in the correct project. The enabled flag and nonblank App ID and Cert ID passed. The verification token and deletion salt failed their runtime format checks. The live SHA-256 comparison has not run because validation failed before the challenge handler. Isolated Phase A digest, original-byte signature, invalid-signature rejection and replay fixtures remain the acceptance evidence. Live unsigned requests fail closed. No values, fragments or secret digests were recorded.

The Privacy tab uses existing Admin membership and the private intake. It shows timestamps, status, a case identifier and counts only. A signed test can be closed with operator confirmation and an internal reference if it has no linked or redacted orders. An ambiguous receipt stays open. Genuine cases use the existing [account-specific review and retention procedure](PHASE-A.md#private-cases-and-erasure). The website does not perform automatic erasure when a notification arrives.

## Owner setup

1. In [production Edge Function Secrets](https://supabase.com/dashboard/project/acdxpxvksvdwfajntzfx/functions/secrets) correct `EBAY116_DELETION_VERIFICATION_TOKEN` and `EBAY116_DELETION_SALT`. Use two separate randomly generated 64-character values made from letters and digits, entered as raw text without spaces or quotation marks. Keep the token for eBay. The salt stays in Supabase. The other three existing checks passed.
2. In [eBay Developer Application Keys](https://developer.ebay.com/my/keys), select Production and follow **Notifications → Marketplace Account Deletion**. Leave the exemption off. Save the endpoint `https://acdxpxvksvdwfajntzfx.supabase.co/functions/v1/marketplace116a-deletion` with the same verification token. eBay tests the exact URL when saving. After the save succeeds, choose **Send Test Notification** once and record the time and portal outcome. Use the [eBay notification procedure](https://developer.ebay.com/develop/guides/buy/marketplace-user-account-deletion) if the portal reports an error.
3. In the same Production keyset open **User Tokens → Get a Token from eBay via Your Application**. Set **Auth Accepted URL** to `https://apparitioninstruments.co.uk/admin/marketplace/`. If the form requires an Auth Declined URL, use the same Marketplace URL. Where requested, use the site privacy policy linked from the storefront footer. Save the OAuth RuName in Supabase as `EBAY116_RUNAME` and the exact intended UK seller username or immutable ID as `EBAY116_SELLER`.
4. In [Marketplace Privacy](https://apparitioninstruments.co.uk/admin/marketplace/#privacy), refresh and confirm the signed test only when the time and the eBay test receipt identify a single corresponding case. Use an internal reference such as `PRIV-EBAYTEST`. Genuine and ambiguous cases stay open. In [Marketplace Settings](https://apparitioninstruments.co.uk/admin/marketplace/#settings), select Production and choose **Connect or reauthorise eBay**. Sign in at eBay as the Apparition UK seller and consent to identity read, order read and Finance. After returning, select **Verify UK seller connection**. If any step blocks, share just its portal result and time in the handoff.

## Resume after the owner reports back

- Confirm accepted eBay endpoint and the signed private test case. Compare the live HTTPS challenge using the callback's authorized private comparison while it is active. If it expired, either run the sealed private proof through protected publication or record the isolated digest and the genuine eBay registration as independent provider evidence. Restore the exact diagnostic-free Phase A source and recheck the live challenge response and invalid signature rejection. Keep the endpoint unchanged.
- Verify consent with the expected UK seller, exact subject, scopes and token refresh. OAuth uses single-use state, server-side exchange and existing restricted token storage. An expired or rejected connection needs reauthorisation. Genuine provider revocation remains untested.
- Create or provision the UK signing key when the eBay keyset permits it. Keep PEM and JWE in backend storage along with recorded expiry. Existing GET-only signing code isolates headers, the allowed host/path and canonicalisation. The signer rejects an expired key. Key creation, renewal and a genuine signed request are pending.
- Run bounded genuine reads for orders, lines, references, variations, SKUs and fulfilment. Reconcile fees, refunds and authorised Finance data when available. Preview against the refreshed 29 local eBay orders with no bulk import. Verify active mappings and shared pools. There were zero active locally bound Production mappings, seller bindings and signed privacy cases at this checkpoint. Listing coverage beyond genuine approved read scopes may need additional provider evidence. Retain the typed capacitance QC and exact-unit allocation requirement for precision-matched pairs.

## Automation readiness

All six are disabled. The existing scheduler and job guards are deployed, with no provider approvals or successful live executions. Actions and capability approvals are independent.

| Capability | Pending evidence |
| --- | --- |
| Order retrieval | Verified UK consent, bounded genuine results, scheduler/recovery evidence |
| Financial retrieval | Valid signing key, genuine UK Finance results, scheduler/recovery evidence |
| Order import | Exact duplicate checks, genuine product/variation mapping, inventory eligibility and reviewed limited activation |
| Financial reconciliation | Genuine fee/refund evidence, reconciliation preview and approved write controls |
| Listing stock | Listing/variation identity and shared-pool safeguards, supported permissions and verified writer controls |
| Dispatch | Genuine provider capability, fulfilment identity, retry and duplicate protection, verified writer controls |

No production eBay order, stock, payment, listing, dispatch, customer message or finance write was made during this checkpoint.
