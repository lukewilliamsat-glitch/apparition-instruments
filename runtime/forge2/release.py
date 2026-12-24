"""Layer a strictly bounded, versioned set of UI changes over the verified release 50 package."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipInfo, ZipFile, ZIP_DEFLATED
import os, re, shutil, sys

root = Path('static')
here = Path(__file__).resolve().parent
overlay = here / 'site'
baseline = 'ccdc54fc493dbff06d331c2a03ac932f3df65d9aa74db4aa7038fc9db5d95b87'
allowed = {
    'assets/evolution115c/sv-001.png',
    'assets/evolution115c/sv-007.png',
    'assets/evolution115c/sv-009.png',
    'circuit-forge/app.mjs',
    'circuit-forge/application-shell.mjs',
    'circuit-forge/ii/instrument.mjs',
    'circuit-forge/ii/response.mjs',
    'circuit-forge/ii/stage.css',
    'circuit-forge/ii/stage.mjs',
    'circuit-forge/index.html',
    'collection/design.mjs',
    'components/capacitors/index.html',
    'components/index.html',
    'components/potentiometers/index.html',
    'components/treble-bleeds/index.html',
    'components/value-guide.css',
    'components/value-guide.mjs',
    'interactive-tools/index.html',
    'les-paul-kits/assembly-art.mjs',
    'les-paul-kits/assembly.css',
    'les-paul-kits/assembly.mjs',
    'les-paul-kits/diagram.mjs',
    'les-paul-kits/index.html',
    'les-paul-kits/kits.mjs',
    'luthier-hub/022-vs-047-tone-capacitors/index.html',
    'luthier-hub/250k-vs-500k-pots/index.html',
    'luthier-hub/bench.css',
    'luthier-hub/bench.mjs',
    'luthier-hub/guitar-pot-lug-numbering-wiring/index.html',
    'luthier-hub/how-a-guitar-tone-control-works/index.html',
    'luthier-hub/how-les-paul-controls-work/index.html',
    'luthier-hub/hub.mjs',
    'luthier-hub/index.html',
    'luthier-hub/modern-vs-50s-les-paul-wiring/index.html',
    'luthier-hub/treble-bleeds/index.html',
    'wiring-kits/builder-entry.mjs',
    'wiring-kits/family-repository.mjs',
}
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
    check(digest(p)==baseline and Path('parent/SOURCE').read_text().strip()=='a4c317190d4f373735c69ffea4ce882abc0f159e','Wrong parent')
    return {k:v for v,k in (line.split('  ',1) for line in p.read_text().splitlines())}

def verify():
    before, after, changed=source(),files(root),files(overlay)
    check(set(changed)==allowed,'Unexpected change list '+str(set(changed)^allowed))
    check(after=={**before,**changed} and all(before.get(n)!=v for n,v in changed.items()), 'Candidate drift or redundant files')
    # Guard storefront and existing admin entry points against unrelated edits.
    check(all(after[k]==before[k] for k in before if k.startswith(('monolith/','admin/','backend/','checkout/','basket/','account/','commercial/','electronics/','index.html'))),'Unexpected scope')
    data=manifest(after)
    identity=sha256(data).hexdigest()
    print(f'{identity}  FILES.sha256 | {len(after)} assets, {len(changed)} changes')
    check(pinned.read_text().strip()==identity, 'Build is different from the pinned candidate')
    return data,after,changed

def build():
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
