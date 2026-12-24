# Signal Forge II

This release overlays the verified static tree from release 50. The list in release.py and the manifest digest in expected.sha256 bound the published files. The protected publisher checks the Cloudflare deployment, source commit, receipt and both owner approvals again before publication.

## Engineering notes

- The instrument view edits the same normalised instrument as Circuit Lab. Its controls commit on release. A pinned trace is temporary to this tab. Recall goes through ordinary circuit history. Explicit physical, signal and professional entry routes retain their workspaces.
- The Les Paul front is the public SV-017 poster with interactive targets. Inspection requests the existing 3D viewer on demand and uses its rear still if WebGL is unavailable. Its reference cavity is fixed. Circuit Lab and the builder assembly show the actual settings. Other references display pickup layouts.
- The response view uses the existing Engineering adapter for supported circuit graphs. Its 301 logarithmic samples cover 20 Hz to 20 kHz. The A/B difference is suppressed at the model floor. The dual-pickup study assumes equal in-phase sources. The graph is an electrical estimate. No audio or measured product response is implied.
- The Hub isolates one Les Paul neck branch using a reference pickup, 500 kΩ tone control and standard cable and load. The lesson link takes only its supported settings. The wiring style, capacitance, bleed, volume pot and knob settings carry to the reference circuit. The existing Hub article content and seven guide destinations remain intact.
- Kit Builder draws the selected parts and connections from the resolved configuration. Unsupported networks have no model link. Only the existing kit resolver or project handoff can enable a kit. The value links in the catalogue filter electrical characteristics and leave stock, fit, basket and pricing to existing controls.
- Three damaged fallback images have been replaced with renders of the public models SV-001, SV-007 and SV-009.

## Reproducing the checks

Use the isolated checkout, pinned parent and runner setup in the workflow. From its root, run the following commands.

```sh
python3 runtime/forge2/release.py build
node runtime/forge2/model-test.mjs
node runtime/forge2/kit-test.cjs
node runtime/forge2/hub-test.cjs
node runtime/forge2/shop-test.cjs
node runtime/forge2/forge-test.cjs
python3 runtime/forge2/release.py verify
```

Browser tests require Playwright with CHROME set to the Chromium executable. They intercept network requests and use local fixtures. Prices, quantities and basket states in review captures are illustrative. No live order, payment or message is created by these tests.
