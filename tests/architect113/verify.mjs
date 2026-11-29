import assert from 'node:assert/strict';
import * as T from 'three';
import {makeCircuit} from './site/wiring-generator/model.fixture.mjs';
import {assetForProduct,publicProduct,capacitanceCode,harnessContract,visualSelection} from './site/architect113/contract.mjs';
import {createAssembly,layout,terminal} from './src/architect113/assembly.mjs';
const pot={id:'fixture-cts',category:'potentiometers',manufacturer:'CTS',specs:{Shaft:'Short',Resistance:'500kΩ',Type:'Standard'}};
const neck={id:'fixture-715',category:'capacitors',manufacturer:'CDE',specs:{Value:'0.022 µF',Series:'715P',Voltage:'600V',Tolerance:'±5%',Reference:'715P22356KA3'}};
const bridge={id:'fixture-225',category:'capacitors',manufacturer:'CDE',specs:{Value:'0.047 µF',Series:'225P',Voltage:'200V',Tolerance:'±10%'}};
assert.equal(capacitanceCode(neck.specs.Value),'223');assert.equal(capacitanceCode(bridge.specs.Value),'473');
assert.equal(assetForProduct({...neck,name:'Renamed product'}).productId,neck.id);
assert.equal(assetForProduct({...pot,manufacturer:'Alpha'}),null);
assert(!JSON.stringify(publicProduct({...pot,stock:99,kitPrice:500,internalUnitCost:123,specs:{...pot.specs,privateCost:'secret'}})).includes('secret'));
for(const wiring of ['50s','60s','modern']){
 const circuit=makeCircuit({guitar:'les-paul',wiring});
 const selected=visualSelection(circuit,{pot,neckCap:neck,bridgeCap:bridge});
 assert.equal(selected.topology.capLeads.length,2);
 const material=new T.MeshStandardMaterial();
 const lib={pot:()=>new T.Group(),capacitor:()=>{const group=new T.Group();group.userData.exits=[[-.875,-.675,0],[.875,-.675,0]];return group;},leadMaterial:material,
  materials:{edge:material,yellow:material,cloth:material},solder:()=>new T.Mesh(new T.SphereGeometry(.05,6,6),material)};
 const assembled=createAssembly(lib,selected.topology);
 const leads=assembled.wires.filter(w=>w.role==='capacitor-lead');
 assert.equal(leads.length,4);
 for(const [row,channel] of ['neck','bridge'].entries()){
   const expectedVolume=channel+'Volume.'+(wiring==='50s'?'lug2':'lug3');
   const expectedTone=channel+'Tone.'+(wiring==='modern'?'lug2':'lug1');
   const ends=selected.topology.capLeads[row].ends;
   assert.deepEqual(ends.map(x=>x.terminal),[expectedVolume,expectedTone]);
   for(let lead=0;lead<2;lead++){
     const expected=terminal(layout[row*2+lead],Number(ends[lead].terminal.at(-1)));
     assert(leads[row*2+lead].curve.getPoint(1).distanceTo(new T.Vector3(...expected))<1e-8);
   }
   const ground=selected.topology.groundEdges.find(edge=>edge.id===channel+'ToneGround');
   assert.equal(ground.from,channel+'Tone.'+(wiring==='modern'?'lug1':'lug2'));
 }
}
const incomplete=harnessContract(makeCircuit({guitar:'les-paul',wiring:'modern',bleed:'duncan'}));
assert(incomplete.incomplete);assert(incomplete.futureAttachments.length>=4);
const changed=structuredClone(makeCircuit({guitar:'les-paul',wiring:'modern'}));changed.connections.find(x=>x.id==='neckToneFeed').from='neckVolume.lug2';
assert.equal(harnessContract(changed).capLeads[0].ends[0].terminal,'neckVolume.lug2','3D must derive the graph, not its wiring-style label');
console.log('PASS · actual circuit factory, all three physical lead configurations, ground terminals, stable IDs, public-only metadata and future bleed ports');
