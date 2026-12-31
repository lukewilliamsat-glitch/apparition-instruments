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
  require(len(files)==PINS[origin]['files'],'source count')
  source=origin
  if int(origin)>int(release):
   previous={'245':'240','240':'235','235':'214','214':'213','213':'212','212':'211'}
   while origin!=release:
    older=previous.get(origin)
    require(older,'no rollback available for '+origin)
    prefix='' if origin==source else 'engineering/r'+origin+'/'
    require(prefix+'delta.json' in names,'use an archive that contains this rollback step')
    d=json.loads(z.read(prefix+'delta.json'));before=data(z,prefix+'previous/')
    require(d['candidate']==fingerprint(files) and d['base']==PINS[older]['sha256'],'archive metadata')
    for name,item in d['files'].items():
     require(item['after']==sha(files[name]),'current '+name)
     if item['operation']=='add':files.pop(name)
     else:
      require(item['before']==sha(before[name]),'previous '+name)
      files[name]=before[name]
    require(fingerprint(files)==d['base'],'reconstructed tree')
    origin=older
  else:
   for parent,child,overlay in [('235','240','changes'),('240','245','changes245')]:
    if origin!=parent or origin==release:continue
    files.update(get(HOME/overlay))
    require(fingerprint(files)==PINS[child]['sha256'] and len(files)==PINS[child]['files'],'overlay '+child)
    origin=child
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
