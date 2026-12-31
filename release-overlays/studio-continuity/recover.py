"""Materialise a pinned deployment from the operator's release file. Only writes a new local folder."""
import argparse,hashlib,json,zipfile
from pathlib import Path,PurePosixPath
HOME=Path(__file__).resolve().parent
PINS=json.loads((HOME/'releases.json').read_text())
def require(ok,where):
 if not ok: raise ValueError('Release validation failed at '+str(where))
def sha(data):return hashlib.sha256(data).hexdigest()
def fingerprint(tree):
 return sha(''.join(sha(tree[k])+'  '+k+'\n' for k in sorted(tree)).encode())
def safe(path):
 p=PurePosixPath(path)
 return bool(path) and not p.is_absolute() and not any(x in ('..','.git','.') or ':' in x for x in p.parts) and p.as_posix()==path and '\\' not in path and path!='.'
def data(z,prefix):
 return {k[len(prefix):]:z.read(k) for k in z.namelist() if k.startswith(prefix) and not k.endswith('/')}
def tree(path,release):
 with zipfile.ZipFile(path) as z:
  names=z.namelist()
  require(len(names)==len(set(names)),'ambiguous archive')
  files=data(z,'site/')
  tag=fingerprint(files)
  origin=next((k for k,v in PINS.items() if v['sha256']==tag),None)
  require(origin,'unrecognised site')
  if origin!=release:
   d=json.loads(z.read('delta.json'));before=data(z,'previous/')
   require(d['candidate']==tag,'archive metadata')
   def reverse():
    out=files.copy()
    for name,item in d['files'].items():
     if item['operation']=='add':out.pop(name)
     else:out[name]=before[name]
    require(fingerprint(out)==d['base'],'reconstructed tree')
    return out
   if d['base']==PINS[release]['sha256']:files=reverse()
   elif origin=='235' and release=='240':
    files.update({p.relative_to(HOME/'changes').as_posix():p.read_bytes() for p in (HOME/'changes').rglob('*') if p.is_file()})
   else:raise ValueError('Choose the deployment archive or the immediately following release')
  require(all(safe(p) for p in files),'paths')
  require(len(files)==PINS[release]['files'] and fingerprint(files)==PINS[release]['sha256'],'requested deployment')
  return files
def get(folder):
 return {p.relative_to(folder).as_posix():p.read_bytes() for p in folder.rglob('*') if p.is_file()}
if __name__=='__main__':
 a=argparse.ArgumentParser(description=__doc__)
 a.add_argument('release',choices=sorted(PINS))
 a.add_argument('archive',type=Path)
 a.add_argument('destination',type=Path)
 opts=a.parse_args()
 files=tree(opts.archive,opts.release)
 opts.destination.mkdir(exist_ok=False)
 for k,v in files.items():
  dst=opts.destination/k
  dst.parent.mkdir(exist_ok=True,parents=True);dst.write_bytes(v)
 require(get(opts.destination)==files,'written bytes')
 print('Verified',opts.release,len(files),fingerprint(files))
