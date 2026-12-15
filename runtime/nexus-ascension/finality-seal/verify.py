import json, hashlib, pathlib, subprocess, zipfile, os
from tempfile import TemporaryDirectory
m=json.loads(pathlib.Path('runtime/nexus-ascension/finality-seal/release-inventory.json').read_text())
assert m['status']=='REVIEW_ONLY_NOT_INSTALLER'
assert not os.environ.get('SUPABASE_ACCESS_TOKEN')
seen=set(); count=0
for group in m['groups']:
    assert set(group['requires']) <= seen
    seen.add(group['id'])
    for f in group['files']:
        assert subprocess.check_output(['git','hash-object',f['path']],text=True).strip()==f['gitBlob'], f['path']
        count+=1
print(f'{count} repository candidate paths verified against pinned Git blobs')
with TemporaryDirectory() as tmp:
    for artifact in m['artifacts']:
        b=subprocess.check_output(['gh','api',f"repos/{os.environ['GITHUB_REPOSITORY']}/actions/artifacts/{artifact['id']}/zip"])
        assert hashlib.sha256(b).hexdigest()==artifact['sha256'], artifact['name']
        p=pathlib.Path(tmp)/'archive.zip';p.write_bytes(b)
        with zipfile.ZipFile(p) as z:
            files={n for n in z.namelist() if not n.endswith('/')}
            entries={name.removeprefix('./'):digest for digest,name in (line.split(None,1) for line in z.read('SHA256SUMS').decode().splitlines())}
            assert files-{'SHA256SUMS'}==set(entries), artifact['name']
            for name,digest in entries.items():
                assert hashlib.sha256(z.read(name)).hexdigest()==digest,(artifact['name'],name)
            if artifact.get('source'):assert z.read('SOURCE').decode().strip()==artifact['source']
            print(artifact['name'], artifact['id'], len(entries),'manifest members verified')
print('FINALITY E inventory integrity passed; no install, no hosted connection, no release authorization')
