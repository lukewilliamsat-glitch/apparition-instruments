"""Compose the revised homepage inside the approved shop shell."""
import re
from pathlib import Path
from hashlib import sha256

src = Path(__file__).resolve().parent
root = Path('static')
index = root / 'index.html'
def digest(path):
    return sha256((root / path).read_bytes()).hexdigest()

for asset, expected in {
    'index.html': '4e923d2d1a5830e84bd78a3ab03f5d891f54a8363bda3814b17d5c88fc3a9afb',
    'assets/bleed115d/scene.bundle.mjs': '2ecc77938ab910cd5a15c20038ee119071f0e7825fe48752159b5011882e753c',
    'assets/phantasm-home109/sv-001.glb': '09c9943f0724aeec3a9f28d07be48b25bf1ba3372c63679da4f8c7632c9bde76',
    'assets/phantasm-home109/sv-002.glb': 'd749cd9d3f365bebc3928ded64413fa9fed8bd6f9839e0307edcb116f1e27dc9',
    'visual/ascension/635481eafa5da29d/the-violinist.webp': '635481eafa5da29de645e9a89b3751a78b79711cf64cc9646b631720722f572c',
}.items():
    if digest(asset) != expected:
        raise SystemExit('Unexpected homepage baseline for ' + asset)

old = index.read_text()
start = '<main id="monolith">'
head = old[:old.index(start) + len(start)].replace('href="#ph-void"', 'href="#mn-intro"')
story = (src / 'story.html').read_text()
marker = '<!-- SIGNAL FORGE -->'
if story.count(marker) != 1:
    raise SystemExit('Missing Signal Forge slot')
story = story.replace(marker, (src / 'forge.html').read_text().strip())
if story.count('<h1') != 1 or story.count('<canvas') != 1 or story.count('id="signal-forge"') != 1:
    raise SystemExit('Invalid homepage structure')
for name in ['home.css', 'home.mjs']:
    path = 'monolith/' + name
    head, count = re.subn(re.escape(path) + r'\?v=[a-f0-9]+', path + '?v=' + digest(path)[:12], head)
    if count != 1:
        raise SystemExit('Missing versioned asset ' + name)
css = '<link rel="stylesheet" href="/monolith/forge.css?v=' + digest('monolith/forge.css')[:12] + '">'
head = head.replace('</head>', css + '\n</head>')
index.write_text(head + '\n' + story.rstrip() + '\n' + old[old.index('</main>'):])
