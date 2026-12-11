# CURRENT STATE — Apparition Instruments
Updated 11 December 2026. Start here for current production and outstanding work.

| Area | Verified state |
| --- | --- |
| Production Pages | `1c17990f-b80d-40de-b5fa-2f128b5ea1b4` |
| Application source | `7720696f36a58bd05f23479e3321a6174a90de1c` on `engineering/eclipse122-cost-eligibility` |
| Canonical publication branch | `engineering/phoenix66-preview` |
| Protected publication and live verification | [48812953933](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48812953933), legacy costing and canonical file readback passed; Cloudflare canonical deployment independently checked. |
| Acceptance | [48812549824](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48812549824), legacy component costing, Orders summary, verified cost protection and browser acceptance. |
| Immediate Pages recovery | `803212f3-60c9-4a3b-b6df-5b3ca6e84fda` (canonical treble bleed fix); owner-accepted 122A `abf3fdc0-45b0-4a34-9e70-61f4b855deb3`. |
| Marketplace Edge | v21, JWT enabled. Protected publication [48330363751](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48330363751). |
| Latest database migration | `20261209141031 operational119a_historical_packaging_movement_identity`, protected publication [48330363235](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48330363235). |
| Automations | Both readers at 60 minutes. All four commercial writers disabled. |
| Recovery source | Exact Edge v20 files retained in `engineering/operational119a`, commit `9eab8bf2c79c10c6f6b2c190fad425f5e5af7d6e`, directory `docs/operations/marketplace116c/recovery/edge-v20`. |

## ECLIPSE operational costing correction — 11 December

The canonical treble bleed SKU fix is live, with no database or inventory mutation. A second candidate adds explicitly verified legacy component identifiers (four treble bleed products and three CDE capacitor products), maintains exact-unit and verified-cost protections and explains missing acquisition evidence. Acceptance [48812549824](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48812549824) succeeded; protected publication [48812953933](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/48812953933) succeeded, including canonical live file readback. Cloudflare canonical deployment `1c17990f-b80d-40de-b5fa-2f128b5ea1b4` independently checked. Source `7720696f36a58bd05f23479e3321a6174a90de1c`.

Read-only production audit: 14 eBay treble bleed lines; eight standard Duncan lines have no costed inventory pool; four historical premium lines use legacy identifiers and have a valid £2.549 current estimate; two canonical premium lines have eligible estimates. Classic (200), standard Duncan (71) and PRS (42) existing inventory is not enrolled in acquisition tracking; no purchase/batch cost is recorded for those products. Do not create fictitious purchases or increment physical inventory. The owner previously supplied material costs: Classic £7.47/300, Duncan £7.47/300 + £2.65/300, PRS £1.30/50, not verified invoices or complete landed/assembly cost. Owner explicitly approved the three historical raw material-cost estimates on 11 December and plans a weekend stocktake. Record existing-stock cost evidence via the authenticated IRONCLAD workflow, using actual counted quantities and retaining the estimated material-only basis. No new purchases or stock receipts for existing stock. Current SQL connection has no authenticated application actor; opening evidence requires a non-null authenticated actor. Do not impersonate the owner or bypass the application audit path. No financial evidence or stock changes have been made. Missing data remains open independently of the code correction. Preserve all 122B pending work; no checkout changes.

## Authorisations 122 and 122A — CORONATION

The owner accepted the 122 acquisition costing, component comparison and quantity selection release. 122A publishes Les Paul harness comparisons with a saved reference, live Builder differences, and links to the exact selected catalogue components. The link correction uses the dynamic catalogue for eligible products without dedicated pages. In a browser fixture, one checkout request carried a configured kit, its original BOM and an ordinary component together.

The commercial backend remains an isolated candidate at `6d05ca6502b459aa3fde78f96ab6a4d0ee7ba959`. Scheduled, tiered and code pricing, bundle and add-on price resolution and audited rule RPCs ran against the isolated catalogue. Native PostgreSQL proved one winner for competing uses of a single-use code and one winner for stocks shared between a bundle and a single product. Stripe HOMECOMING Sandbox independently confirmed £9.70 merchandise, £3.99 delivery and £13.69 payable for the fixture. The test Session remained unpaid. Staging was restored and its UNITY preparation and receiver functions are visible.

Next action: wire authoritative quotes and claims into one UNITY checkout transaction. Verify claim release only after signed expiry or confirmed never-sent reconciliation, persist discount evidence for ECLIPSE, exercise real signed Sandbox settlement, and connect owner offer administration. Live promotions, multibuy, codes, bundles, broader managed compatibility and checkout combining new promotional baskets with configured kits remain open. No production checkout backend or migration was installed for 122A.

[122A release](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/main/docs/operations/coronation122a/PUBLICATION.md) and [task register](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/main/docs/operations/coronation122a/TASK-REGISTER.md). Both master workbooks were updated in place.

## Authorisation 119 programme

The owner provisionally accepts GRIMOIRE, SCRIBE and INITIATION as usable foundations. Advanced scope remains deferred.

Published the initial GRIMOIRE library at /grimoire/ with 16 references to existing technical articles in eight categories, search and useful empty states. Existing Luthier Hub content and CMS remain the article authority. /admin/scribe/ redirects to the existing protected visual CMS. Its draft, preview, revision and publication functions are reused. The current pass added the SCRIBE name and entry point, not new editor capabilities.

INITIATION at /initiation/ reconstructs supported public wiring parameters using the existing generator parser, gives the existing installation article and step-by-step diagram links, and locally generates a printable QR code. The kit installation link opens it with supported selections. Arbitrary private URL fields are excluded from QR links. These are configuration references using current guidance, not immutable guide revision certificates.

No migration or backend change in the GRIMOIRE publication. Existing CMS authoring writes and security remain the accepted baseline. New authoring interactions were not re-accepted with production writes.

Owner confirms QUARTERMASTER packaging works. Latest Marketplace inspection showed nine imports successful, zero failed/unconfirmed and one not attempted. Preserve that distinction, do not report all ten imported. No operational investigation was reopened.

## Remaining roadmap and task register

| Package | Remaining work |
| --- | --- |
| GRIMOIRE | Broader catalogue-driven article associations and library updates from newly authored content. Existing full library remains linked. |
| SCRIBE | New reusable installation-step authoring, duplication and advanced model/terminal camera editing. |
| INITIATION | Immutable guide revisions, per-product installation composition and expanded validated 3D focus. |
| Application integrations | Deeper ARCHITECT, Signal Forge and Specimen Vault contextual integration beyond existing links and kit reference. |
| Storefront | Component and Les Paul harness comparisons are live. Wider verified compatibility associations remain open. |
| THE HERALD | Deferred foundation. |
| Wider 116C | Exact-unit Marketplace/ECLIPSE/QUARTERMASTER integration and automatic commercial writers remain deferred and gated. |
| Records | Roadmap and task workbook rows record the 119 provisional acceptance and the 122 partial release. |

The 119 foundations are provisionally accepted. Physical ARTIFICER acceptance remains deferred to workshop use.

Follow the permanent operating and architecture references in [previous authoritative continuity](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/marketplace116b-consolidated/CURRENT-STATE.md). One-person owner approval through protected GitHub environments is supported. Additional personnel are not required. The temporary Quartermaster database secret removal remains owner-confirmation pending.

[Release receipt](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/main/docs/operations/grimoire119/PUBLICATION.md).

[CORONATION release](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/main/docs/operations/coronation122/PUBLICATION.md) and [task register](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/main/docs/operations/coronation122/TASK-REGISTER.md).
