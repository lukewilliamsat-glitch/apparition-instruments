import hashlib,json,pathlib
P=pathlib.Path
base={k.removeprefix('./'):v for v,k in (s.split('  ',1) for s in P('baseline.sha').read_text().splitlines())}
out={p.relative_to('static').as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in P('static').rglob('*') if p.is_file()}
manifest=json.loads(P('runtime/masterwork/paths.json').read_text())
expected={'admin/artificer/'+x for x in ['bench.mjs','matching.mjs','index.html','paper.mjs','paper.css','station.mjs','diagram-only.mjs']}
expected.update({'admin/quartermaster/workshop.mjs','admin/orders/app.mjs','admin/herald/entry.mjs','admin/herald/index.html','admin/herald/repository.mjs'})
assert len(base)==725 and len(out)==729 and base|manifest==out and set(manifest)==expected
assert {k for k,v in out.items() if base.get(k)!=v}==expected
print('PASS Artificer, order and packing links, private HERALD report. All 717 other files are identical to HERALD.')
