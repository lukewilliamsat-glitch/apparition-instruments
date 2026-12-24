# HERALD III

Release 70 changes the public newsletter page and the COMMAND newsletter desk. Use the existing two owner reviews for Pages. The live account templates have a separate source in runtime/account-mail. No deployment or migration here enables an offer or sends an issue.

## Publication

1. Run the disposable PostgreSQL, local inbox, layout and browser checks. The SQL fixtures in this directory are for disposable CI databases only.
2. Apply only sql/migration.sql through Supabase migrations. It adds a service-only gateway over the existing subscription RPC and two private tables. It leaves every subscriber, draft, queue and offer unchanged. Check service-only grants, zero new receipts and the disabled switch.
3. Install function/index.ts, function/mail.ts and function/smtp.ts as apparition-newsletter with its original gateway setting. Anonymous requests are limited to opt-in, confirmation and unsubscribe. Management always verifies a Supabase user and checks admin membership in the database. The original website can use the new handler. The new website also supports the original desk format.
4. Use the protected Pages workflow for the five-file overlay. For rollback, disable welcome emails, restore the previous Pages deployment and previous edge version, and retain the private receipts for audit. The older edge uses the untouched original RPC.

## Operation

New subscriptions require explicit consent and a deliberate second step from a single-use link. The link expires after 24 hours. Returning subscribers need to confirm again. A subscriber can leave without signing in. The desk holds new welcomes by default. Held items are never replayed. An administrator may enable welcome emails for future confirmations only. A pause also prevents an outstanding claim. A confirmed subscription is independent of mail delivery. Unknown delivery outcomes never trigger an automatic retry.

The first website order offer is independent of newsletter membership. Only a live and recognisable APPARITION10 configuration adds the offer to a welcome or the confirmation page. The shop link uses the existing short-lived preference. Account verification, first-order checks, active claims, checkout pricing and payment rules remain authoritative. A link cannot grant a discount.

Only administrative confirmation and neutral subscription receipt templates omit the postal line. Campaigns contain arbitrary copy and may include prices, so the sender retains the company footer and an unsubscribe link. Promotional welcome mail also retains it. The desk distinguishes acceptance by SMTP from inbox delivery. The database records consent, time and outcome. It never includes the opt-out credential in the public confirmation response or admin report.
