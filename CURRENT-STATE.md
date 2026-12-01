# CURRENT STATE — Apparition Instruments

Updated 1 December 2026. 115E ECLIPSE refinement is in progress. Read this before the historical handovers.

## Verified production

| Reference | Verified value |
| --- | --- |
| Current release | 115D — THE BLEED, published and verified |
| Cloudflare production | `5bf07b29-f627-4f3c-bf60-35cfc0d2b271` on `apparitioninstruments.co.uk` |
| Source | `engineering/bleed115d` at `cedaf7ca2da5564bc10849c6d67eafa200538248` |
| Publication branch and commit | `engineering/phoenix66-preview` at `997bae5fcfb535b5b2ea91385513a4c8a3f77ea8` |
| Protected publication and live verification | [46633914804](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46633914804), successful |
| Isolated acceptance and sealed artifact | [46633165229](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46633165229), artifact `15479259321` |
| Database | `20261201110909` `bleed115d_resistors_and_specimens`, installed and read back |
| Immediate recovery | 115C `f99083c7-92e5-43df-9767-8c21a38fb833`, [46499660649](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46499660649), source `e048efcc72f617a21105ab139d5b8d5670029277` |

The 115C application recovery is a static rollback. The additive database migration remains installed.
No unpublished 115D migration, release candidate or private revision activation remains in flight.

## Module status and open work

| Module | Current state |
| --- | --- |
| Inventory | Admin list and save preflight exclude embedded photos. The editor retrieves one photo on demand. Existing CMF55 1.1 kΩ and 2.2 kΩ records are in Resistors. Full category administration is deferred. |
| THE ARCHITECT | Four existing treble bleed choices have circuit-driven 3D previews: cap-only film, PRS-style cap-only, Duncan-style parallel RC and premium parallel RC. Modern and 60s retain existing availability. 50s remains excluded. Accepted 2D diagrams and existing switch/jack add-ons remain active. |
| SPECIMEN VAULT | Original representative SV-003–006 public GLBs and catalogue entries. Both split resistor records have a representative SV-004 association. 115C private custody and uploader v2 remain active. CTS SV-019/018A/018B and private switch/jack models remain restricted. |
| PHANTASM | Homepage CTS exterior stamp orientation, opaque inspection de-emphasis and camera framing corrected. Desktop/mobile inspection mode transitions passed. Legacy `/phantasm/` redirects remain live. Cached thumbnail refresh remains open. |
| THE WORKSHOP | 114C refinements accepted. Workshop enquiries, instruments, quotations, job cards and services management remain operational. Secure photography remains deferred. |
| Commerce and operations | Existing basket, checkout, pricing, stock authority, UNITY, IRONCLAD, QUARTERMASTER, ECLIPSE and OMNISCIENCE paths retained. No new stock consumption, reservations, orders, payment or accounting behaviour. |

115C is owner accepted. 115D is ready for normal-use owner review, especially the original CTS short-shaft inventory editor and homepage framing on the owner's devices.

**Next action.** Review 115D through normal use. To enable the next scoped commercial release, obtain eligible positive stock and document both actual Alpha and PCB-style CTS switching patterns. Label and photograph an unplugged switch from each eligible SKU, test the common and each throw on both poles in the pushed and pulled positions, then verify the pushed circuit is full humbucker and the pulled circuit routes the coil-series link via the specified resistor to ground. Validate the resulting SKU, BOM and checkout path before activation. Keep private geometry restricted until public-use rights and terminal mapping are evidenced. Await owner authorisation for new work.

**Deferred scope.** Dynamic category management, separate series-RC product geometry, exact unverified component markings, cached CTS thumbnail update, and commercial push/pull/partial split activation. No currently active push/pull variant had stock at release. Long-shaft CTS uses the existing public fallback. Switch/jack installation stays on the existing 2D reference. Follow-on documentation and generator integration can reuse the circuit and asset references under separate scope.

**Records.** [115D receipt](docs/operations/bleed115d/README.md) · [Roadmap](docs/operations/bleed115d/ROADMAP.md) · [Release register](docs/operations/astra-succession/02-RELEASE-QUEUE.md) · [Task register](docs/operations/astra-succession/03-ENGINEERING-WORKSTREAMS.md) · [Architecture and authority](docs/operations/astra-succession/04-SAFETY-AND-AUTHORITY.md) · [Resource Efficiency Directive](docs/operations/astra-succession/07-OPERATING-POLICY.md) · [Owner authorisation](docs/operations/bleed115d/AUTHORISATION.md).

**Excel.** Both master workbooks synchronised through 115D, including Addendum A and the outstanding activation work. Roadmap version 3 and task register version 9. Existing rows retained and task summary counts extended.

## Active authorisation 115E — ECLIPSE refinement

Production remains the verified 115D baseline above. Engineering branch `engineering/eclipse115e` is preparing the compact profitability editor, automatic immutable order-cost evidence and isolated financial regressions. AI-010044 is a read-only reference. QUARTERMASTER packaging 10p and actual postage 91p exist; acquisition attribution is absent. No business record was changed. Next step is isolated SQL and browser acceptance, followed by the scoped migration and protected publication. 116 MARKETPLACE CONVERGENCE follows this refinement under separate authorisation.

