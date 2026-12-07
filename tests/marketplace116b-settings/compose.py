import hashlib,json,pathlib,sys,zipfile

source=pathlib.Path(__file__).resolve().parent
before,out=map(pathlib.Path,sys.argv[1:])
assert hashlib.sha256(before.read_bytes()).hexdigest()=='deda4ebda80794684d983e8efe3c5e5ab9cd3b538e3ea15b74a2a54469d10f74'
with zipfile.ZipFile(before) as file:
    rows={name:file.read(name) for name in file.namelist()}
old=rows.copy()
ws,page='admin/marketplace/workspace.mjs','admin/marketplace/index.html'
assert b"Confirm the signed eBay test under Privacy before connecting." in rows[ws]
assert rows[page].count(b'workspace.mjs?build=marketplace116b')==1
rows[ws]=(source/'workspace.mjs').read_bytes()
rows[page]=rows[page].replace(b'workspace.mjs?build=marketplace116b',b'workspace.mjs?build=marketplace116b-settings')
changed=sorted(k for k in rows if rows[k]!=old[k])
assert changed==[page,ws]
out.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(out/'settings116b-static.zip','w') as package:
    for name,body in sorted(rows.items()):
        info=zipfile.ZipInfo(name)
        info.external_attr=0o644<<16
        package.writestr(info,body,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
(out/'settings116b-inventory.json').write_text(json.dumps({'changed':changed,'fileCount':len(rows),'files':{name:hashlib.sha256(body).hexdigest() for name,body in sorted(rows.items())}},separators=(',',':'))+'\n')
