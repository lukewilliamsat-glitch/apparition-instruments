import assert from 'node:assert/strict';
import {references,createReference,normaliseInstrument,selectorSelections} from '../../static/electronics/instrument/configuration.mjs';
import {makeInstrumentCircuit} from '../../static/electronics/instrument/circuit.mjs';
import {captureCircuitState,circuitStateURL,readCircuitState,kitHandoff} from '../../static/electronics/state/circuit-state.mjs';
import {analyse} from '../../static/circuit-forge/ii/response.mjs';
import {modelFor,level,frequency,dbFloor} from '../../static/circuit-forge/architect-830ca0e6a1bc7aa7/analysis.mjs';
let total=0,studies=0;
for(const name of Object.keys(references)) {
 const lp=name==='les-paul';
 const base=createReference(name);
 const map=selectorSelections(base.layout,base.selector.family);
 for(const [index,selected] of map.entries())
 for(const wiring of lp?['modern','50s','60s']:['modern'])
 for(const bleed of ['none','prs','cap','duncan'])
 for(const pot of [250,500,1000]){
  const i=structuredClone(base);
  i.selector.selection=index+1;i.wiring=wiring;
  for(const p of i.controls){
   p.pot=pot;
   if(p.role==='volume'){p.position=5.5;p.bleed=bleed;}
   else{p.position=6.1;p.capacitor=lp&&p.id==='neckTone'?'0.015':'0.047';}
  }
  const c=makeInstrumentCircuit(i),res=analyse(c),ref=modelFor(c);
  const link=circuitStateURL('/circuit-forge/',captureCircuitState(c),{mode:'guitar'});
  const recovered=readCircuitState(new URL(link,'https://forge.test').search);
  assert.deepEqual(recovered.state.instrument,normaliseInstrument(i));
  if(!lp||pot!==500||wiring==='50s'&&bleed!=='none')assert.equal(kitHandoff(c).url,null);
  if(lp)assert.ok(res.samples,res.reason);
  if(ref.ok){
   assert.equal(res.samples.length,301);
   assert.ok(res.samples.every(Number.isFinite));
   for(const k of [0,70,124,170,221,300])assert.equal(res.samples[k],level(ref,frequency(k)));
   if(lp)assert.deepEqual(Object.keys(ref.channels).sort(),[...selected].sort());
   studies++;
  }else{
   assert.ok(res.reason);assert.equal(res.samples,undefined);
  }
  total++;
 }
}
const i=createReference('les-paul');i.selector.selection=2;
i.controls.find(p=>p.id==='neckVolume').position=0;
assert.ok(analyse(makeInstrumentCircuit(i)).samples.every(y=>y===dbFloor));
i.controls.find(p=>p.id==='neckVolume').bleed='duncan';
assert.equal(kitHandoff(makeInstrumentCircuit(i)).url,null);
assert.equal(analyse({components:[]}).samples,undefined);
console.log('PASS',total,'instrument states,',studies,'modelled responses, shared mute, mixed networks and invalid layouts');
