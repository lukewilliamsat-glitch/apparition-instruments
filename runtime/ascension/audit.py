"""Run after all browser tests. Compare every output with the sealed parent."""
from pathlib import Path
from hashlib import sha256
from html.parser import HTMLParser
from urllib.parse import urljoin,urlsplit
from xml.etree import ElementTree as ET
import collections,json,re
manifest=json.loads(Path('runtime/ascension/paths.json').read_text())
prev={k.removeprefix('./'):v for v,k in (s.split('  ',1) for s in Path('baseline.sha').read_text().splitlines())}
root=Path('static')
actual={p.relative_to(root).as_posix():sha256(p.read_bytes()).hexdigest() for p in root.rglob('*') if p.is_file()}
assert len(prev)==714 and len(actual)==719 and prev|manifest==actual
changed={k for k,v in actual.items() if prev.get(k)!=v}
assert changed==set(manifest) and len(changed)==87
origin='https://apparitioninstruments.co.uk'
urls=[e.text for e in ET.parse(root/'sitemap.xml').iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
assert len(set(urls))==len(urls)==77
assert 'Sitemap: '+origin+'/sitemap.xml' in (root/'robots.txt').read_text()
paths={urlsplit(url).path for url in urls}
assert len([p for p in paths if p.startswith('/products/')])==12
assert all(u.startswith(origin+'/') and u.endswith('/') and not re.match('^/(admin|account|checkout|basket|invoice)/',urlsplit(u).path) for u in urls)
assets={k for k in changed if k.startswith('visual/ascension/')}
assert len(assets)==4 and all(k.split('/')[2]==actual[k][:16] for k in assets)
assert changed==assets|{p[1:]+'index.html' for p in paths}|{'products/index.html','products/sbe-600/index.html','products/app.mjs','storefront/entry.mjs','_headers','sitemap.xml'}
ids=collections.defaultdict(set)
links=[]
class Page(HTMLParser):
 def handle_starttag(self,t,a):
  d=dict(a)
  if 'id' in d:
   assert d['id'] not in ids[path],(path,d['id'])
   ids[path].add(d['id'])
  if t in ('a','link','img','script','source'):
   v=d.get('href',d.get('src',''))
   if v:
    q=urlsplit(urljoin(url,v))
    if q.netloc=='apparitioninstruments.co.uk': links.append((q.path,q.fragment))
for url in urls:
 path=urlsplit(url).path
 s=(root/(path[1:]+'index.html')).read_text()
 Page().feed(s)
 assert s.lower().count('<!doctype')==1 and s.count('<title>')==1 and s.count('rel="canonical"')==1 and 'rel="canonical" href="'+url+'"' in s,path
 assert s.count('name="description"')==1 and 'noindex' not in s.lower() and 'class="skip"' in s,path
 schemas=[json.loads(x) for x in re.findall(r'<script type="application/ld\+json">(.*?)</script>',s,re.S)]
 if path.startswith('/products/'):
  assert 'id="product-detail"' in s and 'property="og:title"' in s
  assert any(x.get('@type')=='BreadcrumbList' for x in schemas)
  assert '"offers"' not in s and 'class="product-price"' not in s
 if path.startswith('/components/'): assert '£7.49' not in s
for path,frag in links:
 assert (root/(path[1:]+('index.html' if path.endswith('/') else ''))).is_file(),path
 if frag and path in paths:assert frag in ids[path],(path,frag)
before=after=0
for k in assets:
 if k.endswith('.webp'):
  after+=(root/k).stat().st_size
  before+=(root/'assets'/(Path(k).stem+'.png')).stat().st_size
assert after<before*.12
print('PASS',len(links),'internal references, 77 canonical pages, 12 product routes, artwork bytes',before,'to',after)
print('PASS 719 files, 632 unchanged parent files, 82 replacements, 5 additions')
