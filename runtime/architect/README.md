# ARCHITECT

The Engineering dialog reads the current Signal Forge graph. Opening it makes a local comparison with an editable copy. Apply uses the existing instrument configuration, history, sharing and kit handoff. Trial settings and tolerance sweeps are temporary. Inspect and parts views follow the trial. Commerce and locating a part in Forge require the trial to be applied first.

## Scope and limits

- Editable studies cover the standard full-series Les Paul and SG two-volume, two-tone graphs. Other circuits retain existing single-channel analysis where supported. Unsupported diagrams and responses explain their limits. The combined study models equal in-phase sources sharing one cable and input. The Modern and 60s ideal networks have equivalent tone impedance. The 50s feed connects at the volume wiper.
- The sweep samples 301 frequencies from 20 Hz to 20 kHz. The shaded range varies one selected component at nine values. These electrical estimates do not predict audibility, confirm measured tolerances or certify the physical assembly.
- Inspect uses six already published Vault models. Terminal lists come from the circuit graph and remain usable without WebGL. The schedule excludes consumables. Component offers require a value match, an explicit selection, a refreshed product and an allowed ordering state. Confirm dimensions and fit separately. The existing basket also checks the combined quantity.
- No deployment of services, database writes, entitlement changes or catalogue changes. The only modified existing public files are the Forge entry HTML and JavaScript. A new versioned directory contains six assets.

## Reproduction

Use the exact GRIMOIRE II archive and manifest pinned in the workflow. Run the following from the repository root on a clean extracted static tree with the parent baseline.sha. Use the workflow Playwright version and browser.

    node runtime/architect/build.mjs
    node runtime/architect/test.mjs
    node runtime/architect/journey.cjs
    python3 runtime/architect/audit.py

The build checks paths.json. Regenerate it with --record only during a reviewed source update on a clean parent. Tests compare the analysis to an independent nodal solver and exercise desktop, touch, blocked orders, stale offers, exports, models and fallback. All browser requests use intercepted fixtures.

## Publication

The workflow retains the four preflight jobs and the protected production approval. The publisher verifies GRIMOIRE II is still current, uploads the verified archive once, checks public routes and assets and separately checks the privacy page. The previous Pages deployment is 7dcb4982-644d-4819-aac3-288fea3f1904. If recovery is needed, verify that deployment against the pinned parent before using the existing owner-controlled Pages rollback.
