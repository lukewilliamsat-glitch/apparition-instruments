# The Workshop Collection · isolated owner review

15 December 2026. Source `a11c2596e7ec5c672b3c08d0e98a6674e3ef0e2a` on `engineering/workshop-collection`. Based on verified WATCHTOWER B1 hotfix asset 16745166879 from `a50f0facf2585ce95ea11bb1a4e8239e208d97d1`. Existing production Pages deployment `ca8ad19e-ed1f-4fbe-9944-25e0f15f29c1` remains the recorded baseline. Recheck the live baseline and carry forward concurrent Wizard changes before any separately approved release.

## Coverage

- /products/bleed-cap/ · Capacitor-only treble bleed · single photo
- /products/pot-short-cts-a/ · CTS A500k · Short shaft · illustration
- /products/pot-short-alpha-a/ · Alpha A500k · Short shaft · illustration
- /products/pot-long-alpha-b/ · Alpha B500k · Long shaft · illustration
- /products/ai-pot-ss-alphamini-a500k/ · Alpha Mini A500k · Short shaft · single photo
- /products/cde-047/ · CDE 225P · 0.047µF · illustration
- /products/ai-pots-bourns-a500k/ · Bourns A500k - Long Shaft · illustration
- /products/bleed-premium/ · Sprague Duncan Style · single photo
- /products/bleed-duncan/ · Duncan-style treble bleed · single photo
- /products/bleed-prs/ · PRS-style treble bleed · illustration
- /products/cde-022/ · CDE 225P · 0.022µF · single photo
- /products/sbe-600/ · Sprague (SBE) 715P · 0.022µF · illustration
- /products/cde-715p-600/ · CDE 715P 600V 223J · single photo

The public projection contained no separate push/pull, matched pair or set product. Existing public eligibility controls which records appear. Category pages use the same catalogue treatment. The Bourns, long Alpha and SBE routes use the existing universal product shell with unique titles and canonicals. Existing static metadata stays in place. Future slugs still need the established static route generation or equivalent hosting support.

## Implementation and acceptance

- runtime/collection/apply.py applies the overlay to components/components.mjs, products/app.mjs and the affected HTML. pages.json lists route discovery for this release. It supplies no stock or price authority. design.mjs and design.css contain shared drawings, catalogue, controls, product layout, photography and motion. Bebas Neue Latin is self hosted with its licence.
- snapshot.mjs reads the public component, kit and permitted component projections. test.mjs exercises the site with these responses replayed locally, a simulated open shop and empty unrelated responses. The isolated basket uses local browser storage. No live payments, stock, accounts or database changes. The workflow is .github/workflows/workshop-collection.yml.
- Layout checks cover 1440, 820 and 390 pixels. Keyboard controls use native inputs, checkboxes, disclosure elements and modal dialogs. Focus styling, labelled controls and reduced motion are included. Review on physical devices and screen reader testing remain open. No field Core Web Vitals claim. CSS and module together total 25,680 bytes uncompressed. Motion is capped at 12px, scheduled per animation frame and disabled for narrow screens or reduced motion.
- The six original photographs retain their existing backgrounds. No secondary views, verified body dimensions or pinout drawings were inferred. Illustrations are schematic and labelled. Confirm product wording and images with the owner. The Premium item uses the existing public Duncan Style title and catalogue photo.
- No publishing workflow was invoked. Before promotion verify current production identity, preserve its recovery artifact, complete owner visual acceptance and use the established protected publication route. Discarding this isolated candidate requires no production rollback.

## Verified review package

[Chromium run](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49508853818) · [17 screenshots, 16.6 second recording, output, source identity and candidate](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/49508853818/artifacts/16862874167).

All 13 prices, all three category counts, all available image decodes and zoom dialogs, unavailable stock controls, selection, comparison, basket feedback, filters, list/grid, narrow screen drawer, overflow checks and reduced motion passed in the isolated browser run. No uncaught page exceptions. No checkout session or payment was attempted. Comparison of the downloaded static ZIP with the baseline confirmed all existing files outside the two entry modules and scoped stylesheet links are unchanged, including the shell and shared scripts.

Outer artifact `sha256:83a6852d743ff414d91b96b97ea1dca1dd45824b511a9075df325d1833320ba6`. Candidate ZIP SHA-256 `1cf51b2354eab609a9e3fc5afae3114707e5a9f697a162962a79fc7968fde7b6`. Outer digest and all internal checksums verified.
