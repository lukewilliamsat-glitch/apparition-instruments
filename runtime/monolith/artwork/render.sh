#!/usr/bin/env bash
# Optional offline artwork build. Run from the repository root with the
# approved static/ tree unpacked. Keep the reviewed WebPs in the release.
# Needs Node 24, Blender 4.3.2, Liberation Sans, ImageMagick 6 and libwebp.
set -euo pipefail
source_dir="$(realpath "$(dirname "$0")")"
assets="$(realpath static)"
output="$(mktemp -d)"
echo "Rendering into $output"
cd "$assets"
sha256sum --check <<'PINS'
2ecc77938ab910cd5a15c20038ee119071f0e7825fe48752159b5011882e753c  assets/bleed115d/scene.bundle.mjs
09c9943f0724aeec3a9f28d07be48b25bf1ba3372c63679da4f8c7632c9bde76  assets/phantasm-home109/sv-001.glb
d749cd9d3f365bebc3928ded64413fa9fed8bd6f9839e0307edcb116f1e27dc9  assets/phantasm-home109/sv-002.glb
PINS
cd "$output"
ln -s "$assets" parent
cp "$source_dir"/{extract.mjs,maple.py,studio.py} .
# Three has no browser texture decoder here. The exporter reads the
# original dipped capacitor skin and mesh UVs from the specimen directly.
node extract.mjs
sha256sum --check <<'PINS'
2e264db90084a5e9ef3636007d4476164bf175f98457f2eaccc22b59971e9f13  assembly.bin
295fe5f6537b09d2179da91e1a8395ea6a0c62431675808c8592eefa1e7602ae  assembly.json
a2fc68acf77f7e498103160ddba9f083735ed45a8519f8a50b9904b5d79a47a5  uv.bin
437b873ea805aeba480068d601b2c58b8d9f4d9198fc7e28ea5cfc3210bf54f4  colour.webp
PINS
OPENBLAS_NUM_THREADS=1 X=-7.2 Y=-17.6 Z=6.7 ROLL=-10 LENS=54 F=.164 TX=-.82 TZ=.94 S=120 W=1748 H=1464 OUT=master \
  blender -b --factory-startup -t 8 --python-exit-code 1 --python studio.py
convert master.png -strip -define webp:method=6 -quality 90 cutaway.webp
convert master.png -resize 900x -strip -quality 89 cutaway-small.webp
echo "Review the pair in $output before copying to the site."
