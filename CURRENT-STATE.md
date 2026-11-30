# CURRENT STATE — Apparition Instruments
Updated: 30 November 2026 · Astra V9 · Authorisation 114C active.
Primary entry point for future Astra conversations. Read this before historical handover documents.

## Exact next action
- Implement 114C: Chapter II component inspection; representative Alpha geometry and original-style dynamic capacitor markings; compact service management, saved ordering/deletion; public location and optional-issues wording.
- Address material owner feedback on the existing engineering branch, preserving the release baseline below.
- Owner accepted all three PHANTASM chapters, Modern/60s/50s builder wiring and initial workshop operations. Preserve accepted electrical/configuration/asset definitions.
- Do not repeat continuity acceptance, completed development or historical acceptance exercises.

## Verified production
| Item | Reference |
| --- | --- |
| Website | https://apparitioninstruments.co.uk/ |
| Latest release | 114B — THE WORKSHOP: OPERATIONS |
| Canonical Cloudflare deployment | `412ca041-016b-47be-86c5-0c606953ee9c` · successful |
| Publication branch | `engineering/phoenix66-preview` |
| Publication commit | `b892fd9ad7cd65104ff0185a08f8444cade2eeb8` |
| Published application source | `62eebc24d8f0ae3747ecf794e0865a6814d98efd` |
| Protected publication run | `46391042089` · succeeded once |
| Accepted build run / artifact | `46390252422` / `15363181669` |
| Immediate static recovery | `a07988f6-e9cd-4f28-84bc-40e31e62f337` (114A) |
| Production Supabase project | `acdxpxvksvdwfajntzfx` |
| Latest installed migration | `20261130112528` / `refinement114c_service_ordering_and_deletion` (114C static publication pending) |
| Prior catalogue migration retained | `20261129233142` / `workshop114a_service_catalogue` |
| Contact handler | `contact-enquiry` v4 ACTIVE; original JWT-gateway setting retained |
| Staging project | `prwmowexhonguvtiywsy`; no 114B install performed there |

Cloudflare canonical source was independently read back. Protected runner verified served bytes.
Independent unsigned HTTP comparison also matched 15 changed/new and critical preserved files.
Static ZIP SHA-256: `479958993f18c2056e4b43ae5cef8f03f699d53da27c338316a57788c7c4fa29`.
Inventory SHA-256: `8227e0426e035d41fbc5446e0dd0989a619cc6ce9951fe85998a58563476af63`.
Installed SQL SHA-256: `90c8995e140a7860e5c57e525c95137a101e232dbc2b4eca2a3127980620665a`.

## Engineering and unpublished state
- Active engineering branch: `engineering/refinement114c`.
- Application/SQL/contact source: accepted commit `62eebc24d8f0ae3747ecf794e0865a6814d98efd`.
- Pre-publication migration/contact checkpoint: `09cb6b00da1179717dcda53b97772642b7ae2c09`.
- Latest continuity/closure commit: use this file's Git history; documentation can be newer than application bytes.
- 114C implementation prepared in `tests/refinement114c/`: inspection camera/emphasis, representative Alpha, original-grid dot markings, compact table/order/delete and public copy.
- SQL `tests/refinement114c/catalogue.sql` installed as `20261130112528` / `refinement114c_service_ordering_and_deletion`. Final acceptance `46408494752` passed at source `10d09da4d157a4e627d236cd98489a8b4324cd8d`; sealed artifact `15372143594`.
- SQL SHA-256 `d353b9503108d2a4047090e7dad309253c6edafad3f0d5725f68c8fd9834bc2e`; private grants and read-only non-admin denial verified in production.
- Initial 114C published successfully: `4f5139c4-fae8-4d73-9d6a-3493c6a87a8f`, run `46409516996`.
- Final catalogue verification found NISSEI / Sprague-SBE manufacturer glyph gaps. A glyph-data-only correction is being sealed; behavioural UI evidence remains accepted.
- Exact next action: complete focused correction gate, publish against initial 114C recovery, then closure records.
- Main root CURRENT-STATE is the discovery pointer to this engineering copy.
- Publication branch is protected registration/dispatch infrastructure, not the feature-development branch.
- No production demonstration customers, instruments, quotations, jobs or financial/stock transactions created.
- Migration seeds four reusable checklist definitions only; they are operational configuration.

## 114B delivered scope
- Overview of genuine enquiry/quotation/job counts, outstanding jobs and recent completions.
- Private enquiries: automatic capture of new public Services submissions, manual creation, communications,
  notes, status, archive and once-only quotation conversion.
- Independent workshop customer register and reusable instrument records with history.
- Multi-line quotations with catalogue description/price snapshots, custom lines, discounts, customer-specific
  prices, estimated minutes, private notes/costs, validity and manually recorded acceptance.
- Customer quotation copy/print/browser Save as PDF excludes private notes, pricing rationale and costs.
- Unique job references; accepted-quote conversion and standalone jobs; auditable statuses.
- Written intake/condition reports, accessories, authorised scope and additional-work approval evidence.
- Service-scoped checklists, reusable editable templates, task additions/corrections and reasoned waivers.
- Manual bench time and start/stop capture; estimates, actual minutes and effective labour revenue/hour.
- QC and collection requirements, persistent instrument job history and reasoned completed-job corrections.
- Stable planning references for future component, wiring, payment, costing and reporting integration.
- No automatic customer quotation messages, payment, stock, ecommerce-order or accounting effects.

## Routes
| Destination | Route |
| --- | --- |
| Overview / customer and template quick actions | `/admin/workshop/` |
| Enquiries | `/admin/workshop/enquiries/` |
| Instruments | `/admin/workshop/instruments/` |
| Quotations | `/admin/workshop/quotations/` |
| Job cards | `/admin/workshop/jobs/` |
| Existing catalogue management | `/admin/workshop/pricing/` |
| Preserved public Services | `/services/` |

## Operational module status
| Programme | Status / authority |
| --- | --- |
| THE WORKSHOP 114B | Initial owner presentation accepted; 114C Services & Pricing usability refinement active |
| THE WORKSHOP 114 / 114A | Closed/live; public Services, original prices and catalogue management preserved |
| THE ARCHITECT 113 | Owner accepted all three wiring styles; 114C presentation refinement authorised |
| PHANTASM 112 | Published and owner accepted for initial storefront; refinement deferred |
| UNITY | Release 94 records live/accepting reservations; older paused restart instructions superseded |
| QUARTERMASTER | Existing workshop mode and operational controls preserved |
| IRONCLAD / ECLIPSE / OMNISCIENCE | Existing procurement, finance/reporting authorities preserved |
| COMMAND / NOCTURNE / CONJURE / FORGE | Existing catalogue, Admin, content and electrical tools retained |

Non-workshop runtime statuses above are inherited from accepted release records, not a new broad audit.

## Limitations and reviews
- Private condition photography deferred; written reports delivered.
- Historical Services emails are not backfilled: legacy contact metadata did not store their messages.
  Enter earlier enquiries manually where needed; new Services messages are captured by v4.
- Acceptance and customer communications are recorded manually; no automatic quotation emails or portal.
- Lists page 50 records; customer/instrument/template selectors load up to 1,000 each.
- Instrument history returns up to 200 jobs; on-record audit view shows latest 60 receipts.
  Full private audit evidence remains retained; larger-history UI is future work.
- Timer is manually started/stopped and saved; no background polling, automatic historical times or billing.
- Accepted quotes are immutable. Revised agreed scope uses a new quote; extra job work has explicit notes/approval.
- Application rollback preserves all legitimate workshop/catalogue/audit records.
- No continuity blocker. 114C implementation and protected production publication authorised.

## Recovery
- Immediate application fallback is 114A deployment `a07988f6-e9cd-4f28-84bc-40e31e62f337`.
- Exact prior static ZIP retained as `workshop114b-recovery.zip` in accepted artifact `15363181669`.
- Original contact v3 source retained in `tests/workshop114b/contact-recovery/` at the accepted source.
- Prefer keeping v4 capture during a static-only fallback so incoming enquiries remain retained.
- If contact regression requires restoring v3, use preserved bytes; existing captured records must remain.
- Additive migration remains installed through static rollback; never rewind genuine business/audit data.

## Upcoming scope
- 114B owner feedback and routine maintenance: next practical work.
- 115 THE BLEED: upcoming reusable 3D treble-bleed components; not active authorisation.
- 116 SPECIMEN VAULT: upcoming central asset management and associations; not active authorisation.
- Future proposed scope: workshop inventory, UNITY service payments, ECLIPSE service profitability,
  OMNISCIENCE reporting and private photographs. Separate live integration authority required.

## Authoritative references and permanent directives
- [114B release receipt and architecture](docs/operations/workshop114b.md).
- [Release register](docs/operations/astra-succession/02-RELEASE-QUEUE.md).
- [Task register / engineering workstreams](docs/operations/astra-succession/03-ENGINEERING-WORKSTREAMS.md).
- [Historical master architecture](docs/operations/astra-succession/01-MASTER-STATE.md).
- [Safety and authority](docs/operations/astra-succession/04-SAFETY-AND-AUTHORITY.md).
- [Evidence index](docs/operations/astra-succession/06-EVIDENCE-INDEX.md).
- [Resource Efficiency Directive and mandatory CURRENT-STATE policy](docs/operations/astra-succession/07-OPERATING-POLICY.md).
- [Shared platform/electrical architecture](docs/platform-consolidation-efficiency-v1.md).
- [Admin architecture](docs/admin-v2/ARCHITECTURE.md).
- [Master roadmap](https://chatgpt.com/library?file_id=libfile_e3d96a3b7d248191a386b68ac3db5787&account_id=personal).
- [Master task workbook](https://chatgpt.com/library?file_id=libfile_de3688448b9c819185e6a98dd0d9dbf7&account_id=personal).
- 83H historical foundation: `engineering/astra-succession-83h`; current receipts supersede historical modes.

Maintain this document at authorisation start, meaningful checkpoints, migrations, publication, rollback,
closure and material owner feedback. Replace superseded state; link existing evidence rather than duplicate it.
Carry it into new engineering branches and update main's discovery pointer when continuity ownership moves.
Delivery first; enter once, reuse everywhere; proportionate tests and concise evidence.
Preserve server-side authorisation, customer privacy, payment/financial integrity and `public.inventory` stock authority.
Use plugins, isolated execution and protected runners. Never access the owner's personal browser or sessions.
Never manufacture production business transactions. Documentation-only updates do not trigger publication.
