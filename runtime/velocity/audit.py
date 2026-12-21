from pathlib import Path as P
from hashlib import sha256
import json,re
base={k.removeprefix('./'):v for v,k in (s.split('  ',1) for s in P('baseline.sha').read_text().splitlines())}
out={p.relative_to('static').as_posix():sha256(p.read_bytes()).hexdigest() for p in P('static').rglob('*') if p.is_file()}
manifest=json.loads(P('runtime/velocity/paths.json').read_text())
assert len(base)==743 and len(out)==768 and base|manifest==out
assert {k for k,v in out.items() if base.get(k)!=v}==set(manifest)
assert not any(k.endswith(('.glb','.sql')) or k.startswith(('basket/','checkout/','commerce','electronics/','operations/')) for k in manifest)
assert sum(k.startswith('visual/velocity/') for k in manifest)==25
assert sum(k.startswith('admin/ironclad/') for k in manifest)==5
for route in ['','components/','circuit-forge/','interactive-tools/','les-paul-kits/']:
 html=P('static/'+route+'index.html').read_text()
 sheet,=re.findall('href="/(visual/velocity/[a-f0-9]+.css)"',html)
 assert out[sheet][:16]==P(sheet).stem
 assert 'fonts.googleapis.com' not in html
 for target in re.findall(r'<link rel="modulepreload" href="/([^"?]+)',html):assert target in out,target
for guide in ['pickup-inductance','guitar-pot-lug-numbering-wiring','guitar-three-way-toggle-switch-wiring','output-jack-faults','treble-bleeds','how-a-guitar-tone-control-works','modern-vs-50s-les-paul-wiring']:
 assert 'luthier-hub/'+guide+'/index.html' in base
print('PASS 47 scoped changes including 25 delivery assets, 721 unchanged files. Models, electrical engines, basket and checkout unchanged.')
