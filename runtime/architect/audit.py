from pathlib import Path as P
from hashlib import sha256
import json, re
base={k.removeprefix('./'):v for v,k in (s.split('  ',1) for s in P('baseline.sha').read_text().splitlines())}
out={p.relative_to('static').as_posix():sha256(p.read_bytes()).hexdigest() for p in P('static').rglob('*') if p.is_file()}
manifest=json.loads(P('runtime/architect/paths.json').read_text())
forge='circuit-forge/'
rev,=set(re.findall('architect-[0-9a-f]{16}',P('static/circuit-forge/index.html').read_text()))
expected={forge+f for f in ['app.mjs','index.html']}
expected.update({forge+rev+'/'+f for f in ['analysis.mjs','parts.mjs','studio.mjs','paper.mjs','graph.mjs','studio.css']})
assert len(base)==737 and len(out)==743 and base|manifest==out and set(manifest)==expected
assert {k for k,v in out.items() if base.get(k)!=v}==expected
for folder, ids in [('assets/phantasm-home109',['001','002']),('visual/immersion',['012','013']),('assets/specimens',['020','021'])]:
 for i in ids:
  assert folder+'/sv-'+i+'.glb' in base
for guide in ['pickup-inductance','guitar-pot-lug-numbering-wiring','guitar-three-way-toggle-switch-wiring','output-jack-faults','treble-bleeds','how-a-guitar-tone-control-works','modern-vs-50s-les-paul-wiring']:
 assert 'luthier-hub/'+guide+'/index.html' in base
print('PASS Forge entry and six versioned files only. 735 original files byte-identical, all specimens and guide links present.')
