"""Reinstate the earlier harness in the exact approved MONOLITH homepage."""
from pathlib import Path
from hashlib import sha256

src = Path(__file__).resolve().parent
index = Path('static/index.html')
old = index.read_text()
if sha256(old.encode()).hexdigest() != '9917fa5441450bc6fd8be39319d9752e08ffbe44574a7434261f718f2809732a':
    raise SystemExit('Unexpected MONOLITH homepage baseline')
scene = Path('static/assets/bleed115d/scene.bundle.mjs')
if sha256(scene.read_bytes()).hexdigest() != '2ecc77938ab910cd5a15c20038ee119071f0e7825fe48752159b5011882e753c':
    raise SystemExit('Original harness renderer does not match the previous deployment')
for asset in ('sv-001.glb', 'sv-002.glb'):
    if not (Path('static/assets/phantasm-home109') / asset).is_file():
        raise SystemExit('Missing PHANTASM specimen ' + asset)

start = '<section id="ph-home"'
stop = '<section class="mn-paper" id="range">'
story = (src / 'story.html').read_text()
hero = story[story.index(start):story.index(stop)]
if hero.count('<h1') != 1 or hero.count('<canvas') != 1 or 'style=' in hero:
    raise SystemExit('Invalid harness markup')
head = old[:old.index(start)]
for asset in ('home.css', 'home.mjs'):
    path = '/monolith/' + asset
    assert head.count(path) == 1
    key = sha256(Path('static' + path).read_bytes()).hexdigest()[:12]
    head = head.replace(path, path + '?v=' + key)
index.write_text(head + hero + old[old.index(stop):])
