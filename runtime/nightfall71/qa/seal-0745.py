"""Offline review gate. Use Python 3, reconstructed WORK, optional final checkpoint ZIP.
Independently check hashes, eligible paths, import tags and sensitive call sites.
No repository or network access. Nothing is written.
"""
from collections import Counter
from pathlib import Path
import difflib, hashlib, json, re, sys, zipfile
if not __debug__:raise RuntimeError('Run without Python optimisation')
work=Path(sys.argv[1])
def sha(data):return hashlib.sha256(data).hexdigest()
def snapshot(path):
    assert path.is_dir() and not path.is_symlink()
    files={}
    for item in path.rglob('*'):
        assert not item.is_symlink()
        if not item.is_dir():
            assert item.is_file()
            files[item.relative_to(path).as_posix()]=item.read_bytes()
    return files
def manifest(files):
    return sha(''.join(sha(files[k])+'  '+k+'\n' for k in sorted(files,key=str.encode)).encode())
index=(work/'qa/release-0745.json').read_bytes()
assert sha(index)=='44572ed38b3f8a7d2a170557e3e677b8edc534a7a0111844e153e840dc05d946'
meta=json.loads(index)
eligible=meta['files']
def check(base,site):
    assert len(base)==879 and site.keys()==base.keys()
    assert manifest(base)==meta['base']
    assert {k for k in base if base[k]!=site[k]}==set(eligible)
    assert Counter(Path(k).suffix for k in eligible)=={'.html':27,'.mjs':26,'.css':2}
    for k,row in eligible.items():
        assert not k.startswith(('visual/ascension/','.','/'))
        assert sha(site[k])==row['candidate'] and sha(base[k])==row['base'],k
    assert manifest(site)==meta['candidate']
def normal(k,text):
    # The only HTML differences allowed beyond asset hints and logo fallback
    # wrappers are the explicit Hub and Forge scripts and inline desk styles.
    text=re.sub(r'<link rel="modulepreload" href="[^"]+">','',text)
    text=re.sub(r'<picture><source type="image/webp" srcset="/visual/ascension/fb60bdcd5d1d0c5b/apparition-logo.webp">(<img src="/assets/apparition-logo.png"[^>]*>)</picture>',r'\1',text)
    if k=='circuit-forge/index.html':
        text=text.replace('circuit-forge/app.mjs?v=nightfall-0245','circuit-forge/app.mjs')
    if k=='luthier-hub/index.html':
        text=text.replace('<script type="module" src="./bench.mjs?v=forge2-bench1"></script>','')
        text=text.replace('hub.mjs?v=nightfall-0545','hub.mjs?v=ascend1').replace('library.mjs?v=nightfall-0245','library.mjs?v=ascend1').replace('edition.mjs?v=nightfall-0545','edition.mjs?v=1')
    if k=='admin/newsletters/index.html':
        text=re.sub(r'<style>.*?</style>','',text,flags=re.S)
    return text
def sensitive(base,site):
    for k in eligible:
        a,b=base[k].decode(),site[k].decode()
        if k.endswith('.html'):assert normal(k,a)==normal(k,b),k
        for pat in (r'https?://[^/:\s"\x27<>\\]+',r'\b(?:auth|customerAuth|repository)\.\w+\(',
                    r'\bfetch\(|\bAPPARITION10\b|\.setItem\(|\.removeItem\(|\.innerHTML\s*=',
                    r'/functions/v1/[\w-]+|/rest/v1/[\w/-]+'):
            assert Counter(re.findall(pat,a))==Counter(re.findall(pat,b)),(k,pat)
    for k,pattern,n in [
        ('admin/newsletters/app.mjs',r"await api\('(?!desk)[^\n]+?\}\)",6),
        ('checkout/checkout.mjs',r'repository\.create\(.*?\);confirmed=true;',1),
        ('admin/ironclad/app.mjs',r'repository\.write\([^\n]+',1),
        ('backend/site-operations.mjs',r'// Fresh,.*',1),
        ('commercial/checkout-quote.mjs',r'export function checkoutItems.*',1)
    ]:
        left,right=[re.findall(pattern,t[k].decode(),re.S) for t in (base,site)]
        assert len(left)==n and left==right,k
    assert b'app.mjs?build=nightfall-0745' in site['account/bootstrap.mjs']
    assert b'./bench.mjs?' in site['luthier-hub/edition.mjs']
    assert {k for k,v in eligible.items() if '0745' in v['phases']}=={'account/app.mjs','account/bootstrap.mjs'}
def review(base,site):
    out=[]
    for k in sorted(eligible):
        a,b=[d[k].decode().splitlines(keepends=True) for d in (base,site)]
        for line in difflib.unified_diff(a,b,'a/'+k,'b/'+k):
            out.append(line if line.endswith('\n') else line+'\n\\ No newline at end of file\n')
    return ''.join(out).encode()
def privacy(parts):
    # Indicators only. Inspect matched categories without printing their contents.
    patterns=[
        r'[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}',r'\b[A-Z]{1,2}\d[A-Z0-9]?\s?\d[A-Z]{2}\b',
        r'(?<!\w)(?:\+44|07\d{3})[ -]?\d{6,10}\b', r'\beyJ[\w-]{15,}\.[\w-]{8,}\.',
        r'gh[pousr]_\w{15,}|github_pat_\w{15,}|sk_(?:live|test)_\w+|sb_(?:secret|publishable)_\w{10,}',
        r'-----BEGIN [A-Z ]+PRIVATE KEY|Bearer [\w.-]{14,}',
        r'https?://[^/\s"\x27<>\\]+:[^/\s"\x27<>\\]+@',
        r'(?i)(?:x-amz-signature[=]|sig=[A-Za-z0-9%]{25,}|registered\s+office|company\s+number)']
    for k,data in parts.items():
        s=data.decode()
        for i,p in enumerate(patterns):
            assert not re.search(p,s),(k,'review indicator',i)
def checkpoint(path,base,site):
    with zipfile.ZipFile(path) as z:
        assert len(z.namelist())==len(set(z.namelist())) and z.testzip() is None
        assert all((i.external_attr>>28) in (0,8) for i in z.infolist())
        parts={name:z.read(name) for name in z.namelist()}
    info=json.loads(parts.pop('checkpoint.json'))
    assert info['phase'] in ('0745','0845')
    assert all(info[k]==meta[k] for k in ('source','candidate','base'))
    assert info['changed']==sorted(eligible)
    assert info['files']=={k:sha(v) for k,v in parts.items()}
    expected={k+'/'+f:v for k in ['qa','notes'] for f,v in snapshot(work/k).items()}
    assert all(re.fullmatch(r'(?:notes/0[0-8]45\.md|qa/[a-z0-9-]+\.(?:py|mjs|sh|json))',k) for k in expected)
    assert parts.keys()==expected.keys()|{'review.diff','delta.json'}
    assert all(parts[k]==v for k,v in expected.items())
    assert parts['review.diff']==review(base,site)
    delta=json.loads(parts['delta.json'])
    assert delta.keys()==eligible.keys()
    for k,ops in delta.items():
        old=base[k].decode().splitlines(keepends=True)
        pos=0;result=[]
        for a,b,add in ops:
            assert pos<=a<=b<=len(old) and isinstance(add,list)
            result.extend(old[pos:a]);result.extend(add);pos=b
        assert ''.join(result+old[pos:]).encode()==site[k],k
    privacy(parts)
    print('ZIP member checks, forward replay, canonical patch and privacy indicators passed',len(parts)+1)
def reject(fn):
    try:fn()
    except AssertionError:return
    raise AssertionError('Negative control unexpectedly passed')
base,site=map(snapshot,(work/'base',work/'site'))
check(base,site);sensitive(base,site)
print('Sealed base and candidate verified. Eligible existing HTML, MJS and CSS paths',len(eligible))
print('HTML scope, call counts and selected service payloads matched.')
for tree in [site|{'extra.html':b''},site|{'_headers':b''},site|{'account/app.mjs':base['account/app.mjs']},
             site|{'checkout/checkout.mjs':site['checkout/checkout.mjs']+b' '},
             {k:v for k,v in site.items() if k!='site.mjs'}]:
    reject(lambda:check(base,tree))
reject(lambda:check(base|{'site.mjs':b''},site))
reject(lambda:privacy({'fixture':b'sample'+b'@'+b'fixture.invalid'}))
reject(lambda:privacy({'fixture':b'Bearer '+b'x'*24}))
print('Eight negative controls rejected as expected')
if len(sys.argv)>2:checkpoint(Path(sys.argv[2]),base,site)
