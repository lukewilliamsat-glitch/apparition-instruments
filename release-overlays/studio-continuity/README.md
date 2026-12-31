# Production recovery

The deployed web application follows the Cloudflare Pages release series. The repository's older dist/ folder does not reproduce the December production build. This isolated branch leaves the existing release workflows and their protected branches untouched.

From this directory use Python 3 with the retained private R235 ZIP to recover the verified site and its fallback into new local folders. The eight web files under changes/ add the R240 pickup bench and slow-start recovery for Signal Forge to R235. The R240 archive can also recover R240 and R235 directly.

```sh
python3 recover.py 240 /path/to/Apparition-Release-235.zip /tmp/checked-r240
python3 recover.py 235 /path/to/Apparition-Release-235.zip /tmp/checked-r235
python3 recover.py 214 /path/to/Apparition-Release-235.zip /tmp/checked-r214
```

The fingerprint covers every public file including the headers and redirects. Each file contributes its SHA-256, two spaces, its relative path and a line feed, sorted by path. The script compares that inventory with the pinned digest before writing anything, then reads back the recovered bytes.

Only an extracted web tree belongs in a Pages deployment. Keep release archives, private account data, CAD source files, testing and operations evidence off this public branch. The helper has no network or deployment action. Use a private workspace for recovered trees.
