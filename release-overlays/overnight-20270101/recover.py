"""Restore the verified public files only. Needs Python 3.10+ and the private R245 ZIP."""
import argparse,hashlib,json,zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parent
BASE='0220ca2356d5c6bfed08e17036664d7733d2471d487d813502cfa30de8ddcaaf'
def require(ok,reason):
 if not ok:raise ValueError(reason)
def sha(b):return hashlib.sha256(b).hexdigest()
def digest(d):return sha(''.join(sha(d[k])+'  '+k+'\n' for k in sorted(d)).encode())
def safe(name):
 return bool(name) and not any(p.startswith('.') or not p for p in name.split('/')) and not any(c in name for c in ['\\',':','\n','\r','\0'])
def restore(source,destination):
 meta=json.loads((ROOT/'release.json').read_bytes())
 require(meta['base']==BASE,'Expected R245 as the baseline')
 require(not destination.exists(),'Choose a fresh output directory')
 with zipfile.ZipFile(source) as z:
  entries=[f for f in z.infolist() if f.filename.startswith('site/') and not f.is_dir()]
  require(len(entries)==1294 and sum(f.file_size for f in entries)<100000000,'Expected the R245 site')
  data={f.filename[5:]:z.read(f) for f in entries}
 require(len(data)==len(entries) and digest(data)==BASE,'Baseline mismatch')
 require(all(safe(k) for k in data),'Invalid baseline path')
 for k,d in meta['files'].items():
  require(safe(k),'Invalid update path')
  require((sha(data[k]) if k in data else None)==d['before'],k)
  update=ROOT/'changes'/k
  require(update.is_file() and not update.is_symlink() and update.resolve().is_relative_to(ROOT/'changes'),k)
  data[k]=update.read_bytes()
  require(sha(data[k])==d['after'],k)
 require(digest(data)==meta['candidate'],'Candidate mismatch')
 destination.mkdir(parents=True)
 for k,v in data.items():
  p=destination/k
  p.parent.mkdir(exist_ok=True,parents=True)
  with p.open('xb') as f:f.write(v)
 again={p.relative_to(destination).as_posix():p.read_bytes() for p in destination.rglob('*') if p.is_file()}
 require(again==data,'File contents changed')
 print('PASS',meta['tag'],len(again),digest(again))
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('release245',type=Path);p.add_argument('destination',type=Path)
 a=p.parse_args();restore(a.release245,a.destination)
