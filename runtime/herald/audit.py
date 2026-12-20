import hashlib,json,pathlib
P=pathlib.Path
base={k.removeprefix('./'):v for v,k in (s.split('  ',1) for s in P('baseline.sha').read_text().splitlines())}
out={p.relative_to('static').as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in P('static').rglob('*') if p.is_file()}
manifest=json.loads(P('runtime/herald/paths.json').read_text())
expected={'admin/application.mjs'}|{'admin/herald/'+x for x in ['index.html','entry.mjs','model.mjs','desk.mjs','repository.mjs','herald.css']}
assert len(base)==719 and len(out)==725 and base|manifest==out and set(manifest)==expected
assert {k for k,v in out.items() if base.get(k)!=v}==expected
print('PASS only COMMAND navigation and the six HERALD assets differ. All 718 other files match ASCENSION.')
