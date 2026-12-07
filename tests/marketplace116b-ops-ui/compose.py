import hashlib,json,pathlib,sys,zipfile
root,source,out=map(pathlib.Path,sys.argv[1:])
assert hashlib.sha256(root.read_bytes()).hexdigest()=='2bc30c872d9b20b2097e686e1d26e6c3296280bc7ebbd493aa4dfb85a3204a51'
with zipfile.ZipFile(root) as old:
 rows={name:old.read(name) for name in old.namelist()}
before=rows.copy()
ws='admin/marketplace/workspace.mjs'
page='admin/marketplace/index.html'
assert rows[page].count(b'workspace.mjs?build=marketplace116b-settings')==1
rows[page]=rows[page].replace(b'workspace.mjs?build=marketplace116b-settings',b'workspace.mjs?build=marketplace116b-operational')
rows[ws]=source.read_bytes()
assert b'entry.unlinkedCoverageIncomplete' in rows[ws] and b'privacyRows=result.rows;privacyTriage=result.triage' in rows[ws]
changed=sorted(name for name in rows if rows[name]!=before[name])
assert changed==[page,ws]
out.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(out/'ops116b-static.zip','w') as archive:
 for name,data in sorted(rows.items()):
  info=zipfile.ZipInfo(name)
  info.external_attr=0o644<<16
  archive.writestr(info,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
(out/'ops116b-inventory.json').write_text(json.dumps({'changed':changed,'files':{name:hashlib.sha256(data).hexdigest() for name,data in sorted(rows.items())}},separators=(',',':'))+'\n')
