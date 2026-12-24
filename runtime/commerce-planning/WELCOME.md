# WELCOME III

This storefront update keeps APPARITION10 dormant. It creates no rule or claims, changes no prices and sends no marketing. HERALD, auth configuration, checkout Edge and the existing claim and eligibility functions are unchanged.

## Customer journey

The existing QR destination `/?ref=welcome` acknowledges the scan, removes the referral flag from history and saves a one-hour timestamp in this tab. The code is a request for a server quote. A customer can remove it or review the ordinary price without an account.

Starting sign-in or registration sets a 24-hour preference in this browser. The original basket stays in its existing local storage. A confirmed sign-in in another tab of the same browser profile can re-establish the short-lived preference there. A separate browser cannot access the original basket or PKCE verifier. After confirmation, the customer returns to the original browser and signs in. An expired link offers a new confirmation request. The callback address stays fixed at the existing account page. No address, password, token, basket or user-supplied destination is added to the return markers or checkout URL.

Prices, first-order eligibility and payment state still come from the backend. An invalid, inactive or rejected code requires a deliberate decision before a full-price checkout. A rejected code never initiates a payment.

## Isolated checks

From the repository root after assembling the site, run the following.

```sh
node runtime/commerce-planning/tests/welcome.mjs
node --experimental-strip-types runtime/commerce-planning/tests/welcome-session.mjs
node runtime/commerce-planning/tests/welcome-browser.cjs
```

The browser test needs Playwright and CHROME. It runs the shipped account client and Supabase SDK with intercepted requests and synthetic responses. Set WELCOME_REVIEW_DIR to collect screenshots. The session tests inject every provider and database response into the original Edge handler. The browser receipt checks exercise pending, paid and refunded presentation.

Run `tests/welcome-lifecycle.sql` in the same disposable database immediately after `runtime/welcome-first-order/fixture.sql`. It checks the existing claim guard and campaign report across holds, release, payment and refunds. The expiry and payment events are simulated database inputs. It does not run production jobs, authorise a real payment or exercise provider webhooks.

## Release boundary

Keep the campaign inactive until the owner separately authorises activation. Test live service settings through approved channels before relying on real email delivery or payment handling. No parcel inserts or channel policy assumptions are included. Recover the previous storefront from the sealed WELCOME II package if needed. Customer baskets, accounts and order evidence remain in place.
