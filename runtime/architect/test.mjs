import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {forgeCircuit} from '../../static/circuit-forge/model.mjs';
import {createReference} from '../../static/electronics/instrument/configuration.mjs';
import {responseAt} from '../../static/electronics/response/engine.mjs';
import {captureCircuitState,kitHandoff} from '../../static/electronics/state/circuit-state.mjs';
const dir='../../static/circuit-forge/'+readdirSync('static/circuit-forge').find(s=>/^architect-[a-f0-9]{16}$|^archdev$/.test(s))+'/';
const {editable,diagnostics,modelFor,voltage,level,study,makeInstrumentCircuit}=await import(dir+'analysis.mjs');
// Independent real-valued nodal solve. Stamp each branch in the full matrix,
// eliminating only ideal shorts. No reduction to equivalent sources or loading.
function nodal(m,f){
 const states=Object.values(m.channels),w=2*Math.PI*f;
 if(states.some(s=>s.volume===0))return [0,0];
 const n=2*(1+states.filter(s=>s.volume!==10).length);
 const a=Array.from({length:n},()=>Array(n+1).fill(0));
 function branch(i,j,re,im=0){
  for(const [p,q] of [[i,j],[j,i]])if(p>=0){
   for(const [k,t] of [[p,1],[q,-1]])if(k>=0){
    a[p][k]+=t*re;a[p+1][k+1]+=t*re;a[p][k+1]-=t*im;a[p+1][k]+=t*im;
   }
  }
 }
 const taper=x=>(81**(x/10)-1)/80;
 let node=0;
 branch(0,-1,1e-6/states[0].loadR,w*states[0].cableC*1e-12);
 for(const s of states){
  const pin=s.volume===10?0:(node+=2),x=taper(s.volume),r=1000*s.pickupR,l=w*s.pickupL,d=r*r+l*l;
  branch(pin,-1,r/d,-l/d+w*s.pickupC*1e-12);
  a[pin][n]+=r/d;a[pin+1][n]-=l/d;
  if(pin)branch(pin,0,1/((1-x)*s.volumePot*1000)+(s.type==='duncan'?.001/s.bleedR:0),s.type==='none'?0:w*s.bleedC*1e-9);
  branch(0,-1,1/(x*s.volumePot*1000));
  const t=taper(s.tonePosition)*s.tonePot*1000,c=1e9/(w*s.toneCap),v=t*t+c*c;
  branch(m.wiring==='50s'?0:pin,-1,t/v,c/v);
 }
 for(let i=0;i<n;i++){
  const scale=a[i][i];for(let j=i;j<=n;j++)a[i][j]/=scale;
  for(let k=0;k<n;k++)if(k!==i){const factor=a[k][i];for(let j=i;j<=n;j++)a[k][j]-=factor*a[i][j];}
 }
 return [a[0][n],a[1][n]];
}
let count=0;
for(const wiring of ['50s','60s','modern'])for(const position of ['neck','bridge','both'])for(const bleed of ['none','prs','cap','duncan']){
 const i=editable(forgeCircuit({wiring,position,bleed,neckCap:'0.047',bridgeCap:'0.015'}).circuit);
 i.pickups[1].assumption='high';i.load={cableC:800,loadR:.5};
 for(const [left,right] of [[0,7],[1,10],[7.5,4],[10,10],[10,0],[10,9.5]]){
  for(const p of i.controls){p.position=p.role==='tone'?(p.id==='neckTone'?0:8):p.id==='neckVolume'?left:right;if(p.id==='bridgeVolume')p.pot=250;}
  const c=makeInstrumentCircuit(i),m=modelFor(c);
  assert(m.ok,m.reason);
  for(const f of [20,80,440,1000,3120,8500,20000]){
   const actual=voltage(m,f),expected=nodal(m,f);
   assert(Math.hypot(actual[0]-expected[0],actual[1]-expected[1])<1e-9);
   if(wiring==='modern'&&position!=='both')assert.deepEqual(actual,responseAt(m.channels[position],f));
   if(position==='both'&&(!left||!right))assert.equal(level(m,f),-100);
   count++;
  }
 }
}
const c=forgeCircuit().circuit,original=JSON.stringify(c),m=modelFor(c);
const result=study(m,m,'neck','toneCap',5);
assert.equal(result.largest.delta,0);assert.equal(result.points.length,301);
assert(result.points.every(p=>p.hi>=p.b&&p.b>=p.lo));assert(result.widest.hi>result.widest.lo);
assert.throws(()=>study(m,m,'neck','cableC',5));assert.throws(()=>study(m,m,'neck','toneCap',-1));
assert.equal(JSON.stringify(c),original);
const altered=structuredClone(c);altered.connections[0].to='jack.sleeve';assert(!modelFor(altered).ok);
altered.connections[0].to='missing.pin';assert(!diagnostics(altered).ok);
const short=structuredClone(c);short.connections.push({id:'bad',from:'jack.tip',to:'jack.sleeve'});assert(!diagnostics(short).ok);
assert(!modelFor({components:[]}).ok);
const mixed=editable(c);mixed.controls.find(p=>p.id==='neckVolume').bleed='duncan';
const next=makeInstrumentCircuit(mixed);
assert(!kitHandoff(next).url);
assert.equal(modelFor(next).channels.neck.type,'duncan');assert.equal(modelFor(next).channels.bridge.type,'none');
assert.deepEqual(captureCircuitState(next).instrument,mixed);
for(const id of ['strat','tele','hss','hsh','hh','prs-hh']){
 const inst=createReference(id);inst.selector.selection=2;
 const other=makeInstrumentCircuit(inst);
 assert(!editable(other));assert(!modelFor(other).ok);
}
console.log('PASS',count,'complex responses checked against independent nodal analysis, graph guards, topology, tolerance, unsupported selectors and handover');
const {specimen,groups,matches}=await import(dir+'parts.mjs');
for(const type of ['none','duncan','cap','prs']){
 for(const both of [true,false]){
  const i=editable(c);
  for(const p of i.controls)if(p.role==='volume'&&(both||p.id==='neckVolume'))p.bleed=type;
  const test=makeInstrumentCircuit(i),d=diagnostics(test),lines=groups(test,d.items);
  assert.equal(lines.find(g=>g.part.type==='pot').ids.length,4);
  assert.equal(lines.find(g=>g.part.type==='capacitor'&&!g.bleed).ids.length,2);
  const network=lines.find(g=>g.bleed);
  if(type==='none'){assert(!network);continue;}
  assert.equal(network.ids.length,both?2:1);
  const product=(topology='parallel',value=1000,resistorKohms=150)=>({category:'treble-bleeds',id:'rc',price:350,stock:5,individually:true,active:true,technicalSpecs:{trebleBleed:{topology,capacitor:{value,unit:'pF'},resistorKohms}}});
  const choices=[product('series'),product('parallel',1000,100),product(),product('capacitor'),product('capacitor',180),{...product(),active:false},{...product(),stock:null},{...product(),price:null}];
  const expected=type==='duncan'?2:type==='prs'?4:3;
  assert.deepEqual(matches(network,choices),[choices[expected]]);
  assert.equal(specimen(test,network.part)?.[0],type==='duncan'?'021':undefined);
 }
}
const sg=createReference('les-paul');sg.family='sg';sg.selector.selection=2;
assert.equal(Object.keys(modelFor(makeInstrumentCircuit(sg)).channels).length,2);
console.log('PASS SG, four-pot requirements, exact bleed matching and public models');
