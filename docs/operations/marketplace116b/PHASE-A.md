# MARKETPLACE 116B · Phase A

The [consolidated activation checklist](ACTIVATION.md) supersedes the owner setup below. Use the cloud-only steps there. This file retains Phase A release and private case evidence.

The owner confirmed eBay developer approval, creation of the Apparition Instruments – MARKETPLACE production keyset and saving the notification failure email. The 118 storefront remains live. The eBay keyset still awaits notification registration and genuine verification. Seller consent and all six automations remain disabled.


## Verified production evidence · 7 December 2026

| Item | Evidence |
| --- | --- |
| Storefront | 118 deployment `53ac710c-3538-4ed1-9abe-4f4e885462ac`, source `df5803c92b4aaefab8721c312af07731aa2e2c72` |
| Backend source | `6b59391b6f8d4667f7a00835ab42b073fd45b2f8` |
| Protected acceptance and seal | [47841537447](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47841537447), artifact `16068574050` |
| Protected production gate | [47841806175](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/47841806175), intent commit `a948c54e08476c14f1fbd4a2dddf0259bd753b12` |
| Installed migration | `20261207143032 marketplace116b_phase_a_privacy_intake` |
| Callback | `marketplace116a-deletion` v2, ID `e83cd3e4-0d48-4b29-aa3c-4b7b8ecc31b2`, bundle SHA-256 `63d2ff09ba4aee1038f752ba88ca53fe00a4a0d0c4ce0bb3441c53e36cb7dc12` |
| Recovery | Dormant v1 source in [116A](https://github.com/lukewilliamsat-glitch/apparition-instruments/tree/engineering/marketplace116a/tests/marketplace116a/edge), previous bundle `f749054cf60d01789ff92bba4f31e3d44354f08273ba67f6f0ec3aaae83c42a1` |

The deployed route returned HTTP 404 directly on both GET and POST while dormant. No redirect or auth prompt. Production secret entry, a successful live challenge and a genuine signed eBay test are outstanding. Isolated signed fixtures verified original-byte signatures, rejection, replay, one-hour key caching, private intake permissions and scope-limited erasure. The production private RPC denies anonymous and ordinary authenticated roles. Its service identity can record cases and cannot invoke erasure. All six automation flags, capability approvals and seller bindings remain off or absent. All 29 existing eBay orders remained present. No production privacy case or erasure was created.

For backend recovery before registration, disable the deletion flag first and use the sealed 116A v1 files if needed. Preserve the additive migration and private case history. After eBay registration, coordinate a forward fix or monitored incident recovery to preserve incoming notice handling. No storefront publication was required.

## Exact notification endpoint

```text
https://acdxpxvksvdwfajntzfx.supabase.co/functions/v1/marketplace116a-deletion
```

Use the URL verbatim, without a trailing slash or a query string. The handler computes SHA-256 over the incoming challenge, configured verification token and that exact URL, in that order. The webhook is public HTTPS. POST requires the original signed payload. Replays use the notification ID and return success only after durable intake or confirmation of prior intake.

### Owner-side secret entry and verification

1. In a password manager, generate a cryptographically random 64-character token using only alphanumerics, underscore or hyphen. Generate a second independent token for the HMAC salt. Keep both in the private password manager. The verification token is the only value both providers need.
2. Open [Production Edge Function Secrets](https://supabase.com/dashboard/project/acdxpxvksvdwfajntzfx/functions/secrets). Save the following four secrets. Keep them in the provider form and password manager.

   | Secret | Value |
   | --- | --- |
   | `EBAY116_DELETION_VERIFICATION_TOKEN` | First generated value |
   | `EBAY116_DELETION_SALT` | Independent second value, kept stable |
   | `EBAY116_CLIENT_ID` | Production App ID / Client ID |
   | `EBAY116_CLIENT_SECRET` | Production Cert ID / Client Secret |

3. Arrange who reviews the private queue while the subscription is enabled. Save `EBAY116_DELETION_ENABLED` as `true` in the same dashboard after the other fields are saved. This is the deletion callback flag only. Leave `EBAY116_ACTIVATION_APPROVED`, scheduler keys and cutover unset. Supabase provides the function its service-role runtime secret. The eBay Dev ID is not used.
4. Before saving on eBay, run the local PowerShell check below. It independently computes the expected result and prints only whether the two hashes agree. Keep the URL and verification token exact.

```powershell
$url = 'https://acdxpxvksvdwfajntzfx.supabase.co/functions/v1/marketplace116a-deletion'
$challenge = [guid]::NewGuid().ToString('N')
$secure = Read-Host 'Verification token from your password manager' -AsSecureString
try {
  $token = [Net.NetworkCredential]::new('', $secure).Password
  $sha = [Security.Cryptography.SHA256]::Create()
  try {
    $expected = [BitConverter]::ToString($sha.ComputeHash(
      [Text.Encoding]::UTF8.GetBytes($challenge + $token + $url)
    )).Replace('-', '').ToLowerInvariant()
    $result = Invoke-RestMethod -Uri ($url + '?challenge_code=' + $challenge) -MaximumRedirection 0 -ErrorAction Stop
    if ($result.challengeResponse -cne $expected) { throw 'Challenge mismatch. Review the configured token and endpoint.' }
    'Production challenge verified.'
  } finally {
    $sha.Dispose()
  }
} finally {
  Remove-Variable token -ErrorAction SilentlyContinue
  $secure.Dispose()
}
```

5. After the check passes, enter the exact URL and the first token in [eBay Marketplace Account Deletion](https://developer.ebay.com/develop/guides/sell/marketplace-user-account-deletion), save and use **Send Test Notification**. Verify that the resulting signed case appears in the private queue. A 200 challenge proves the challenge response. The genuine test proves the provider signing and delivery path separately. A provider test must never be treated as an erasure instruction.

## Private cases and erasure

The callback obtains rotating signing keys only from eBay Production with an application bearer token and caches them for one hour. It checks the signature against the original bytes before validating the Marketplace deletion topic, version and minimum identity. An invalid signature cannot open a case. The service-only intake persists a case in one transaction. Identifiers are narrowed to account ID, username or legacy EIAS token and stored in Vault only until review closes. The full event body is neither stored nor written to application logs.

Inside the [owner's Supabase SQL Editor](https://supabase.com/dashboard/project/acdxpxvksvdwfajntzfx/sql/new), list pending receipts without retrieving plaintext identifiers by default.

```sql
select event_hash, arrived_at, cardinality(matched_orders) as known_order_matches
from marketplace116a.privacy_events
where outcome = 'pending_review'
order by arrived_at;
```

Open just the case needed for a genuine request with `marketplace116a.privacy_case(event_hash)`. Record a private evidence reference in the form `PRIV-...`. The callback never performs order deletion or redaction.

- Existing API buyer links provide a candidate match. At the 7 December audit, production had 29 manually entered eBay orders and zero API buyer links. For a manual record, require direct provider evidence tying the signed account identifier to the exact order number. A similar name or email, or an empty match list, is insufficient. Keep unresolved cases pending.
- For an evidenced, completed and eligible eBay order, the project owner can call `marketplace116a.redact_completed_ebay_order(event_hash, local_order_id, exact_ebay_order_ref, evidence_reference)`. It limits erasure to the matched, eBay-only order and its eligible sent-email snapshots. It rejects website, linked-account, Stripe, active delivery, Aftercare and tracked packing exceptions. It preserves the sale amount, line items, accounting and stock facts. If blocked, handle the related systems and retention review before closing.
- Review any delivery and Aftercare records, support communications, provider logs and previously exported reports for the specific individual. Evidence of a particular legal obligation is required before retaining identifiable data. Consider email and fulfilment processors as well as local exports. Check backup expiry and restore suppression so deleted fields do not return from an older snapshot. Keep any provider or backup exception open until its handling is confirmed.
- After the erasure, documented legal retention, verified no-local-data determination or authenticated test has actually been handled, call `marketplace116a.close_privacy_case(event_hash, outcome, evidence_reference)`. Outcomes are `erased`, `legal-retention`, `no-local-data` and `provider-test`. Closure removes the Vault entry, account hashes and candidate order pointers. It retains the deduplication hash, timestamps, operator, outcome and private evidence reference. Keep the evidence file restricted and minimal.

## After successful compliance

For a later authorised OAuth pass, set the production accepted return URL to `https://apparitioninstruments.co.uk/admin/marketplace/` without additional parameters. Save the generated RuName as `EBAY116_RUNAME` and the expected UK account username or immutable ID as `EBAY116_SELLER` in the same secure dashboard. No seller consent was initiated. The existing handler uses `commerce.identity.readonly`, `sell.fulfillment.readonly` and `sell.finances`. Consent uses ten-minute single-use state bound to the authenticated admin and environment. The callback exchanges the authorization code server-side, verifies the configured UK seller, preserves account-scoped Vault refresh storage and renews access tokens with the required scope. Dispatch and listing writes have no added consent.

UK Finances additionally requires an eBay Key Management signing key. The existing bounded Finance GET signer uses the `apiz.ebay.com` host, JWE public-key header, Signature-Input and Signature. A genuine provider key and signed read remain pending. Configure only after later authorisation using `EBAY116_SIGNING_PEM`, `EBAY116_SIGNING_JWE` and `EBAY116_SIGNING_EXPIRES_AT`. No signing key was generated and no orders or financial records were retrieved.

Official sources are [deletion](https://developer.ebay.com/develop/guides/sell/marketplace-user-account-deletion), [OAuth](https://developer.ebay.com/develop/guides/sell/authorization), [finance signing](https://developer.ebay.com/develop/guides/sell/digital-signatures-for-apis), [Supabase secret handling](https://supabase.com/docs/guides/functions/secrets) and the [ICO right to erasure](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/individual-rights/individual-rights/right-to-erasure/).
