import hashlib
import json
import pathlib
import sys
import zipfile

source = pathlib.Path(__file__).resolve().parent
base, destination = (pathlib.Path(p) for p in sys.argv[1:3])
def sha(b):
    return hashlib.sha256(b).hexdigest()

base_digest = '4de0da33b324a49af94ae84e1350b3f6f4ad60ec226a58fdca7afb4cf84620f8'
assert sha(base.read_bytes()) == base_digest
with zipfile.ZipFile(base) as archive:
    files = {p: archive.read(p) for p in archive.namelist()}
previous = files.copy()
workspace = 'admin/marketplace/workspace.mjs'
page = 'admin/marketplace/index.html'
s = files[workspace].decode()
def replace(s, old, new):
    assert s.count(old) == 1, old[:120]
    return s.replace(old, new)
s = replace(s, "'Activity','Settings'];", "'Activity','Privacy','Settings'];")
s = replace(s, ' const selected=new Set()', ' let privacyRows=null;\n const selected=new Set()')
s = replace(s, "   case 'Settings':settings();break;", "   case 'Privacy':privacyCases();break;\n   case 'Settings':settings();break;")
s = replace(s, " function settings(){", " "+(source/'privacy-ui.txt').read_text()+"function settings(){")
s = replace(s, "env=v;window.sessionStorage.setItem('marketplace116-env',v);overview=null;", "env=v;window.sessionStorage.setItem('marketplace116-env',v);overview=null;privacyRows=null;")
s = replace(s, "'Developer keyset and redirect credentials are pending.'));", """(env==='production'&&!overview?.privacyTestVerified?'Confirm the signed eBay test under Privacy before connecting.':'Production seller and RuName configuration are pending.')));
  if(env==='production'){
   content.append(group(button('Review privacy cases',()=>go('Privacy')),
    button('Verify UK seller connection',()=>work(async()=>{
     const r=await call('verifyConnection');
     return 'Verified UK seller '+r.seller+'.';
    }),busy||!overview?.connected)));
  }""")
s = replace(s, "busy||!chosen.length||chosen.length>10)));","busy||!overview?.commercialWriteApproved||!chosen.length||chosen.length>10)));")
s = replace(s, "   dialog('Apply financial evidence',[", """   if(!overview?.commercialWriteApproved){status.textContent='Financial writes require a separate approval.';return;}
   dialog('Apply financial evidence',[""")
files[workspace] = s.encode()
files[page] = replace(files[page].decode(),'workspace.mjs?build=marketplace116a','workspace.mjs?build=marketplace116b').encode()
changed = sorted(p for p in files if previous.get(p) != files[p])
assert changed == [page,workspace]
destination.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(destination/'marketplace116b-static.zip','w') as archive:
    for path, body in sorted(files.items()):
        info=zipfile.ZipInfo(path)
        info.external_attr=0o644<<16
        archive.writestr(info,body,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
(destination/'marketplace116b-inventory.json').write_text(json.dumps({'baseSha256':base_digest,'fileCount':len(files),'changed':changed,
    'files':{path:sha(body) for path,body in sorted(files.items())}},separators=(',',':'))+'\n')
for path in (workspace,page):
    (destination/pathlib.Path(path).name).write_bytes(files[path])
