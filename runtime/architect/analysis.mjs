// A voltage study of supported diagrams. Keep response and commerce authority separate.
import {circuitResponse} from '../../electronics/response/circuit.mjs?v=118';
import {audioTaper,bleedAdmittance,responseAt,magnitudeDB,dbFloor} from '../../electronics/response/engine.mjs?build=sentinel77a-c1';
import {validateState,topologyOf,bleedSummary} from '../../electronics/response/circuits.mjs?build=sentinel77a-c1';
import {makeCircuit,validateCircuit,net,inspectComponent} from '../../wiring-generator/model.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {logicalParts} from '../parts.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {captureCircuitState} from '../../electronics/state/circuit-state.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {instrumentFromLegacy} from '../../electronics/instrument/configuration.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {makeInstrumentCircuit} from '../../electronics/instrument/circuit.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
export {makeInstrumentCircuit,inspectComponent,dbFloor,bleedSummary};
export const title=s=>s.slice(0,1).toUpperCase()+s.slice(1);
export function diagnostics(c){
 if(!c?.components?.length)return {ok:false,reason:'No wiring graph for this configuration. Choose a supported reference in Forge.'};
 try{
  validateCircuit(c);
  const sleeve=net(c,'jack.sleeve'),tip=net(c,'jack.tip');
  if(tip.size<2)throw Error('Jack tip is disconnected.');
  const cases=c.components.filter(p=>p.type==='pot').length;
  const links=c.connections.map(({id,from,to})=>({id,from,to}));
  return {ok:true,items:logicalParts(c).items,links,checks:[
   [links.length+' wires', 'Every wire ends at a defined terminal.'],
   [cases+' grounded cases','Each control case connects to the jack sleeve.'],
   ['Output isolated','No direct wire or closed contact joins tip to sleeve.']
  ],sleeve,tip};
 }catch(e){return {ok:false,reason:e.message};}
}
export function editable(c){
 if(!['les-paul','sg'].includes(c.state.guitar)||c.state.switching?.length)return null;
 const s=captureCircuitState(c);
 return s.instrument||instrumentFromLegacy(s);
}
// Accept only the existing full-series, two volume, two tone factory graphs.
// The existing adapter supplies component values from the actual parts. The
// single-channel projection only extracts parameters, never a combined curve.
function classic(c){
 const s=c.state;
 const template=makeCircuit(Object.fromEntries(['guitar','wiring','position','neckCap','bridgeCap','bleed','volumeBleeds','shielding'].filter(k=>s[k]!=null).map(k=>[k,s[k]])));
 const signature=t=>JSON.stringify([t.connections.map(w=>[w.id,w.from,w.to,w.network]),t.contacts,t.components.map(p=>[p.id,p.type,p.role,p.channel])]);
 if(signature(c)!==signature(template))throw Error('This wiring differs from the supported two-volume circuit.');
 const channels={};
 for(const ch of ['neck','bridge']){
  const isOn=net(c,'jack.tip').has(ch+'Volume.lug2');
  if(isOn!==(s.position===ch||s.position==='both'))throw Error('Check selector contacts.');
  if(!isOn)continue;
  const view={...c,state:{...s,instrument:undefined,position:ch,wiring:'modern'}};
  const report=circuitResponse(view,2);
  if(!report.supported)throw Error(report.reason);
  if(report.state.volumePot!==s.responseAssumptions.channels[ch].volumePot||report.state.tonePot!==s.responseAssumptions.channels[ch].tonePot)throw Error('Control values disagree with the circuit.');
  channels[ch]=report.state;
 }
 return {wiring:s.wiring,channels};
}
export function modelFor(c){
 const d=diagnostics(c);
 if(!d.ok)return d;
 try{
  if(editable(c))return {ok:true,...classic(c)};
  const single=circuitResponse(c,2);
  if(!single.supported)throw Error(single.reason);
  return {ok:true,wiring:'modern',channels:{[single.channel]:single.state}};
 }catch(e){return {ok:false,reason:e.message};}
}

const add=([a,b],[c,d])=>[a+c,b+d],mul=([a,b],[c,d])=>[a*c-b*d,a*d+b*c];
const inv=([a,b])=>[a/(a*a+b*b),-b/(a*a+b*b)];
// Reduce each pickup and upper pot segment to a Norton equivalent at the
// common jack. Sum currents for equal, in-phase 1 V ideal sources. Apply the
// cable and amplifier only once. A zero-volume wiper grounds the shared node.
export function voltage(model,hz){
 if(!model.ok||!Number.isFinite(hz)||hz<=0)throw Error('Invalid study.');
 const states=Object.values(model.channels),first=states[0];
 if(states.length===1&&model.wiring!=='50s')return responseAt(first,hz);
 const w=2*Math.PI*hz;
 let Y=[1e-6/first.loadR,w*first.cableC*1e-12],I=[0,0];
 for(const s of states){
  validateState(s);
  const x=audioTaper(s.volume);
  if(!x)return [0,0];
  const R=s.volumePot*1000,source=inv([s.pickupR*1000,w*s.pickupL]);
  let input=add(source,[0,w*s.pickupC*1e-12]);
  const tone=s.toneCap===0?[0,0]:inv([1000*s.tonePot*audioTaper(s.tonePosition),-1/(w*s.toneCap*1e-9)]);
  // On the 60s diagram the two tone-pot terminals swap but the same
  // resistive section remains in series. Only 50s moves the feed to the wiper.
  if(model.wiring==='50s')Y=add(Y,tone);else input=add(input,tone);
  const upper=s.volume===10?[0,0]:inv(add([1/(R*(1-x)),0],bleedAdmittance(topologyOf(s),hz,s.bleedC*1e-9,s.bleedR*1000)));
  const ratio=inv(add([1,0],mul(input,upper)));
  I=add(I,mul(source,ratio));
  Y=add(Y,add([1/(R*x),0],mul(input,ratio)));
 }
 return mul(I,inv(Y));
}
export const level=(model,f)=>magnitudeDB(voltage(model,f));
export const frequency=i=>20*10**(i/100);
export function sweep(model){
 return Array.from({length:301},(_,i)=>level(model,frequency(i)));
}
export function study(a,b,channel,part,percent){
 if(![0,1,5,10,20].includes(percent)||!['toneCap','volumePot','tonePot'].includes(part)||!Object.hasOwn(b.channels,channel))throw Error('Invalid tolerance.');
 const original=sweep(a),trial=sweep(b);
 const varied=[trial],nominal=b.channels[channel][part];
 // Nine samples include nominal and both endpoints, not a statistical bound.
 if(percent)for(let i=-4;i<=4;i++){
  if(!i)continue;
  const variant=structuredClone(b);
  variant.channels[channel][part]=nominal*(1+i*percent/400);
  varied.push(sweep(variant));
 }
 const points=trial.map((y,i)=>{
  const values=varied.map(line=>line[i]),ref=original[i];
  return {hz:frequency(i),a:ref,b:y,lo:Math.min(...values),hi:Math.max(...values),delta:Math.min(y,ref)<=dbFloor?null:y-ref};
 });
 const largest=points.reduce((p,r)=>r.delta!==null&&(!p||Math.abs(r.delta)>Math.abs(p.delta))?r:p,null);
 const widest=points.reduce((p,r)=>r.hi-r.lo>p.hi-p.lo?r:p);
 return {points,largest,widest,nominal,channel,part,percent};
}
