# 115D — THE BLEED release receipt

Published and live-verified 1 December 2026. Production `5bf07b29-f627-4f3c-bf60-35cfc0d2b271`. [Rolling state and exact recovery references](../../../CURRENT-STATE.md).

## Delivered

- Admin Components list 500s coincided with database statement timeouts on `select=*`. The list covers all categories and the embedded image payload totalled approximately 11.9 MB across 36 records. The Admin index and save preflight now project the required columns. A single record's image loads on edit. Unchanged images are omitted from saves. Timeout feedback retains the prohibition on browser-local fallback. Fixture checks covered the request shapes and editor rendering. A positive live Admin edit remains owner review.
- Migration `20261201110909` moved `RES-VISH-CMF55-1K1-1P` and `RES-VISH-CMF55-2K2-1P` from Other to Resistors. Their IDs, quantities, costs, prices, descriptions, order history and individual retail visibility were preserved. Enter resistance in Ω, kΩ or MΩ. Equivalent values are stored in Ω. Model associations are representative and preserve any prior binding. Standalone 1 nF capacitor and 150 kΩ commercial records were not introduced. The complete assemblies retain existing stock and costing.
- Four existing treble bleed options have 3D previews on the volume controls where their accepted graph contains the expected connections. The cap-only film and ceramic PRS-style options and the Duncan-style and premium parallel RC assemblies use the existing controls and 2D definitions. The model positions leads and solder joints at the validated volume lug anchors. Removing the option removes its 3D assembly. Existing 50s eligibility and pricing are preserved. A separate series-RC SKU and exact physical markings remain unsupported.
- The public SV-001 CTS exterior stamp normal map was oriented for exterior reading. Chapter II dims non-selected parts with opaque materials and adjusts inspection framing. Isolated rapid switching passed for desktop and mobile. Original approved thumbnail refresh is deferred. The accepted homepage and legacy redirect remain in service.
- Existing assembly cache entries distinguish bleed topology. In isolated Chromium, nine warmed scene-build calls measured 0–0.3 ms, with 19.5–139.9 ms for the three recorded cold calls. These are scene-build timings. Existing rendering suspension, controls, cache bounds and camera behaviour were reused.

| Specimen | Representative public geometry | Final GLB bytes |
| --- | --- | ---: |
| SV-003 | CDE 225P premium treble bleed capacitor | 32,388 |
| SV-004 | Vishay Dale CMF55 axial resistor | 14,236 |
| SV-005 | Standard film treble bleed capacitor | 32,368 |
| SV-006 | Parallel RC assembly | 54,084 |

## Active commerce and retained limitations

Alpha push/pull +£4.50 and CTS +£6.50 per upgraded pot, and partial split +£3.50 per pickup remain centrally recorded disabled prices. Release stock checks found zero available units across active push/pull variants. Stocked long-shaft B variants were inactive. The 1.1 kΩ neck and 2.2 kΩ bridge resistor records now exist in the dedicated category. Actual Alpha and CTS side-PCB continuity, compatible passive humbucker wiring, verified BOM and eligible stock are required for activation. The 18VRG representative CAD cannot establish terminal locations for the PCB-style stock. See the exact owner continuity test in [CURRENT-STATE.md](../../../CURRENT-STATE.md).

CTS standard long-shaft SV-019 and CTS 18VRG SV-018A/B stay private; the existing public fallback is retained. The established switch/jack add-ons and 2D configurations remain live at their existing prices. SV-012/SV-013 public 3D and shaft specification expansion need use rights and verified terminal or physical dimensions. Alpha long-shaft exact geometry and a dynamic category editor are deferred. No checkout, stock, costing, payment or finance workflow was activated.

## Evidence

[Isolated acceptance 46633165229](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46633165229) verified migration fixtures, resistance units, Admin projections, four electrical graphs, CTS/Alpha swaps and homepage inspection. The protected [publication and readback 46633914804](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46633914804) compared every changed/new public file, critical routes and shared assets, and verified all three permanent redirects. Anonymous private read/write/signing and upload requests were denied. Private object listing was empty. The live public assignment feed exposes ten existing approved assignments. Independent Cloudflare readback confirmed the exact source commit and production deployment. The accepted 115C production deployment is retained as immediate application recovery.
