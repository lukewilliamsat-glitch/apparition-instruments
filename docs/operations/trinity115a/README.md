# 115A — SPECIMEN VAULT: TRINITY

Owner authority: convert, register and publish the three supplied potentiometer CAD specimens. 114C owner accepted.

## Specimens and master sources
| Reference | Geometry | GLB bytes | CAD solids / faces / triangles |
| --- | --- | ---: | --- |
| SV-007 | Alpha standard | 1,590,924 | 12 / 771 / 303,410 |
| SV-008 | Alpha push/pull | 844,448 | 20 / 538 / 144,370 |
| SV-009 | Bourns nominal 24 mm | 1,248,852 | 2 / 524 / 228,840 |

The original STEP masters remain unmodified in the owner-supplied private ZIP (Library `libfile_ca9111fa8ca0819185d12e8094bd1451`). Source hashes, CAD colour declarations, body bounds, transforms, envelopes, derived GLB hashes and stable product associations are in [the specimen register](../../../tests/trinity115a/register.json).

SV-001/002 files are unchanged. No current repository allocation was found for SV-003–006; those references remain untouched for planned components. All new models are representative: the supplied metadata does not establish an exact manufacturer part number, resistance or taper. Bourns 500K is owner supplied; CAD casing diameter measures 24.2 mm. No resistance, taper or batch printing is invented.

## Conversion and materials
- CadQuery 2.7 / OpenCascade; 0.018 mm linear / 0.075 rad angular tessellation; analytic face normals and explicit sharp boundaries.
- Reproduce with `python tests/trinity115a/convert.py OWNER_EXTRACT_DIRECTORY RAW_OUTPUT_DIRECTORY`, then gltfpack 1.0 `-c -vp 16 -vn 12 -kn -km -ke`. The equivalent direct glTF exporter avoids unnecessary Blender round-trips.
- No mesh simplification. Source logos, threads, splines, terminal openings, casing construction and switch housing remain. Named source bodies/materials and the push/pull shaft stay independently addressable.
- GLB metres; +Y shaft, +Z terminal bank; shaft-axis/rear-pot-casing origin. Per-specimen mounting datums are registered.
- Silver metal categories and the continuous rear-reflection field reuse the accepted CTS treatment. Boards, insulation, shafts, terminals and switch surfaces remain distinct. Wire, sleeve and solder materials are preserved during swaps.
- Alpha standard eyelets and normals independently drive formed capacitor leads, grounding and solder locations.
- Push/pull has three pot and six geometric switch row/column anchors, ground, axis and mounting references. No contact truth table, internal mechanism, travel, animation or switching behaviour is asserted.
- Bourns has three transformed formed-eyelet anchors, case ground, shaft axis and mounting datum. Its fused exterior receives face-based material categories without inventing an assembly.

## Inventory and use
- SV-007 references the four existing Alpha standard short/long A/B IDs. One CAD shaft represents multiple variants. Alpha Mini is excluded.
- SV-008 references eight existing Alpha push/pull IDs. SV-009 references `AI-PotS-Bourns-A500K`. Technical and commercial specifications remain authoritative in the existing catalogue.
- At [THE ARCHITECT](https://apparitioninstruments.co.uk/les-paul-kits/), select **3D harness**, then **Inspect specimen**. All three new models reuse orbit, zoom, keyboard and reset controls. **Selected harness** restores the existing selections.
- Standard CTS/Alpha changes automatically select the corresponding geometry and physical endpoints while retaining the original 50s/60s/Modern electrical derivation.
- Bourns and push/pull are inspection-only until supported builder commercial selections and validated switching configurations exist. No new purchasing options are introduced.
- The 2D installation diagram remains authoritative. Existing omitted treble-bleed, switching, pickup, selector and jack limitations remain explicit.

## Preservation and release
The cumulative build permits only the Architect entry, contract and renderer plus a builder cache identity to change; three new GLBs, the geometry manifest and technical register are added. Homepage, original specimens, capacitor labels, commercial selectors, workshop, stock, checkout, payments and accounting files are otherwise byte-identical. No migration or artificial production records.

The isolated runner verifies source/GLB seals, materials, normals, dimensions, anchors, stable associations, unsupported variants, exact static preservation and unchanged electrical derivation. Desktop/mobile rendering verifies model switching across all three styles, all specimen views, independent capacitor labels, purchase controls, orbit/zoom/reset and 2D fallback.

Protected publication retains the established actor/ref/attempt/target gates, production environments, accepted source/artifact/digests, canonical predecessor check, immediate recovery and served-byte comparisons.

Current verified release references are maintained in [CURRENT-STATE.md](../../../CURRENT-STATE.md).

## Verified publication
- Production: `dc033e38-c546-4df0-bc85-1e242c1508d7`, source `f84680a8ddc418b3ecde7d5134f1115c71dea5c5`, canonical Cloudflare source independently confirmed.
- Accepted isolated run [46433231831](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46433231831), artifact `15385257256`, retained to 28 February 2027.
- Protected publication [46433834278](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/46433834278) succeeded once; publication commit `1fec23141cd547c8e64a326b7081b94ecf207336`.
- Static SHA-256 `426995b53905679c5d4cd96a39e05c95df82869423e1ce75eb227d1e56e01b8e`; inventory `6ab4e95d6512645e74257233a766efbc6615baae3a1fe6a616ecce9db2e512a1`.
- Every added/changed file and 11 critical public routes matched sealed served bytes. Existing anonymous private-workshop denial checks also passed.
- Immediate recovery: accepted 114C `ad381695-3d45-4db6-b402-5bc6e99d6a60`, source `18a5a28f72a9fe656442ceb51bf6ed7be0d5499e`; exact previous static ZIP retained inside the sealed artifact.
- No migration: latest installed remains `20261130112528`; contact handler v4 unchanged.
- Owner inspection follows normal use. No discretionary acceptance gate remains.
- Repository release/task records and CURRENT-STATE updated. Owner expressly deferred the two Excel workbook synchronisations until isolated execution is available; observed versions roadmap 2 / task register 8 must be rechecked before writeback.

Production deployment `dc033e38-c546-4df0-bc85-1e242c1508d7`, independently confirmed successful with accepted source. Publication commit `1fec23141cd547c8e64a326b7081b94ecf207336`. All changed/new files and critical preserved routes matched the sealed served bytes. Static ZIP SHA-256 `426995b53905679c5d4cd96a39e05c95df82869423e1ce75eb227d1e56e01b8e`; inventory `6ab4e95d6512645e74257233a766efbc6615baae3a1fe6a616ecce9db2e512a1`.

Immediate recovery package `trinity115a-recovery.zip` is exact final 114C, retained in artifact `15385257256` to 28 February 2027. No migration; latest remains `20261130112528`. No stock, reservation, payment, ecommerce-order, accounting or reporting effects.

115A is published and closed. Owner inspection proceeds through normal use. CURRENT-STATE and repository release/task registers are updated. The owner explicitly deferred synchronization of the two Excel workbooks until the isolated environment becomes available again; this is recorded as SV-115A-EXCEL and does not block release closure. No personal browser was accessed.
