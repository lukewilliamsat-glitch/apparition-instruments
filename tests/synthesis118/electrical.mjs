import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';

const [root,build]=process.argv.slice(2).map(p=>resolve(p));
const load=(name,directory=root)=>import(pathToFileURL(resolve(directory,name)));
const {homepageCircuit,demoBleeds,demoDefaults}=await load('electronics/presentation/homepage-state.mjs');
const {forgeResponse}=await load('circuit-forge/response.mjs');
const {composeResponse}=await load('electronics/response/analysis.mjs');
const {responseAt,dbFloor,audioTaper}=await load('electronics/response/engine.mjs');
const {makeCircuit,net}=await load('wiring-generator/model.mjs');
const {makeInstrumentCircuit,instrumentFromGeneratorCircuit}=await load('electronics/instrument/circuit.mjs');
const {captureCircuitState,circuitStateURL,readCircuitState}=await load('electronics/state/circuit-state.mjs');
const {lesPaul}=await load('wiring-kits/kit-seed.mjs');
const {trebleBleeds}=await load('electronics/networks/treble-bleed.mjs');
assert.equal(trebleBleeds.prs.capacitancePf,180);
assert.equal(trebleBleeds.cap.capacitancePf,1000);
assert.equal(trebleBleeds.duncan.resistanceK,150);
assert.equal(lesPaul.bleed.premium.topology,lesPaul.bleed.duncan.topology);

for(const bleed of Object.keys(demoBleeds)){
  const circuit=homepageCircuit({...demoDefaults,volume:4,tone:7,bleed});
  const {state,components,reference,supported}=forgeResponse(circuit);
  assert(supported);
  const baseline=forgeResponse(homepageCircuit({...demoDefaults,volume:4,tone:7}));
  assert.deepEqual(reference,bleed==='none'?null:baseline.points);
  assert.equal(state.volume,4);
  assert.equal(state.tonePosition,7);
  assert.equal(components.volume,'masterVolume');
  assert.equal(state.bleedC,bleed==='prs'?.18:1);
  const edges=circuit.connections.filter(e=>e.network==='auxiliary');
  assert.equal(edges.length,bleed==='none'?0:bleed==='prs'||bleed==='cap'?2:4);
  if(edges.length){
    assert.deepEqual([edges[0].from,edges[1].to],['masterVolume.lug3','masterVolume.lug2']);
    const miswired=structuredClone(circuit);
    miswired.connections.find(w=>w.id===edges[0].id).from='masterVolume.lug1';
    assert.equal(forgeResponse(miswired).supported,false);
  }
  const shared=new URL(circuitStateURL('/circuit-forge/',captureCircuitState(circuit),{mode:'signal'}),'https://example.test');
  const restored=makeInstrumentCircuit(readCircuitState(shared.search).state.instrument);
  assert.deepEqual(forgeResponse(restored).points,forgeResponse(circuit).points);
  assert.equal(shared.searchParams.get('mode'),'signal');
}
const demo=(volume,tone,bleed)=>forgeResponse(homepageCircuit({volume,tone,bleed}));
for(const [volume,tone] of [[0,0],[2,3],[4,7],[5,10],[10,10]]){
  assert.deepEqual(demo(volume,tone,'premium'),demo(volume,tone,'duncan'));
}
assert(demo(0,5,'duncan').points.every(p=>p.current===dbFloor));
assert(demo(0,5,'duncan').reference.every(p=>p.current===dbFloor));
const compare=composeResponse(demo(10,10,'duncan'),{mode:'ab'});
assert(Math.abs(compare.difference.delta)<1e-9);
assert(demo(3,0,'none').points[145].current<demo(3,10,'none').points[145].current);
assert(audioTaper(0)===0&&Math.abs(audioTaper(10)-1)<1e-12&&audioTaper(5)<.2&&audioTaper(7)>audioTaper(5));

// Independent KCL nodal solve with row pivoting and real-valued complex expansion.
function solve(matrix,rhs){
  const rows=matrix.map((row,index)=>[...row,rhs[index]]);
  const n=rhs.length;
  for(let col=0;col<n;col++){
    const pivot=rows.reduce((best,row,i)=>i>=col&&Math.abs(row[col])>Math.abs(rows[best][col])?i:best,col);
    [rows[col],rows[pivot]]=[rows[pivot],rows[col]];
    const d=rows[col][col];
    for(let j=col;j<=n;j++)rows[col][j]/=d;
    for(let i=0;i<n;i++)if(i!==col){
      const f=rows[i][col];
      for(let j=col;j<=n;j++)rows[i][j]-=f*rows[col][j];
    }
  }
  return rows.map(row=>row[n]);
}
function independent(state,f){
  const w=2*Math.PI*f;
  // Node 0 is the pickup terminal, 1 is the wiper and 2 is the tone capacitor input.
  const A=Array.from({length:6},()=>new Array(6).fill(0));
  const b=new Array(6).fill(0);
  function stamp(i,j,re,im){
    const add=(a,b,sign)=>{
      if(a<0||b<0)return;
      A[a][b]+=sign*re; A[a][b+3]-=sign*im;
      A[a+3][b]+=sign*im; A[a+3][b+3]+=sign*re;
    };
    add(i,i,1); add(j,j,1); add(i,j,-1); add(j,i,-1);
  }
  const Rp=state.pickupR*1e3, Xp=w*state.pickupL;
  const den=Rp**2+Xp**2, gr=Rp/den, gi=-Xp/den;
  const fraction=(Math.pow(81,state.volume/10)-1)/80;
  const volume=state.volumePot*1e3;
  const upper=Math.max(1e-4,volume*(1-fraction));
  const lower=Math.max(1e-4,volume*fraction);
  const tone=Math.max(1e-4,state.tonePot*1e3*(Math.pow(81,state.tonePosition/10)-1)/80);
  stamp(0,-1,gr,gi+w*state.pickupC*1e-12);b[0]=gr;b[3]=gi;
  stamp(1,-1,1/lower+1/(state.loadR*1e6),w*state.cableC*1e-12);
  stamp(0,1,1/upper+(state.type==='duncan'?1/(state.bleedR*1e3):0),state.type==='none'?0:w*state.bleedC*1e-9);
  stamp(0,2,1/tone,0);
  stamp(2,-1,0,w*state.toneCap*1e-9);
  const x=solve(A,b);
  return [x[1],x[4]];
}
for(const f of [20,330,1000,5000,20000]){
  for(const v of [0,3,5,10])for(const t of [0,6,10])for(const bleed of ['none','prs','cap','duncan']){
    const state=demo(v,t,bleed).state;
    const actual=responseAt(state,f),expected=independent(state,f);
    assert(Math.hypot(actual[0]-expected[0],actual[1]-expected[1])<3e-6,JSON.stringify({f,v,t,bleed,actual,expected}));
  }
}
// Check supported capacitor choices and loading instead of relying on one demo.
for(const cap of ['0.010','0.015','0.022','0.033','0.047']){
  for(const cableC of [200,500,1200]){
    const i=instrumentFromGeneratorCircuit(makeCircuit({guitar:'les-paul',position:'neck',neckCap:cap,bleed:'duncan'}));
    i.load={cableC,loadR:1};
    const report=forgeResponse(makeInstrumentCircuit(i));
    assert(report.supported);
    assert.equal(report.state.toneCap,Number(cap)*1000);
    assert.equal(report.state.cableC,cableC);
    for(const f of [130,3300,16000]){
      const actual=responseAt(report.state,f),expected=independent(report.state,f);
      assert(Math.hypot(actual[0]-expected[0],actual[1]-expected[1])<3e-6);
    }
  }
}
let accepted=0;
for(const guitar of ['les-paul','sg','tele','strat','hss','hsh','hh','prs-se']){
  const position=['les-paul','sg'].includes(guitar)?'neck':guitar==='tele'?'3':guitar==='strat'?'5':'1';
  for(const bleed of ['none','prs','cap','duncan']){
    const bare=makeCircuit({guitar,position,bleed});
    const circuit=makeInstrumentCircuit(instrumentFromGeneratorCircuit(bare));
    const report=forgeResponse(circuit);
    if(report.supported){
      accepted++;
      assert(report.points.every(p=>Number.isFinite(p.current)&&p.frequency>=20&&p.frequency<=20000));
    }else assert(bare.state.guitar==='prs-se',guitar+': '+report.reason);
  }
}
assert(accepted>=28);
for(const wiring of ['50s','60s','modern']){
  const c=makeCircuit({guitar:'les-paul',wiring,position:'neck'});
  const ground=net(c,'jack.sleeve');
  for(const channel of ['neck','bridge']){
    const tone=channel+'Tone';
    const edge=c.connections.find(w=>w.id===channel+'ToneGround');
    assert.equal(edge.from,tone+(wiring==='modern'?'.lug1':'.lug2'));
    assert.equal(edge.to,tone+'.case');
    assert(ground.has(edge.from)&&ground.has(edge.to));
    assert(!ground.has(tone+(wiring==='modern'?'.lug2':'.lug1')));
  }
  const analysed=forgeResponse(makeInstrumentCircuit(instrumentFromGeneratorCircuit(c)));
  assert.equal(analysed.supported,wiring==='modern');
}

// Read the sealed case and terminal primitives. A downward ray must hit the
// actual recessed metal face at each corrected CTS solder joint.
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({close(){}});
const file=await readFile(resolve(root,'assets/phantasm-home109/sv-001.glb'));
const model=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
const {layout,terminal}=await load('home/assembly.mjs',build);
const {toneCaseReturn}=await load('home/casing-ground.mjs',build);
for(const pot of layout.filter(p=>p.role.endsWith('tone'))){
  const {points,joint}=toneCaseReturn(pot,terminal(pot,1));
  const instance=model.scene.clone(true);
  instance.scale.setScalar(100);
  instance.rotation.set(Math.PI,pot.heading,0);
  instance.position.fromArray(pot.p);
  instance.updateMatrixWorld(true);
  const hit=new THREE.Raycaster(new THREE.Vector3(joint[0],2,joint[2]),new THREE.Vector3(0,-1,0)).intersectObject(instance,true)[0];
  assert(hit?.object.material.name.includes('recessed'));
  assert(Math.abs(hit.point.y-joint[1])<.009);
  assert(Math.hypot(...points[0].map((x,i)=>x-terminal(pot,1)[i]))<1e-9);
  const other=[terminal(pot,2),terminal(pot,3)].map(t=>new THREE.Vector3(...t));
  const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)),false,'centripetal');
  for(const sample of curve.getPoints(60))for(const alternative of other)assert(sample.distanceTo(alternative)>.38);
  assert(Math.abs(points.at(-1)[1]-joint[1])<.04);
}
console.log('Independent KCL matrix, fixed reference and mute, equivalent commercial networks, Forge handoff, wiring/ground nets and CTS casing mesh verified.');
