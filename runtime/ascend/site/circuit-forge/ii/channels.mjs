// Model each physical selector position independently. The neck and bridge
// curves always answer “what would this pickup do on its own?” A switched
// pair has its own circuit solution, never a sum or average of dB values.
import {trebleBleed} from '../../electronics/networks/treble-bleed.mjs?build=sentinel77a-c1';
import {selectorSelections,generatorConfiguration} from '../../electronics/instrument/configuration.mjs?v=sf3';
import {makeInstrumentCircuit} from '../../electronics/instrument/circuit.mjs?v=sf3';
import {audioTaper,bleedAdmittance,magnitudeDB} from '../../electronics/response/engine.mjs?build=sentinel77a-c1';
import {resolveResponseAssumptions} from '../../electronics/response/assumptions.mjs?v=sf3';
import {net,validateCircuit} from '../../wiring-generator/model.mjs?v=sf3';
import {modelFor,sweep,frequency} from '../architect-830ca0e6a1bc7aa7/analysis.mjs';
import {humbuckerCoilState} from '../../electronics/switching/coils.mjs?build=sentinel77a-c1';

const add=([a,b],[c,d])=>[a+c,b+d],mul=([a,b],[c,d])=>[a*c-b*d,a*d+b*c];
const inv=([a,b])=>[a/(a*a+b*b),-b/(a*a+b*b)];
function confirm(ok){if(!ok)throw Error('Check pickup and switch connections.');}
const onlyFull=(c,p)=>c.state.instrument.pickups.find(x=>x.position===p)?.type==='single'||!c.state.switching||humbuckerCoilState(c,p+'Pickup').mode==='full-series';

// A shared volume is one divider downstream of the blade. Reduce connected
// pickups to Norton sources on the same input node. Parallel tone resistors
// share a capacitor on conventional five-way 1V2T wiring. On HH 1V2T there
// are two independent RC branches. The cable and amplifier load appear once.
function sharedVolume(c,selected){
 const {instrument:i}=c.state;
 const parts=new Map(c.components.map(p=>[p.id,p])),val=id=>parseFloat(parts.get(id)?.value);
 const input=net(c,'masterVolume.lug3'),output=net(c,'jack.tip');
 const volume=i.controls.find(p=>p.id==='masterVolume');
 confirm(volume&&i.wiring==='modern'&&val('masterVolume')===volume.pot&&output.has('masterVolume.lug2'));
 for(const p of i.pickups)confirm(input.has(p.position+'Pickup.hot')===selected.includes(p.position));
 const sources=selected.map(p=>resolveResponseAssumptions(c.state.responseAssumptions,p));
 const tones=new Map();
 for(const p of i.controls.filter(x=>x.role==='tone'&&x.assignments.some(k=>selected.includes(k)))){
  const id=p.id==='masterTone'?'neckTone':p.id;
  const cap=id==='bridgeTone'?'bridgeCap':'toneCap';
  confirm(val(id)===p.pot&&val(cap)===+p.capacitor);
  confirm(i.controlLayout==='1V2T'&&i.layout!=='HH'?input.has(id+'.lug1'):input.has(cap+'.a'));
  if(!tones.has(cap))tones.set(cap,{C:+p.capacitor*1e-6,R:Infinity});
  const group=tones.get(cap),R=1000*p.pot*audioTaper(p.position);
  group.R=1/(1/group.R+1/R);
 }
 const x=audioTaper(volume.position),rv=volume.pot*1000;
 const bleed=volume.bleed,network=trebleBleed(bleed);
 const type=bleed==='none'?'none':bleed==='duncan'?'parallel':'capacitor';
 const C=(network.capacitancePf||0)*1e-12,R=(network.resistanceK||0)*1000;
 const samples=Array.from({length:301},(_,index)=>{
  if(!x)return magnitudeDB([0,0]);
  const f=frequency(index),w=2*Math.PI*f;
  const low=inv([1/(rv*x)+1e-6/i.load.loadR,w*i.load.cableC*1e-12]);
  const high=volume.position===10?[0,0]:inv(add([1/(rv*(1-x)),0],bleedAdmittance(type,f,C,R)));
  const divider=add(low,high);
  let I=[0,0],Y=inv(divider);
  for(const p of sources){
   const source=inv([1000*p.pickupR,w*p.pickupL]);
   I=add(I,source);Y=add(Y,add(source,[0,w*p.pickupC*1e-12]));
  }
  for(const {C,R} of tones.values())Y=add(Y,inv([R,-1/(w*C)]));
  return magnitudeDB(mul(mul(I,inv(Y)),mul(low,inv(divider))));
 });
 return samples;
}

export function positionResponse(i,position=i.selector.selection){
 const selected=selectorSelections(i.layout,i.selector.family)?.[position-1]||[];
 const unavailable=reason=>({selected,reason});
 try{
  if(!selected.length||!generatorConfiguration(i))return unavailable('Choose a supported wiring layout.');
  const next={...i,selector:{...i.selector,selection:position}};
  const circuit=makeInstrumentCircuit(next);
  validateCircuit(circuit);
  if(!selected.every(p=>onlyFull(circuit,p)))return unavailable('Switch to full coils to model this position.');
  let samples;
  if(i.controlLayout==='2V2T'){
   // Down contacts leave both coils in series. Use the verified unsplit
   // signal path only after checking every selected pickup is full-series.
   const study=i.switching?makeInstrumentCircuit({...next,switching:undefined}):circuit;
   const model=modelFor(study);
   if(!model.ok)return unavailable(model.reason);
   samples=sweep(model);
  }else{
   const model=selected.length===1?modelFor(circuit):null;
   samples=model?.ok?sweep(model):sharedVolume(circuit,selected);
  }
  confirm(samples.length===301&&samples.every(Number.isFinite));
  return {selected,samples,paired:selected.length>1};
 }catch{return unavailable('No validated response for this position.');}
}

export function compareChannels(i){
 const sets=selectorSelections(i.layout,i.selector.family)||[],channels={};
 for(const p of i.pickups){
  const n=sets.findIndex(s=>s.length===1&&s[0]===p.position);
  channels[p.position]=positionResponse(i,n+1);
 }
 const selected=sets[i.selector.selection-1]||[];
 const live=selected.length===1?channels[selected[0]]:positionResponse(i);
 return {...live,channels};
}
