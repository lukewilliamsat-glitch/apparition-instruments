"""Layer a strictly bounded, versioned set of UI changes over the verified release 59 package."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipInfo, ZipFile, ZIP_DEFLATED
import os, re, shutil, sys

root = Path('static')
here = Path(__file__).resolve().parent
overlay = here / 'site'
baseline = '97d285a74b8a1b1ca2c4f965928a64a4c54fc2f9c62f5efd77b171350f3863e4'
allowed = {
    'assets/bleed115d/scene.bundle.mjs',
    'monolith/home.mjs',
    'account/app.mjs',
    'account/bootstrap.mjs',
    'account/collection.mjs',
    'account/index.html',
    'account/workshop.css',
    'admin/application.mjs',
    'circuit-forge/app.mjs',
    'circuit-forge/application-shell.mjs',
    'circuit-forge/architect-830ca0e6a1bc7aa7/parts.mjs',
    'circuit-forge/architect-830ca0e6a1bc7aa7/studio.mjs',
    'circuit-forge/ii/channels.mjs',
    'circuit-forge/ii/response.mjs',
    'circuit-forge/ii/stage.css',
    'circuit-forge/ii/stage.mjs',
    'circuit-forge/index.html',
    'circuit-forge/instrument-panel.mjs',
    'circuit-forge/model.mjs',
    'circuit-forge/workbench.mjs',
    'electronics/instrument/circuit.mjs',
    'electronics/instrument/configuration.mjs',
    'electronics/response/assumptions.mjs',
    'electronics/state/circuit-state.mjs',
    'electronics/switching/modifiers.mjs',
    'forge-pro/editor-bridge.mjs',
    'forge-pro/guitar-editor.mjs',
    'forge-pro/guitar-record.mjs',
    'grimoire/index.html',
    'grimoire/library.mjs',
    'index.html',
    'initiation/index.html',
    'initiation/v1/reference.mjs',
    'luthier-hub/022-vs-047-tone-capacitors/index.html',
    'luthier-hub/250k-vs-500k-pots/index.html',
    'luthier-hub/audio-vs-linear-taper-pots/index.html',
    'luthier-hub/cable-capacitance/index.html',
    'luthier-hub/capacitors-treble-bleeds/index.html',
    'luthier-hub/coil-splitting-explained/index.html',
    'luthier-hub/edition.css',
    'luthier-hub/edition.mjs',
    'luthier-hub/glossary/index.html',
    'luthier-hub/grounding-output/index.html',
    'luthier-hub/guitar-grounding-common-problems/index.html',
    'luthier-hub/guitar-pot-lug-numbering-wiring/index.html',
    'luthier-hub/guitar-three-way-toggle-switch-wiring/index.html',
    'luthier-hub/how-a-guitar-tone-control-works/index.html',
    'luthier-hub/how-les-paul-controls-work/index.html',
    'luthier-hub/hub.mjs',
    'luthier-hub/independent-dependent-volumes/index.html',
    'luthier-hub/index.html',
    'luthier-hub/les-paul-installation/index.html',
    'luthier-hub/matching-guitar-pots-and-capacitors/index.html',
    'luthier-hub/modern-vs-50s-les-paul-wiring/index.html',
    'luthier-hub/output-jack-faults/index.html',
    'luthier-hub/partial-coil-splits/index.html',
    'luthier-hub/pickup-conductors/index.html',
    'luthier-hub/pickup-dc-resistance-output/index.html',
    'luthier-hub/pickup-inductance/index.html',
    'luthier-hub/pickup-phase-switching/index.html',
    'luthier-hub/potentiometers-explained/index.html',
    'luthier-hub/push-pull-dpdt/index.html',
    'luthier-hub/reading-a-circuit-model/index.html',
    'luthier-hub/reading-guitar-capacitor-codes/index.html',
    'luthier-hub/selectors/index.html',
    'luthier-hub/series-vs-parallel-pickup-wiring/index.html',
    'luthier-hub/tools/index.html',
    'luthier-hub/treble-bleeds/index.html',
    'luthier-hub/troubleshooting/index.html',
    'luthier-hub/will-a-replacement-guitar-pot-fit/index.html',
    'luthier-hub/wiring-circuits-explained/index.html',
    'monolith/home.css',
    'services/brief.mjs',
    'services/enquiry.mjs',
    'services/index.html',
    'services/services.css',
    'site.mjs',
    'sitemap.xml',
    'specimen-vault/nav.mjs',
    'visual/immersion/specimens-JQFCDCL5.mjs',
    'wiring-generator/app.mjs',
    'wiring-generator/bench-model.mjs',
    'wiring-generator/bench-plan.mjs',
    'wiring-generator/bench-visual.mjs',
    'wiring-generator/build-bench.css',
    'wiring-generator/guided-build-ui.mjs',
    'wiring-generator/index.html',
    'wiring-generator/layouts.mjs',
    'wiring-generator/model.mjs',
    'workshop/edition.css',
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
    check(digest(p)==baseline and Path('parent/SOURCE').read_text().strip()=='ba66425d6c3dc2b9af9059d5fdb2b43e65a84a08','Wrong parent')
    return {k:v for v,k in (line.split('  ',1) for line in p.read_text().splitlines())}

# The vendor build already contains the approved harness. Restrict the diff
# to the renderer context and its clear alpha, retaining lighting and motion.
scene = 'assets/bleed115d/scene.bundle.mjs'
def transparent_scene():
    with ZipFile('parent/static.zip') as parent:
        src=parent.read(scene)
    check(sha256(src).hexdigest()==source()[scene], 'Invalid scene source')
    for old,new in [(b'alpha:!1,powerPreference:"low-power"',b'alpha:!0,powerPreference:"low-power"'),
                    (b'g.setClearColor(592393)',b'g.setClearColor(592393,0)')]:
        check(src.count(old)==1, 'Unexpected renderer')
        src=src.replace(old,new)
    return src

def layers():
    changes=files(overlay)
    check(scene not in changes, 'The scene is derived from the pinned asset')
    return {**changes,scene:sha256(transparent_scene()).hexdigest()}

def verify():
    before, after, changed=source(),files(root),layers()
    check(set(changed)==allowed,'Unexpected change list '+str(set(changed)^allowed))
    check(after=={**before,**changed} and all(before.get(n)!=v for n,v in changed.items()), 'Candidate drift or redundant files')
    # Guard storefront and existing admin entry points against unrelated edits.
    check(all(after[k]==before[k] for k in before if k.startswith(('backend/','checkout/','basket/','commercial/','operations/','commerce.mjs','basket-','phantasm/','monolith/stage.mjs'))),'Unexpected scope')
    check({k for k in changed if k.startswith('admin/')}=={'admin/application.mjs'},'Admin scope')
    check(sha256((root/'admin/application.mjs').read_bytes().replace(b'Signal Forge',b'Circuit FORGE')).hexdigest()==before['admin/application.mjs'],'Admin label only')
    check(sha256((root/'monolith/home.mjs').read_bytes().replace(b'scene.bundle.mjs?v=119',b'scene.bundle.mjs?v=118')).hexdigest()==before['monolith/home.mjs'],'Home cache key only')
    data=manifest(after)
    identity=sha256(data).hexdigest()
    print(f'{identity}  FILES.sha256 | {len(after)} assets, {len(changed)} changes')
    check(pinned.read_text().strip()==identity, 'Build is different from the pinned candidate')
    return data,after,changed

def build():
    before=source()
    check(before==files(root),'Unverified parent')
    changes=layers()
    check(set(changes)==allowed,'Unreviewed file in overlay')
    for n in changes:
        (root/n).parent.mkdir(parents=True,exist_ok=True)
        if n==scene:
            (root/n).write_bytes(transparent_scene())
        else:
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
