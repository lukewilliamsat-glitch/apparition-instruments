"""Layer a strictly bounded, versioned set of UI changes over the verified release 65 package."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipInfo, ZipFile, ZIP_DEFLATED
import os, re, shutil, sys

root = Path('static')
here = Path(__file__).resolve().parent
overlay = here / 'site'
baseline = 'd5b35d0593923bfb5e7e020d9efb2ca1a38690d7e0922f982912579449511aee'
allowed = set(["admin/application.mjs","admin/newsletters/app.mjs","admin/newsletters/index.html","index.html","news/index.html","newsletter/app.mjs","newsletter/index.html","newsletter/style.css","privacy/index.html","site.mjs"])
pinned = here/'expected.sha256'

def check(ok, why):
    if not ok:
        raise SystemExit(why)

def digest(p):
    return sha256(p.read_bytes()).hexdigest()

def files(folder):
    check(folder.is_dir() and not folder.is_symlink(), 'Invalid site')
    result = {}
    for p in folder.rglob('*'):
        check(not p.is_symlink(), 'Unexpected symlink')
        if p.is_dir():
            continue
        name = p.relative_to(folder).as_posix()
        check(p.is_file() and not set('\n\r\\').intersection(name) and p.stat().st_size <= 25*1024**2, 'Invalid asset '+name)
        result[name] = digest(p)
    return result

def manifest(entries):
    return ''.join(f'{entries[n]}  {n}\n' for n in sorted(entries,key=os.fsencode)).encode()

def source():
    p=Path('parent/FILES.sha256')
    check(digest(p)==baseline and Path('parent/SOURCE').read_text().strip()=='6929702e529eb7df30737213c200635ebd217740','Wrong parent')
    return {k:v for v,k in (line.split('  ',1) for line in p.read_text().splitlines())}

def verify():
    before, after, changed=source(),files(root),files(overlay)
    check(set(changed)==allowed,'Unexpected change list '+str(set(changed)^allowed))
    check(after=={**before,**changed} and all(before.get(n)!=v for n,v in changed.items()), 'Candidate drift or redundant files')
    # Guard storefront and existing admin entry points against unrelated edits.
    check(all(after[k]==before[k] for k in before if k.startswith(('monolith/','backend/','checkout/','basket/','account/','commercial/','electronics/'))),'Unexpected scope')
    data=manifest(after)
    identity=sha256(data).hexdigest()
    print(f'{identity}  FILES.sha256 | {len(after)} assets, {len(changed)} changes')
    check(pinned.read_text().strip()==identity, 'Build is different from the pinned candidate')
    return data,after,changed

def extend():
    def amend(name,old,new):
        data=(root/name).read_text()
        check(old in data,'Missing insertion point '+name)
        (overlay/name).parent.mkdir(parents=True,exist_ok=True)
        (overlay/name).write_text(data.replace(old,new,1))
    amend('admin/application.mjs'," ['templates','Communications'", " ['newsletters','Newsletters','/admin/newsletters/','Communications'], ['templates','Communications'")
    amend('site.mjs','bootOperations(document);',"""if(footer&&!footer.querySelector('a[href="/newsletter/"]')){const link=document.createElement('a');link.href=deploymentPath('/newsletter/');link.textContent='Newsletter';footer.append(link);}bootOperations(document);""")
    amend('privacy/index.html','</main>','''<section><h2>Workshop newsletter</h2><p>With your consent we email workshop news, product releases and offers. We record your address, requests, confirmations and sending activity using Supabase and our email provider. Confirmation links expire after 24 hours. Unconfirmed requests older than seven days are cleared on new sign-ups. Unsubscribe through any issue or email luke@apparitioninstruments.co.uk. We keep a suppression record to respect that choice. Orders and accounts are separate.</p></section></main>''')
    for name,tag in [('index.html','<footer>'),('news/index.html','</h1>')]:
        call='<aside class="bench-news"><div><small>APPARITION NEWSLETTER</small><h2>From the bench.</h2><p>Workshop notes, new components and subscriber offers.</p></div><a href="/newsletter/">Join the newsletter ↗</a></aside>'
        amend(name,tag,call+tag if tag=='<footer>' else tag+call)
        p=overlay/name
        p.write_text(p.read_text().replace('</head>','<link rel="stylesheet" href="/newsletter/style.css"></head>'))
    s=(root/'news/index.html').read_text()
    s=re.sub('<script type="application/ld[+]json">.*?</script>','',s,flags=re.S)
    s=s.replace('News | Apparition','Newsletter | Apparition').replace('https://apparitioninstruments.co.uk/news/','https://apparitioninstruments.co.uk/newsletter/').replace('</head>','<link rel="stylesheet" href="/newsletter/style.css"><script type="module" src="/newsletter/app.mjs"></script></head>')
    (overlay/'newsletter/index.html').write_text(s[:s.index('<main')]+(here/'form.html').read_text()+s[s.index('<footer>'):])

def build():
    before=source()
    check(before==files(root),'Unverified parent')
    extend()
    changes=files(overlay)
    check(set(changes)==allowed,'Unreviewed file in overlay')
    for n in changes:
        (root/n).parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(overlay/n,root/n)
    verify()

def seal():
    manifest_bytes,after,changed=verify()
    commit=os.environ['GITHUB_SHA']
    check(re.fullmatch('[a-f0-9]{40}',commit),'Invalid source')
    target=Path('seal')
    target.mkdir()
    (target/'FILES.sha256').write_bytes(manifest_bytes)
    (target/'CHANGED').write_text(''.join(n+'\n' for n in sorted(changed)))
    (target/'SOURCE').write_text(commit+'\n')
    with ZipFile(target/'static.zip','w') as out:
        for n in sorted(after):
            data=(root/n).read_bytes()
            check(sha256(data).hexdigest()==after[n],'Unexpected file change')
            z=ZipInfo(n)
            z.create_system=3
            z.external_attr=0o100644<<16
            out.writestr(z,data,compress_type=ZIP_DEFLATED,compresslevel=6)
    (target/'SHA256SUMS').write_text(''.join(f'{digest(target/n)}  {n}\n' for n in ['static.zip','SOURCE','CHANGED','FILES.sha256']))

if __name__=='__main__':
    {'build':build,'seal':seal,'verify':verify}[sys.argv[1]]()
