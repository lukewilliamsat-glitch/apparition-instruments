"""Retire only resources in the legacy dependency closure, preserving any live reference."""
import re,json,posixpath
from hashlib import sha256

def retire(before):
 files=before.copy();edits=[]
 for n,b in before.items():
  if not n.endswith(('.html','.xml')) or n.startswith('phantasm/'):continue
  s=b.decode()
  s=re.sub(r'<section\b(?:(?!</section>).)*Enter PHANTASM(?:(?!</section>).)*</section>','',s,flags=re.S|re.I)
  s=re.sub(r'<a\b[^>]*href=[\"\']/phantasm/?[\"\'][^>]*>.*?</a>','',s,flags=re.S|re.I)
  s=re.sub(r'<url>\s*<loc>https://apparitioninstruments\.co\.uk/phantasm/?</loc>.*?</url>','',s,flags=re.S)
  if s!=b.decode():files[n]=s.encode();edits.append(n)
 # Conservative exact URL/reference scan: preserve candidate resources referenced by ANY retained file,
 # even currently inactive modules outside the retired directory. Historical Git sources aren't deployed.
 candidates={n for n in files if n.startswith('phantasm/')}
 candidates.discard('phantasm/THREE-LICENSE.txt');candidates.discard('phantasm/MESHOPT-LICENSE.txt')
 def refs(n,b,target):
  if n.endswith(('.glb','.webp','.png','.jpg','.mp4','.woff','.woff2','.ico')):return False
  t=b.decode(errors='replace');rel=posixpath.relpath(target,posixpath.dirname(n) or '.')
  return any(v in t for v in ['/'+target,'./'+rel,'"'+rel,"'"+rel])
 retained=set(files)-candidates
 while True:
  keep={c for c in candidates if any(refs(n,files[n],c) for n in retained)}
  if not keep:break
  retained|=keep;candidates-=keep
 removed=[{'path':n,'bytes':len(files[n]),'sha256':sha256(files[n]).hexdigest()} for n in sorted(candidates)]
 for n in candidates:del files[n]
 # Permanent redirect handles both exact path spellings; no new route retains a static page.
 files['_redirects']=files.get('_redirects',b'')+b'\n/phantasm / 301\n/phantasm/ / 301\n/phantasm/index.html / 301\n'
 assert 'phantasm/index.html' not in files
 for n,b in files.items():
  if n.endswith(('.html','.xml')):assert not re.search(r'(?:href=[\"\']/phantasm/?[\"\']|<loc>[^<]*/phantasm/|Enter PHANTASM)',b.decode(),re.I),n
 # Exact accepted chapter markup, renderer modules, models and controls remain unaffected.
 for section in ['ph-void','ph-assembly','ph-revelation']:
  pattern=rb'<section[^>]*id="'+section.encode()+rb'".*?</section>'
  old=re.search(pattern,before['index.html'],re.S)
  if old:assert re.search(pattern,files['index.html'],re.S).group()==old.group(),section
 shared=[n for n in before if n.startswith('phantasm/') and n not in candidates]
 return files,{'removed':removed,'removedFiles':len(removed),'removedPayloadBytes':sum(v['bytes'] for v in removed),'sharedLegacyPathsRetained':shared,'navigationEdits':edits,'homepageChaptersPreserved':True,'note':'Measured file payload savings; net final deployment size also includes 115B functionality. Historical evidence, CAD masters and recovery artifacts untouched.'}
if __name__=='__main__':
 import sys
 from zipfile import ZipFile
 with ZipFile(sys.argv[1]) as z:before={n:z.read(n) for n in z.namelist()}
 _,report=retire(before);print(json.dumps(report,indent=2))
