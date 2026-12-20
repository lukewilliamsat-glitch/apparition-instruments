from pathlib import Path as P
from hashlib import sha256
import json
base={k.removeprefix('./'):v for v,k in (s.split('  ',1) for s in P('baseline.sha').read_text().splitlines())}
out={p.relative_to('static').as_posix():sha256(p.read_bytes()).hexdigest() for p in P('static').rglob('*') if p.is_file()}
manifest=json.loads(P('runtime/grimoire2/paths.json').read_text())
guides=json.loads(P('static/luthier-hub/knowledge.json').read_text())['guides']
assert len(guides)==34
expected={'grimoire/'+k for k in ['library.mjs','field.css','trails.mjs','numbers.mjs','plot.mjs','trials.mjs','index.html']}
expected.update({'sitemap.xml','luthier-hub/knowledge.json','luthier-hub/discovery.json','luthier-hub/index.html','luthier-hub/categories/potentiometers/index.html','luthier-hub/categories/tone-controls/index.html'})
for x in guides:
 p=x['canonical'].removeprefix('https://apparitioninstruments.co.uk/')+'index.html'
 assert p.startswith('luthier-hub/') and len(p.split('/'))==3
 expected.add(p)
assert len(base)==729 and len(out)==737 and base|manifest==out and set(manifest)==expected
assert {k for k,v in out.items() if base.get(k)!=v}==expected
print('PASS 34 articles, public library, metadata and guide assets only. 690 original files are byte-identical.')
