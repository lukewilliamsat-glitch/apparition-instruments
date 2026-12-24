# Recovering the release 50 website

This drill reconstructs the public website and bundled assets from GitHub Actions artifact `17765233374` of [release 50](https://github.com/lukewilliamsat-glitch/apparition-instruments/actions/runs/51578352851). Its source is `a4c317190d4f373735c69ffea4ce882abc0f159e`. Keep the original archive and a trusted copy of these scripts in separate, access-controlled recovery storage before the artifact expires on 24 March 2027. Save the exact zip bytes. Downloading and repacking its contents changes the digest.

## Restore without publishing

1. Obtain a trusted checkout containing this directory. Retrieve the original artifact as `release50.zip` in a private working directory. Use Python 3.10 or later. Choose a new destination with an existing parent and exclusive access.
2. Verify the outer SHA-256 against `5e5854a3c6b3fd528dfe8392647516dbc48d3472855a225cfd05d1537d25d7e4`. The extractor also verifies that digest before opening the archive, then checks the release receipts, source commit, exact path list and each file. A mismatch or occupied destination stops recovery. Obtain a known-good original copy before trying again.
3. From the checkout root, run the commands below. The second command checks the resulting directory against the original archive again, without writing to the directory.

```sh
python3 runtime/anchor2/site/restore.py release50.zip static
python3 runtime/anchor2/site/restore.py release50.zip static --verify-only
```

Expect 837 files and 55,967,888 bytes. The reference manifest SHA-256 is `ccdc54fc493dbff06d331c2a03ac932f3df65d9aa74db4aa7038fc9db5d95b87`. A successful restore includes 125 HTML files, 87 bundled images including six product photographs, and 14 web models with valid GLB headers and geometry metadata. The fixed reference is specific to this release. For another release, independently verify and review the source, size, asset counts and digests before changing the pins.

## Repeat the drill

Use a separate clean checkout with the original zip, Node 22, Playwright 1.56.1 available to Node and installed Chrome in `CHROME`. Run `bash runtime/anchor2/site/run.sh` from the checkout root **instead of** the manual extraction above. The script requires an absent `static` destination. It tests a corrupt package, occupied destination and five damaged-tree cases on disposable copies. The browser uses in-memory request interception with DNS disabled. It serves the extracted files unchanged, substitutes an empty external font stylesheet, simulates an unavailable data service, exercises the homepage and interactive controls, decodes bundled images, and checks that checkout blocks submission and retains a synthetic basket.

Read `proof/site.json` only after success. The restoration clock starts at the local archive read and includes hash checks, extraction, model checks, a move into position on the same filesystem and final verification. Archive retrieval, fault injection, browser testing and a public cutover are outside that figure. The browser and fault tests have independent timings.

## Recovery boundary

The restored JavaScript still points to real services. Keep the restored directory offline. Use the supplied intercepted browser until a separate isolated service environment has been verified. No DNS, Cloudflare, account, payment or database changes are made. Follow the separately approved publication procedure only after establishing compatibility with the intended database and checkout versions. Live catalogue values, remote storage objects, customer data, provider configuration and private CAD masters require separate recovery.

## Release 50 media exception

A successful byte restore preserves a source defect. Three Kit Builder fallback PNGs in `assets/evolution115c/` contain a truncation warning and incomplete image data. Their Git blobs match the original [115C thumbnails](https://github.com/lukewilliamsat-glitch/apparition-instruments/tree/e048efcc72f617a21105ab139d5b8d5670029277/tests/evolution115c/thumbnails). Affected IDs are SV-001, SV-007 and SV-009. They may leave “Image unavailable” when a product has no photograph and its specimen is selected. The files are distinct from the six bundled product photos.

The browser checks all 87 images and requires the exact three known decode failures with pinned digests. Any difference fails the drill. A passed extraction with `media_state=degraded` must stay marked as degraded. On a separate WebGL page, the original public Specimen Vault viewer renders three **new** 512×512 review candidates from the corresponding pinned GLB files. The drill checks visible pixels, clipping, distinct content and decoding. These PNGs are written under `recovered-media/` outside the restored tree, with their provenance in the report. Use a clean destination for each repeat. Do not use the generated images as evidence of recovery of the original PNG bytes. Inspect them visually before proposing any separately authorised site repair.
