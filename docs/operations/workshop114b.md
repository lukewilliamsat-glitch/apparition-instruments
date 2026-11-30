# THE WORKSHOP 114B — operational release · 30 November 2026

Published under the owner's complete 16-section authorisation. Ordinary owner practical review is due
1 December, using genuine records. [Primary current state](../../CURRENT-STATE.md).

## Exact release receipt
| Evidence | Reference |
| --- | --- |
| Accepted application / SQL / contact source | `62eebc24d8f0ae3747ecf794e0865a6814d98efd` |
| Isolated acceptance | [46390252422](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46390252422) |
| Sealed artifact | `15363181669`, retention to 28 February 2027 |
| Protected publication | [46391042089](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46391042089), attempt 1, success |
| Publisher ref / commit | `engineering/phoenix66-preview` / `b892fd9ad7cd65104ff0185a08f8444cade2eeb8` |
| Canonical production | `412ca041-016b-47be-86c5-0c606953ee9c`, successful, accepted source independently confirmed in Cloudflare |
| Immediate static recovery | `a07988f6-e9cd-4f28-84bc-40e31e62f337` |
| Installed migration | `20261130092650` / `workshop114b_operations` |
| Contact handler | `contact-enquiry` v4 ACTIVE, original gateway setting; deployed entry bytes match accepted source |

SQL SHA-256 `90c8995e140a7860e5c57e525c95137a101e232dbc2b4eca2a3127980620665a`.
Static ZIP `479958993f18c2056e4b43ae5cef8f03f699d53da27c338316a57788c7c4fa29`.
Inventory `8227e0426e035d41fbc5446e0dd0989a619cc6ce9951fe85998a58563476af63`.

## Architecture and operational boundary
`workshop114b.record` contains typed customer, instrument, enquiry, quotation, job and template records.
Stable UUID associations, foreign keys, unique references/submission identities and `(kind, source_id)`
conversion uniqueness keep instruments reusable and quotation/job conversions once-only.
JSON bodies have kind-specific validation, status sets, line/amount limits and bounded payloads.
`workshop114b.audit` retains actor, request identity, input, before/after, reason and timestamp.
Private tables have RLS and no application/service-role direct grants.

`workshop114b_read` and `workshop114b_write` are explicitly authenticated RPCs with current database
Admin membership checks, empty search paths, optimistic revisions and transactional idempotency.
Workshop-only advisory serialization does not acquire order or inventory locks.
Accepted quotation prices/descriptions stay frozen; completed/cancelled job corrections require reasons,
and time corrections preserve prior evidence. Task/QC/intake/collection requirements guard completion.
All writes remain operational planning, not accounting postings.

The existing contact handler preserves CORS, bounded validation, honeypot, rate limits, submission identity,
order-ownership checks, SMTP rendering/transport and recipient. Only marked public Services messages
are captured after the existing contact reservation. Capture has a service-role-only RPC and requires an
existing non-rate-limited reservation. It creates at most one private enquiry per submission ID.
SMTP remains attempted if initial capture fails; capture is retried without sending another email.
Unconfirmed capture returns existing uncertain-delivery semantics. No private notes enter public projections.
Legacy messages cannot be backfilled because the previous contact audit stored metadata, not correspondence.

The original Services page and catalogue are byte-identical to 114A. New workspace uses the same Admin
session/gate, shell and visual tokens; Services & Pricing is retained at `/admin/workshop/pricing/`.
Overview, enquiries, instruments, quotations and jobs use the routes listed in CURRENT-STATE.
Four seeded checklist definitions are operational configuration, not demonstration business records.

## Verification
- Disposable PostgreSQL 17.6: actual security roles/ACLs, denied non-members/anon, private RLS, idempotent
  saves, stale rejection, native concurrent saves (one succeeds/one conflicts), quote snapshots/discounts,
  unique conversion, service-specific tasks, intake/QC, labour corrections, completed evidence and history.
- Contact fixtures: ordinary email preservation, captured Services submissions, retry/sent/rate-limit/unknown
  paths and capture outage behaviour. No production test email or enquiry was sent.
- Isolated Chromium: desktop/mobile quote editing and privacy-safe export; tasks, time, condition/QC/collection,
  responsive width and session concealment. No owner browser/session accessed.
- Static composer proves all existing business/public/media files unchanged except the explicitly scoped
  shared Admin shell imports/navigation and workshop landing page; new files restricted to workshop routes.
- Production: migration ledger, empty business record installation (four template definitions), RLS/closed
  grants, function ACL/fingerprints and read-only non-member denial. No artificial production business writes.
- Security advisor: private RLS-without-policies reflects intentional deny-by-default storage; authenticated
  SECURITY DEFINER RPC notices are intentional guarded interfaces. Neither was disabled or suppressed.
- Independent unsigned HTTP checks also matched 15 changed/new and critical preserved files.
- Protected publisher preserved both existing environments, approved target assertion, exact source/artifact
  and digests, baseline/recovery verification, once-only upload, anonymous API denials and served-byte checks.

## Limitations and recovery
Private photography deferred; written condition reports delivered. Manual acceptance/communications only.
Lists page 50 records; selectors cap 1,000, history 200 jobs, audit display latest 60; full private evidence retained.
Timer requires explicit start/stop/save. Effective labour revenue/hour is not net profit.
No stock consumption/reservations, ecommerce orders, charges, accounting transactions or recognised revenue.
PHANTASM, ARCHITECT, SPECIMEN, existing commercial application and operational modules preserved.

114A static recovery ZIP is retained as `workshop114b-recovery.zip` in the accepted artifact.
Original contact v3 source: `tests/workshop114b/contact-recovery/` at accepted source. Prefer retaining v4
capture during static rollback; restore v3 only for a contact regression. Keep all additive schema and genuine
catalogue/workshop/audit records. Never rewind business data for application rollback.
