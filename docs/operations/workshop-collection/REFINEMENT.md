# The Workshop Collection | Addendum A
15 December 2026 · Isolated candidate for visual review

The overlay builds on engineering/workshop-collection at 97ca63a5a906449a2fb1a7e8792a7535963da813. The public /collection/design.css and design.mjs matched that branch byte for byte (Git blobs 39d27c68cd95dd3b4f2a767358281e1e93eeb1f1 and daa37b952b1d1f34238161013138c0f045cc0f0b). Production remains unchanged. Reconcile concurrent changes before any future release.

## How to review
Open index.html in the extracted folder. The paired images show the existing page on the left and candidate on the right. Open an image for full resolution. Both videos are Chromium screen recordings with wheel input at 1360 × 840. The initial loading wait was trimmed. Screenshots show settled artwork.

## Scope
The existing overlay in runtime/collection now passes the already selected alternatives and currency formatter into detail and preloads the existing Workshop font. It applies heading aliases without changing record or document titles, classifies image corners for neutral, charcoal or transparent mounts and uses the supplied circuit data for labels. The main layout, filters, comparison and purchase handlers reuse the existing components. No changes to shared navigation, footer, data or payment services.

## Motion evidence
The production document scrolls on HTML. Its desktop listener was active above 899px with normal motion. The old --drift reached 4.5px at scroll 100, 9.9px at 220 and 12px at 320. The drawing was already mostly above the viewport by then. New translations in CSS pixels measured from Chromium matrices follow.

| Scroll | Grid | Drawing | Reference | Premium photo |
| --- | --- | --- | --- | --- |
| 0 | 0 | 0 | 0 | -16 |
| 100 | -9.5 | 22 | -6.5 | -1 |
| 220 | -20.9 | 46 | -14.3 | 17 |
| 320 | -24 | 46 | -16 | 22 |

The image travels within a padded mount. At 390px there was no parallax. With reduced motion the transforms were none. No layout-shift entries occurred during the scroll samples. The loading message now reserves space while the existing commercial gate hides main. Small load-time shifts remain (observed sums under 0.02 on the two sampled routes). The recording log includes measured SVG stroke offsets.

## Targeted checks
Chromium 141 headless, isolated request substitution of the changed assets, template preload and product call on captured public pages with public catalogue responses. Before images came from the production implementation. The site was never published from this branch.

- All 13 catalogue entries rendered. Search for 715P returned two, the first category and first checkbox returned four. Reset, ascending price order, grid/list switch and mobile filter drawer passed.
- Premium image enlarge and Escape, comparison result, quantity increment, invalid zero, browser basket confirmation and three related cards passed. No payment or order was submitted.
- Catalogue and Premium document width checks passed at 320, 390, 768, 900, 1080, 1280 and 1440px. Additional desktop review covered CDE 715P and CTS A500k.
- No full checkout, cross-browser or exhaustive variation regression was performed. Evidence is for the isolated overlay, not a deployed environment.

## Photography and concept differences
Six entries supplied photos. Three have white backgrounds, two have dark backgrounds, one has transparency. Existing photography includes different angles and crops. The white-background group uses a warm neutral mount instead of the concept's dark studio set. The seven remaining entries including CTS rely on labelled illustrative linework. Related cards use illustrations throughout. No photography was generated or retouched. No additional genuine angles were supplied, so the optional local gallery selector is dormant and unverified with multiple live assets. The current three categories and existing technical data are retained. No guessed dimensions, badges, extra products or assurance claims were added.
