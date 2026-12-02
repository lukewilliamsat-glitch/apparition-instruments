# 118 — SIGNAL FORGE: SYNTHESIS

## Production · 2 December 2026

| Reference | Value |
| --- | --- |
| Production | `53ac710c-3538-4ed1-9abe-4f4e885462ac` |
| Application source | `df5803c92b4aaefab8721c312af07731aa2e2c72` |
| Protected acceptance | [46870339359](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46870339359), artifact `15596268927` |
| Protected publication and live readback | [46870780245](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46870780245), publication commit `e4d407a4b0c3254b51520b10cd7e6e13555647ca` |
| Database | Existing `20261201172425`. No migration in 118. |
| Immediate static recovery | 117 `77cea4aa-e7fd-4c12-b3f0-c59033076787` at `286fbcb80fbe1af3e5467d668c6cb07f317e1c12`, [publication 46865967990](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46865967990). |

## HOME-04 · Case returns

The Modern Les Paul graph (`neckToneGround`, `bridgeToneGround`) joins tone-pot lug 1 to case, with lug 2 to the capacitor. The CTS SV-001 exterior mesh and documented terminal-bank/case origin establish the installed attachment locations. The blade of the lug, routing clearance and joint face are checked against the existing approved CAD in the rotated rear-view assembly. Both returns use their own terminal orientation. The inter-case ground, capacitor leads, solder, CTS stamps and lighting remain. ARCHITECT Harness, Installed and X-ray share the route construction for CTS and retain their wiring-specific ground terminals. The accepted Alpha geometry and catalogue restrictions remain.

## HOME-05 · Working analysis

The existing Modern Tele neck-pickup demo uses the same diagram renderer and circuit graph as Forge. Volume and tone are adjustable from 0 to 10. Choices are None, PRS style (180 pF), Classic (1 nF), Duncan style and Premium Orange Drop (both 1 nF in parallel with 150 kΩ). The physical components shown follow the selected example. Premium and Duncan share the same nominal circuit and response. The optional reference is the same state without a bleed. The graph is fixed to the ideal pickup source from 20 Hz to 20 kHz. Volume zero is an exact mute at the display floor. Reset returns to 10/10, None without comparison.

Explore Signal Forge transfers the nominal electrical state and knobs into Signal Lab. The physical Premium selection transfers as the equivalent parallel-RC network. Forge shows shared position indicators on circuit diagrams, updates rapid knob changes once per frame, omits the redundant no-bleed A/B trace and rejects an auxiliary network that fails the supported terminal/topology checks. Existing instrument, tracing, configuration persistence, Generator and authorised kit handoffs remain. Diagram witnesses indicate control positions and keep fixed lug names and conductors.

## Verification and owner inspection

- [Electrical/renderer acceptance](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46870339359) used independent nodal calculations, fixed references, muted and full-scale settings, tone capacitor and loading cases, all nominal bleed networks and topology/keeper cases. It raycast the actual SV-001 metal face at each joint and checked adjacent eyelet clearance. Desktop, tablet, touch, keyboard, reduced motion and live handoff were exercised against the sealed package.
- [Production workflow](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46870780245) verified the sealed files at the public domain, key commercial routes, shared models, private access gates and legacy redirects. No production transactions were generated.
- [Know Your Circuit](https://apparitioninstruments.co.uk/#signal-forge). Scroll to 04 / ANALYSE. Set volume to 4 and tone to 6, choose Duncan and tick Compare. Switch to Premium Orange Drop to compare the same nominal curve. Set volume to zero, then Reset circuit. Use Explore Signal Forge to inspect the current settings in full Signal Lab.
- [The Revelation](https://apparitioninstruments.co.uk/#ph-revelation). Inspect both right-hand tone pots between each lug bank and its rear casing. In the [Les Paul builder](https://apparitioninstruments.co.uk/les-paul-kits/#live-preview) choose CTS and compare Modern with 50s/60s in Harness, Installed and X-ray.
- Model inputs represent generic pickup, taper and loading assumptions. The public response remains Modern and supported single-pickup states. Combined pickups, unverified split pickups and 50s/60s response remain outside scope. The wiring diagrams and commercial controls retain existing support. Push/pull and partial split remain commercially restricted.

Continuity records and both master workbooks were updated in place. 116B and its six disabled automations are preserved. 119–121 and exact-unit precision capacitance QC remain on the roadmap. [Current state](https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/synthesis118/CURRENT-STATE.md).
