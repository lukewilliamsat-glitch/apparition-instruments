# Local verification

The sealed release and the cumulative patch reconstructed the same candidate through independent delta and patch replays. Reverse application restored the exact base. The overlay changes 27 HTML files, 26 modules and two stylesheets. The other 824 files match the release byte for byte.

| Check | Result |
| --- | --- |
| Synthetic regression tests | 545 Node cases across 17 suites and four Python tests passed |
| Route and dependency audit | 127 pages, 79 sitemap entries, 490 syntax checks and 5,686 references checked, no unresolved local references |
| Local static server | 753 loopback GETs and ten PNG fallback checks passed |
| Mixed cache simulation | 34 module linking scenarios passed without executing page code |
| Negative controls | Eight invalid inputs rejected |

Mocked storage, DOM and service fixtures exercise delayed responses, denied access and repeated actions. Two disabled manifest references were excluded. No customer records, real sign-ins, email sends, orders, payments or stock operations were used. No offer or welcome control was activated.

## Before any release

- Verify slow sign-in, recovery and sign-out, Back navigation, two-tab basket edits and delayed delivery quotes in a browser with isolated accounts. Cross-tab checks are not an atomic lock.
- Check returning visitor cache freshness, especially unchanged module and stylesheet URLs. Import linking alone cannot prove revalidation.
- Exercise focus, rotation, keyboard, reduced motion, long labels, Forge gestures and WebGL at 320, 390, 768 and 1440 CSS pixels. Check slow first use of Hub tools and stalled images.

This candidate has no browser, assistive technology or live transaction sign-off. No deployment is included.
