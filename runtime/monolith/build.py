"""Recompose the homepage within the original navigation and operations shell."""
from pathlib import Path
from hashlib import sha256
import re
import subprocess

src = Path(__file__).resolve().parent
index = Path("static/index.html")
old = index.read_text()
if sha256(old.encode()).hexdigest() != '2caedfe95707ce1b267f9007859818b1e31eb83e659be628da5a8cfb56daa877':
    raise SystemExit("Unexpected homepage baseline")
head, body = old.split('<main>')
original, footer = body.split('</main>')
news = re.search(r'<section class="latest-news".*?</section>', original).group()
story = (src / "story.html").read_text()
assert story.count('<!-- news -->') == 1
# Keep the announcement and availability service running unchanged. On this
# page, render news from its cached presentation only within the publishing window.
story = story.replace('<!-- news -->', news.replace('data-latest-news', 'data-latest-news-home'))
for controller in ('forge-reveal.mjs', '/assets/bleed115d/home.mjs'):
    head, n = re.subn('<script type="module" src="' + re.escape(controller) + r'\?[^"]+"></script>', '', head)
    assert n == 1
head = head.replace('data-unity="home" class="home-page', 'data-unity="monolith" class="monolith-page')
head = head.replace('class="skip" href="#range"', 'class="skip" href="#ph-void"')
head = head.replace('name="theme-color" content="#111111"', 'name="theme-color" content="#0b0b0b"')
head = head.replace('<link rel="stylesheet" href="/visual/velocity/', '''<link rel="preload" as="font" href="/monolith/Regular.woff2" type="font/woff2" crossorigin>
<link rel="preload" as="font" href="/monolith/Regular_Italic.woff2" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/visual/velocity/''')
head = head.replace('</head>', '''
<link rel="stylesheet" href="/monolith/home.css">
<script type="module" src="/monolith/home.mjs"></script>
</head>''')
head = head.replace('href="/basket/">Basket <span data-basket-count>', '''href="/basket/"><svg width="18" height="20" viewBox="0 0 20 22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.35"><path d="M2.5 6.5h15L19 20H1z"/><path d="M6 9V6a4 4 0 0 1 8 0v3"/></svg>Basket <span data-basket-count>''')
page = head + '<main id="monolith">\n' + story + '</main>' + footer
assert page.count('<h1') == 1
assert 'data-latest-news' in page and 'data-basket-count' in page
assert all(name in page for name in ('site.mjs','/specimen-vault/nav.mjs','/visual/unity/', 'application/ld+json'))
assert 'style=' not in story
index.write_text(page)
subprocess.run(['node', str(src / 'preset.mjs')], check=True)
