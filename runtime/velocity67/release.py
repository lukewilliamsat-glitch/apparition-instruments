"""Layer a strictly bounded, versioned set of UI changes over the verified release 66 package."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipInfo, ZipFile, ZIP_DEFLATED
import os, re, shutil, sys

root = Path('static')
here = Path(__file__).resolve().parent
overlay = here / 'site'
baseline = '2fdfb1fbaef245ab7da28b43b08071cff2e6e00a4a16294687938affffe8804f'
allowed = set((here/'paths.txt').read_text().splitlines())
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
    check(digest(p)==baseline and Path('parent/SOURCE').read_text().strip()=='c0bbf11db2f8be9c41f37cb3517a7da860474d62','Wrong parent')
    return {k:v for v,k in (line.split('  ',1) for line in p.read_text().splitlines())}

def verify():
    before, after, changed=source(),files(root),files(overlay)
    check(set(changed)==allowed,'Unexpected change list '+str(set(changed)^allowed))
    check(after=={**before,**changed} and all(before.get(n)!=v for n,v in changed.items()), 'Candidate drift or redundant files')
    # Guard storefront and existing admin entry points against unrelated edits.
    check(all(after[k]==before[k] for k in before if k.startswith(('monolith/','admin/','backend/','commercial/','electronics/','index.html','storefront/entry.mjs','site.mjs')) or (k.startswith(('checkout/','basket/','account/')) and not k.endswith('index.html'))),'Unexpected scope')
    data=manifest(after)
    identity=sha256(data).hexdigest()
    print(f'{identity}  FILES.sha256 | {len(after)} assets, {len(changed)} changes')
    check(pinned.read_text().strip()==identity, 'Build is different from the pinned candidate')
    return data,after,changed

def prepare():
    check(source()==files(root),'Unverified parent')
    def get(name):return (root/name).read_text()
    def put(name,data):
        p=overlay/name
        p.parent.mkdir(parents=True,exist_ok=True)
        p.write_text(data)
    # Inline these small rules once at their original cascade position. The
    # source has no relative resources and remains usable on subpath deployments.
    brand=get('brand.css')
    notice=get('operations/operations.css')
    check('url(' not in notice and brand.startswith('@import url(\'./operations/operations.css?rev=operations-v1\');'),'Unexpected notice styles')
    put('brand.css',notice+'\n'+brand.split('\n',1)[1])
    app=get('wiring-generator/app.mjs')
    check(app.count("querySelectorAll('[data-mode]')")==2,'Changed mode controls')
    put('wiring-generator/app.mjs',app.replace("querySelectorAll('[data-mode]')","querySelectorAll('button[data-mode]')"))
    put('wiring-generator/index.html',get('wiring-generator/index.html').replace('generator/app.mjs?build=ascension3','generator/app.mjs?build=velocity67'))
    put('wiring-kits/index.html',get('wiring-kits/index.html').replace('/collection.mjs"','/collection-67.mjs"'))
    logo='visual/ascension/fb60bdcd5d1d0c5b/apparition-logo.webp'
    check((root/logo).stat().st_size==24078,'Missing web logo')
    for p in sorted(root.rglob('index.html')):
        name=p.relative_to(root).as_posix()
        if name.startswith('admin/'):continue
        old=p.read_text()
        html=old.replace('<img src="/assets/apparition-logo.png"','<img srcset="/'+logo+' 1x" src="/assets/apparition-logo.png"')
        if name.startswith(('components/','products/')):
            html=re.sub(r'storefront/entry\.mjs\?build=[^"]+','storefront/collection-67.mjs',html)
        if name.startswith(('products/','news/','newsletter/')) and 'property="og:image"' not in html and 'property="og:title"' in html:
            html=html.replace('</head>','<meta property="og:image" content="https://apparitioninstruments.co.uk/assets/apparition-logo-email.png"><meta property="og:image:alt" content="Apparition Instruments"></head>',1)
        if html!=old:
            check(not (overlay/name).exists(),'Overlapping changes '+name)
            put(name,html)
    import subprocess
    for script in ('forge.cjs','shop.cjs'):
        subprocess.run(['node',str(here/script)],check=True)

def build():
    prepare()
    before=source()
    check(before==files(root),'Unverified parent')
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
