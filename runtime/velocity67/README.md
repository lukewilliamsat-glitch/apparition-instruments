# VELOCITY

## Rebuild and recovery

The workflow pins the release 66 archive, its source and manifest and the final 67 manifest. Run the build in a clean checkout with release 66 extracted into static and its receipts in parent. Set NODE_PATH to the directory containing esbuild 0.25.12, Playwright 1.56.1 and axe-core 4.10.3. Use Node 22.20.0 and Python 3 on Linux. Run `python3 runtime/velocity67/release.py build` once, then run the tests from the same folder. The two review gates are unchanged. There are no migrations, automatic sends or new integrations. The fallback is the previous Cloudflare deployment named in CURRENT-STATE.md.

## Changes

- Photo previews use the existing catalogue image identities. Unrecognised photos keep their original delivery pipeline. Opening zoom resolves and checks the corresponding full image. A failed preview also requests the original.
- Reserve the catalogue and product viewport before rendering the offer. The verified purchasing controls stay unavailable until the original storefront controller finishes. Neither price nor stock is embedded in these bundles.
- Use the web logo in the remaining customer-facing headers and footers, keeping the PNG fallback. Inline operations.css at the start of brand.css to avoid another render-blocking request. Rebuild brand.css if the public announcement styles change.
- On Wiring Kits the still paints first. Constrained connections, low-memory devices and browsers reporting major graphics limitations can request motion manually. Respect reduced motion and save-data. Only reveal the existing 3D model once its first draw has completed. The wiring generator applies aria-pressed to the mode buttons only.
- Add a brand preview to news, newsletter and product pages that lacked an Open Graph image. Existing product-specific images take priority.

## Maintaining the bundles

Edit the source modules before bundling. Do not patch minified output. The signed parent holds the original Forge sources, component and product controllers, and the guide. The catalogue guide source is also retained here because its public entry becomes a small re-export. For a later re-bundle restore that source from guide-source.mjs, resolve changes to the newer parent, and bump both bundle prefixes and page references. Build shop and Forge against the intended source versions and review the entire generated manifest before approving. Keep shared catalogue reads, purchase controls, deployment-root calculations and the optional guide failure path intact. No new remote scripts are loaded by customers.

## Measurement

Isolated Chromium tests use intercepted requests at 390 and 1440 CSS pixels. measure.cjs compares local resource counts and approximate bytes (gzip for text, actual file sizes for binary assets) in fresh contexts with reduced motion. This excludes remote responses, browser-cache reuse and connection overhead. It does not measure field performance. components-test.cjs holds back catalogue data and tests real preview and source photos, zoom, failed-preview recovery and layout stability. kits-test.cjs exercises stills, manual start and simulated GPU fences. Check actual frame rate on supported hardware separately.
