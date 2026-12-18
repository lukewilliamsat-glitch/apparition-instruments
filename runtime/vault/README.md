# Workshop specimens

Use the shared factories in models.mjs for the original procedural finishes and display units in mm. Pass the existing SV-002 and SV-004 specimen scenes to premiumBleed. The Workshop caches these and uses one renderer. The portable assets are in metres and require MeshoptDecoder. They retain the material groups and markings. Standard glTF materials approximate the live shader effects.

| Record | Reusable web asset | Mesh instances | Triangles |
| --- | --- | ---: | ---: |
| SV-020 Apparition Humbucker | /assets/specimens/sv-020.glb | 10 | 66,938 |
| SV-021 Premium Orange Drop Treble Bleed | /assets/specimens/sv-021.glb | 14 | 74,754 |

The two representative records are staged as drafts. After protected publication verify both public files against runtime/immersion/paths.json, then activate only unchanged revision 1 drafts with the matching metadata.glbSHA256 and metadata.webModel. Set state to approved and public_url to the reviewed webModel. Keep geometry null. Do not change SV-006, private SV-011 or any product associations. If reverting, withdraw these two URLs before restoring the prior site.

For a deliberate rebuild, use the verified static tree, runtime/spectre dependencies, Playwright 1.56.1 on NODE_PATH, CHROME and gltfpack 0.25.0 on PATH. Run node runtime/vault/generate.cjs from the repository root. Inspect the generated static/assets/specimens files in the Vault, copy the reviewed files to runtime/vault and record the new build digests. Rasterisation can vary with installed fonts. Releases use pinned binaries and never rebuild the lettering at deployment time.
