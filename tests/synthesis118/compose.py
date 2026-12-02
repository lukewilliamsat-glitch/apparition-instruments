"""Seal the scoped 118 release over the exact protected 117 package."""
import json
import os
import shutil
import subprocess
import sys
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

base, out, runtime=(Path(arg).resolve() for arg in sys.argv[1:])
source=Path(__file__).resolve().parent
tests=source.parent
base_hash='2df5a00e8d20280f75b371e0641446f7508d3e92b85b40668cc2a74be3137cfb'
assert sha256(base.read_bytes()).hexdigest()==base_hash
out.mkdir(parents=True,exist_ok=True)
with ZipFile(base) as archive:
    baseline={name:archive.read(name) for name in archive.namelist()}
files=baseline.copy()

def replace(text,old,new):
    assert text.count(old)==1,old[:100]
    return text.replace(old,new)

def edit(path,transform):
    files[path]=transform(files[path].decode()).encode()

public={
    'forge-reveal.mjs':'forge-reveal.mjs',
    'circuit-forge/home-analysis.mjs':'home-analysis.mjs',
    'electronics/presentation/homepage-state.mjs':'homepage-state.mjs',
    'electronics/presentation/pot-indicators.mjs':'pot-indicators.mjs',
}
for path,module in public.items():
    files[path]=(source/module).read_bytes()

def show_home_html(s):
    s=replace(s,'forge-reveal.mjs?rev=signal-forge-identity-v1','forge-reveal.mjs?v=118')
    s=replace(s,'homepage.css?rev=ascendant117','homepage.css?rev=synthesis118')
    s=replace(s,'forge-reveal-visual" aria-hidden="true"','forge-reveal-visual"')
    s=replace(s,'/assets/bleed115d/home.mjs?v=117','/assets/bleed115d/home.mjs?v=118')
    return s
edit('index.html',show_home_html)
edit('homepage.css',lambda s:s+(source/'additions.css').read_text())
edit('assets/bleed115d/home.mjs',lambda s:replace(s,'./scene.bundle.mjs?v=117','./scene.bundle.mjs?v=118'))
edit('les-paul-kits/index.html',lambda s:replace(s,'/architect113/entry.mjs?v=117','/architect113/entry.mjs?v=118'))
edit('architect113/entry.mjs',lambda s:replace(s,'./viewer.bundle.mjs?v=117','./viewer.bundle.mjs?v=118'))

def chart(s):
    s=replace(s,'compact=false,onInspect=()=>{}','compact=false,interactive=true,markDifference=true,onInspect=()=>{}')
    s=replace(s,' Use the Inspect frequency slider for keyboard inspection, or point, tap or drag horizontally on the graph. Values below','${interactive?\' Use the Inspect frequency slider for keyboard inspection, or point, tap or drag horizontally on the graph.\':\'\'} Values below')
    s=replace(s,'show=delta&&!delta.clipped','show=markDifference&&delta&&!delta.clipped')
    s=replace(s," svg.addEventListener('pointerdown'"," if(interactive){svg.addEventListener('pointerdown'")
    s=replace(s,"svg.addEventListener('pointercancel',release);","svg.addEventListener('pointercancel',release);}")
    return s
edit('circuit-forge/response-view.mjs',chart)

def full_app(s):
    s="import {updatePotIndicators} from '../electronics/presentation/pot-indicators.mjs?v=118';\n"+s
    s=replace(s,"./response-view.mjs?build=afbac1358e782b588d222960eebb03f170a026bb","./response-view.mjs?v=118")
    s=replace(s,';paintedCircuit=circuit;paintedMode=presentationMode',';updatePotIndicators(mount.querySelector(\'svg\'),circuit);paintedCircuit=circuit;paintedMode=presentationMode')
    s=replace(s,"const raw=forgeResponse(circuit),report=composeResponse(raw,{mode:comparisonMode", "const raw=forgeResponse(circuit),report=composeResponse(raw,{mode:comparisonMode==='ab'&&raw.supported&&raw.state.type==='none'?'live':comparisonMode")
    s=replace(s,"for(const name of ['volume','tone'])$('#forge-response-'", "let pendingControlFrame=0;\nfor(const name of ['volume','tone'])$('#forge-response-'")
    s=replace(s,"const channel=selectedChannel();if(!['neck','bridge'].includes(channel))return;","const channel=selectedChannel();if(!Object.hasOwn(circuit.state.controlPositions,channel))return;")
    s=replace(s,"circuit=makeInstrumentCircuit(instrument);}renderLab();updateContextActions();","circuit=makeInstrumentCircuit(instrument);}\n const reading=Number(event.target.value).toFixed(1)+' / 10';\n setText($('#forge-response-'+name+'-value'),reading);\n if(!pendingControlFrame)pendingControlFrame=requestAnimationFrame(()=>{pendingControlFrame=0;updatePotIndicators(mount.querySelector('svg'),circuit);renderLab();updateContextActions();});")
    return s
edit('circuit-forge/app.mjs',full_app)
edit('circuit-forge/index.html',lambda s:replace(s,'/circuit-forge/app.mjs?rev=forge-mobile-v1&build=afbac1358e782b588d222960eebb03f170a026bb','/circuit-forge/app.mjs?v=118'))

def response_contract(s):
    # Reject any graph that uses additional or differently ordered bleed connections.
    hook="  if(((circuit.state.volumeBleeds?.[channel]??circuit.state.bleed)==='none')!==!bleedCap)throw Error('Treble bleed topology is unavailable.');"
    guard="""
  if(bleedCap){
   const capA=bleedCap.id+'.a',capB=bleedCap.id+'.b';
   const edge=(a,b)=>auxiliary.some(w=>w.from===a&&w.to===b||w.from===b&&w.to===a);
   const direct=edge(volume.id+'.lug3',capA)&&edge(capB,volume.id+'.lug2');
   const parallel=!bleedResistor||edge(capA,bleedResistor.id+'.a')&&edge(capB,bleedResistor.id+'.b');
   if(!direct||!parallel||auxiliary.length!==(bleedResistor?4:2))throw Error('The fitted treble bleed is outside the supported electrical model.');
  }
"""
    return replace(s,hook,hook+guard)
edit('electronics/response/circuit.mjs',response_contract)
edit('circuit-forge/response.mjs',lambda s:replace(s,'../electronics/response/circuit.mjs?build=afbac1358e782b588d222960eebb03f170a026bb','../electronics/response/circuit.mjs?v=118'))
# Both views bind to this corrected authority. Preserve the physical Generator and other customers.
edit('circuit-forge/home-analysis.mjs',lambda s:replace(s,'./response.mjs?build=afbac1358e782b588d222960eebb03f170a026bb','./response.mjs?v=118'))
edit('circuit-forge/app.mjs',lambda s:replace(s,'./response.mjs?build=afbac1358e782b588d222960eebb03f170a026bb','./response.mjs?v=118'))

def bundle(kind,dirs,overrides,script):
    target=out/kind
    target.mkdir(exist_ok=True)
    for directory in dirs:
        for module in directory.glob('*.mjs'):
            shutil.copyfile(module,target/module.name)
    for name,content in overrides.items():
        (target/name).write_text(content)
    for name in ('specimen.mjs','orange-drop.mjs'):
        file=target/name
        file.write_text(file.read_text().replace('/phantasm/assets/sv-00','/assets/phantasm-home109/sv-00'))
    child=target/(script+'.bundle.mjs')
    subprocess.run([str(runtime/'node_modules/.bin/esbuild'),str(target/(script+'.mjs')),
                    '--bundle','--minify','--format=esm','--outfile='+str(child)],
                   env={**os.environ,'NODE_PATH':str(runtime/'node_modules')},check=True)
    return child.read_bytes()

ground=(source/'casing-ground.mjs').read_text()
home_dirs=[tests/'specimen102/src/phantasm']+[tests/f'phantasm{n}/src/phantasm' for n in (104,105,106,107,108,109,110,111,112)]
home_dirs += [tests/'refinement114c/home',tests/'bleed115d/home',tests/'ascendant117']
home_assembly=(tests/'phantasm104/src/phantasm/assembly.mjs').read_text()
# Authoritative 2D circuit supplies the ground and signal assignments for the fixed Modern persona.
tree=out/'electrical-source'
for name,contents in baseline.items():
    if name.endswith('.mjs'):
        target=tree/name
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_bytes(contents)
refs=subprocess.check_output(['node','--input-type=module','-e',
    """import {makeCircuit} from './wiring-generator/model.mjs';
const edges=makeCircuit({guitar:'les-paul',wiring:'modern'}).connections;
function lug(wire,id){const e=edges.find(e=>e.id===wire); const end=[e.from,e.to].find(s=>s.startsWith(id+'.lug'));return Number(end.at(-1));}
const result={};for(const id of ['neck','bridge'])result[id]={
 vGround:lug(id+'VolumeGround',id+'Volume'),tGround:lug(id+'ToneGround',id+'Tone'),
 input:lug(id+'ToneFeed',id+'Volume'),tone:lug(id+'ToneCap',id+'Tone')};
console.log(JSON.stringify(result));"""],cwd=tree,text=True)
topology=json.loads(refs)
assert all(ch=={'vGround':1,'tGround':1,'input':3,'tone':2} for ch in topology.values()),topology
home_assembly="import {toneCaseReturn} from './casing-ground.mjs';\n"+home_assembly
home_assembly=replace(home_assembly,"export const terminalRoles={volume:{input:3,wiper:2,ground:1},tone:{capacitor:2,ground:1}};",
    "const groundLugs="+json.dumps([topology['neck']['tGround'],topology['bridge']['tGround']])+";\nexport const terminalRoles={volume:{input:3,wiper:2,ground:1},tone:{capacitor:2,ground:1}};")
home_assembly=replace(home_assembly," const t=terminal(p,p.role.includes('volume')?terminalRoles.volume.ground:terminalRoles.tone.ground),ground=",
    """ const isTone=p.role.endsWith('tone'),lug=isTone?groundLugs[p.id==='pot1'?0:1]:terminalRoles.volume.ground,t=terminal(p,lug);
 if(isTone){
  const route=toneCaseReturn(p,t);
  wire(route.points,.04,lib.materials.edge,'lug-ground');
  solder(t,.65,terminalNormal(p));solder(route.joint,.80);
  connections.push({from:p.id+':lug'+lug+'-ground',to:p.id+':case',joint:route.joint});
  continue;
 }
 const ground=""")
files['assets/bleed115d/scene.bundle.mjs']=bundle('home',home_dirs,{'assembly.mjs':home_assembly,'casing-ground.mjs':ground},'scene')
architect_dirs=[tests/'specimen102/src/phantasm']+[tests/f'phantasm{n}/src/phantasm' for n in (104,108,112)]
architect_dirs += [tests/'architect113/src/architect113',tests/'trinity115a/architect',tests/'grandarchive115b/architect',
                   tests/'evolution115c/architect',tests/'bleed115d/architect',tests/'ascendant117']
assembly=(tests/'bleed115d/architect/assembly.mjs').read_text()
assembly="import {toneCaseReturn} from './casing-ground.mjs';\n"+assembly
assembly=replace(assembly," const t=terminal(p,groundLug(topology,circuitPotIds[layout.indexOf(p)]),geometry);",
    """ const t=terminal(p,groundLug(topology,circuitPotIds[layout.indexOf(p)]),geometry);
 if(!geometry&&p.role.endsWith('tone')){
  const route=toneCaseReturn(p,t);
  wire(route.points,.04,lib.materials.edge,'lug-ground');
  solder(t,.65,terminalNormal(p,geometry));solder(route.joint,.80);
  continue;
 }""")
files['architect113/viewer.bundle.mjs']=bundle('architect',architect_dirs,{'assembly.mjs':assembly,'casing-ground.mjs':ground},'viewer')

expected={
 'index.html','homepage.css','forge-reveal.mjs','circuit-forge/home-analysis.mjs','circuit-forge/index.html',
 'circuit-forge/app.mjs','circuit-forge/response.mjs','circuit-forge/response-view.mjs','electronics/response/circuit.mjs',
 'electronics/presentation/homepage-state.mjs','electronics/presentation/pot-indicators.mjs','les-paul-kits/index.html',
 'architect113/entry.mjs','architect113/viewer.bundle.mjs','assets/bleed115d/home.mjs','assets/bleed115d/scene.bundle.mjs'}
changed=sorted(name for name in files if baseline.get(name)!=files[name])
assert set(changed)==expected,(expected-set(changed),set(changed)-expected)
with ZipFile(out/'synthesis118-static.zip','w') as archive:
    for path,payload in sorted(files.items()):
        info=ZipInfo(path)
        info.external_attr=0o644<<16
        archive.writestr(info,payload,compress_type=ZIP_DEFLATED,compresslevel=9)
(out/'synthesis118-inventory.json').write_text(json.dumps({'baseSha256':base_hash,'fileCount':len(files),'changed':changed,
    'files':{path:sha256(payload).hexdigest() for path,payload in sorted(files.items())}},separators=(',',':'))+'\n')
(out/'synthesis118-sha256.txt').write_text(''.join(sha256((out/path).read_bytes()).hexdigest()+'  '+path+'\n'
    for path in ('synthesis118-static.zip','synthesis118-inventory.json')))
