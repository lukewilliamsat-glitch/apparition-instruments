# MARKETPLACE 116B — Activation checkpoint

Updated 7 December 2026. Authorisation remains open while eBay verification and consent are pending.

## Verified production

| Layer | Live and recovery |
| --- | --- |
| Pages | `7d4a882b-f2b1-40f7-b9e2-963478159378`, source `524a5dac25573fbb75a62ce93a4ad704f0409164`, [protected publication and live verification 47850829249](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47850829249). Immediate recovery `53ac710c-3538-4ed1-9abe-4f4e885462ac` on `df5803c92b4aaefab8721c312af07731aa2e2c72`. |
| Marketplace Admin backend | `marketplace116` v8, JWT required, additive migration `20261207150932 marketplace116b_private_operator`, [protected gate 47850431914](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47850431914). Recover the prior [byte-matched v7 Admin source](https://github.com/lukewilliamsat-glitch/apparition-instruments/tree/c72d78c8313bcee844f03fd282cafb3016c82d4c/tests/marketplace116a/edge) with provider bundle fingerprint `0a11036cd38c9016b126195b0a8a27fc1e58bbdadad5a89a891a661c3d5f6fe7`. Keep the compatible migration installed during a Pages or Edge rollback. |
| Callback | `marketplace116a-deletion` v13, source `34aadadc821bafc16d2cc4bde7ea3b55464f9b6f`, [protected gate 47857990476](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47857990476). Temporary challenge diagnostics removed. The live challenge matched the independently verified previous response. Bundle `4f88f912a4fa3e4f437958ea84b9df219c1802c7995a43bf7b325c9977eca8c2`. Recovery is the diagnostic-free Phase A entrypoint and dependencies sealed at `ca9b3a9d8fa9618ee1c89728aaf3472953f8d242` under `tests/marketplace116b-runtime`. Recovery reinstates the previous signature verifier. |
| Acceptance | [47850147023](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47850147023), sealed artifact `16072517385`. Isolated privacy roles, signed-case closure gate, known UK identity and refresh, and commercial write denial passed. Live protected publication compared the two new Marketplace files, checked public commerce routes and confirmed denial of anonymous requests to private RPCs. |

eBay accepted the endpoint at 15:35:13 UK time on 7 December 2026. Runtime configuration and independent live SHA-256 verification passed. The first signed test reached revision 12 at 15:36:05 and returned 412. The historical gateway logs did not capture the signature validation branch. Hosted Deno reproduced an EC PEM import failure with the previous verifier. Revision 13 imports trusted EC public keys as SPKI DER and verifies original bytes or the compact JSON representation used by eBay’s Node SDK. Hosted Node and Deno checks passed for signatures, tampering, digest mismatch, replay and durable intake.

The Privacy tab uses existing Admin membership and the private intake. It shows timestamps, status, a case identifier and counts only. A signed test can be closed with operator confirmation and an internal reference if it has no linked or redacted orders. An ambiguous receipt stays open. Genuine cases use the existing [account-specific review and retention procedure](PHASE-A.md#private-cases-and-erasure). The website does not perform automatic erasure when a notification arrives.

Revision 13 verified original-byte signatures, returned 204 and persisted two private cases at 15:47:37 and 15:49:13 UK time on 7 December. Both are pending review. Correlate the eBay portal's test receipt before classifying either one. [Live challenge and Finance fixture 47858837810](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47858837810).

## Owner setup

1. In the existing [eBay Production keyset](https://developer.ebay.com/my/keys), check whether a successful test receipt corresponds to either signed intake time. Use a new test only if neither delivery can be identified, and record its exact time and outcome.
2. In the same Production keyset open **User Tokens → Get a Token from eBay via Your Application**. Set **Auth Accepted URL** to `https://apparitioninstruments.co.uk/admin/marketplace/`. If the form requires an Auth Declined URL, use the same Marketplace URL. Where requested, use the site privacy policy linked from the storefront footer. Save the OAuth RuName in Supabase as `EBAY116_RUNAME` and the exact intended UK seller username or immutable ID as `EBAY116_SELLER`.
3. In [Marketplace Privacy](https://apparitioninstruments.co.uk/admin/marketplace/#privacy), refresh and confirm the signed test only when the time and the eBay test receipt identify a single corresponding case. Use an internal reference such as `PRIV-EBAYTEST`. Genuine and ambiguous cases stay open. In [Marketplace Settings](https://apparitioninstruments.co.uk/admin/marketplace/#settings), select Production and choose **Connect or reauthorise eBay**. Sign in at eBay as the Apparition UK seller and consent to identity read, order read and Finance. After returning, select **Verify UK seller connection**. If any step blocks, share just its portal result and time in the handoff.

## Resume after the owner reports back

- Correlate the fresh provider test with a verified 204 and one private intake case. Do not close an ambiguous or genuine case as a test.
- Verify consent with the expected UK seller, exact subject, scopes and token refresh. OAuth uses single-use state, server-side exchange and existing restricted token storage. An expired or rejected connection needs reauthorisation. Genuine provider revocation remains untested.
- Provision the UK Finance signing key through eBay's secure signing-key workflow when a secure transfer to existing backend secret storage is ready. The existing secret names are `EBAY116_SIGNING_PEM`, `EBAY116_SIGNING_JWE` and `EBAY116_SIGNING_EXPIRES_AT`. Keep PEM and JWE in backend storage along with recorded expiry. Existing GET-only signing code isolates headers, the allowed host/path and canonicalisation. The signer rejects an expired key. Key creation, renewal and a genuine signed request are pending.
- Run bounded genuine reads for orders, lines, references, variations, SKUs and fulfilment. Reconcile fees, refunds and authorised Finance data when available. Preview against the refreshed 29 local eBay orders with no bulk import. Verify active mappings and shared pools. The checkpoint has zero active locally bound Production mappings and zero seller bindings. Two signed cases are awaiting private review. Listing coverage beyond genuine approved read scopes may need additional provider evidence. Retain the typed capacitance QC and exact-unit allocation requirement for precision-matched pairs.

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
