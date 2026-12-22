import assert from 'node:assert/strict';
import fs from 'node:fs';
import {guidePath,decode,wiring,caps,bleed,referenceFor} from '../../static/initiation/v1/reference.mjs';
import {appearance,focusFor} from '../../static/initiation/v1/stage.mjs';
import {createGraph} from '../../static/initiation/v1/graph.mjs';
import {coverage,passing} from '../../static/admin/artificer/coverage.mjs';
import {tests,diagram} from '../../static/admin/artificer/paper.mjs';
import {matrix} from '../../static/admin/artificer/tickets.mjs';
import {matchSets} from '../../static/admin/artificer/matching.mjs';
const paths=new Set();
let edges=0;
for(const w of Object.keys(wiring))for(const n of caps)for(const b of caps)for(const t of Object.keys(bleed)){
 const c={wiring:w,neckCap:n,bridgeCap:b,bleed:t};
 if(w==='50s'&&t!=='none'){assert.throws(()=>guidePath(c));continue}
 const path=guidePath({...c,order:'PRIVATE',serial:'PRIVATE',model:'PRIVATE'});
 assert(!path.includes('PRIVATE'));
 assert.deepEqual(decode(new URL(path,'https://test.invalid').searchParams),c);
 assert.equal(paths.has(path),false);paths.add(path);
 const {circuit,guide}=createGraph(c);
 const visual=appearance(circuit);
 assert.equal(visual.topology.bleeds.length,t==='none'?0:2);
 assert.equal(visual.topology.capLeads.length,2);
 for(const [i,id] of ['neckCap','bridgeCap'].entries()){
  assert.equal(visual.capacitors[id].markings[0],c[id]+' µF');
  assert.equal(visual.topology.capLeads[i].ends.length,2);
  assert(circuit.components.find(x=>x.id===id).value.includes(c[id]));
  for(const end of visual.topology.capLeads[i].ends)assert(guide.connections.some(edge=>edge.id===end.edgeId));
 }
 const print=await diagram(c);
 assert.equal(print.guideURL,path);
 assert.deepEqual([...print.svg.matchAll(/data-wire="([^"]+)"/g)].map(x=>x[1]).sort(),guide.connections.map(e=>e.id).sort());
 for(const e of guide.connections){
  assert(e.fromLabel&&e.toLabel&&e.method);
  assert.match(focusFor(e),/^(all|pot[0-3]|cap[01])$/);
 }
 edges+=guide.connections.length;
 for(const target of [print.article,print.generator]){
  const g=JSON.parse(new URL(target,'https://test.invalid').searchParams.get('g'));
  for(const [key,val] of Object.entries(c))assert.equal(g[key],val);
 }
}
assert.equal(paths.size,225);
for(const path of ['v=2&w=60s&n=0.022&b=0.022&t=none','v=1&w=modern&n=0.022&t=cap','v=1&w=50s&n=0.022&b=0.022&t=prs','v=1&w=modern&n=0.222&b=0.022&t=none','v=1&w=constructor&n=0.022&b=0.022&t=none',...[...paths].slice(0,1).flatMap(x=>['&w=modern','&order=any','&v=1'].map(s=>x.split('?')[1]+s))])
 assert.throws(()=>decode(new URLSearchParams(path)));
for(const path of [referenceFor('Ω'),referenceFor('µF'),referenceFor('unknown'),[...paths][0]]){
 assert(fs.existsSync('static'+path.split('?')[0]+'index.html'));
 const code=matrix(path);assert(code.size>28&&code.ink.startsWith('M4 4'));
}
console.log('PASS',paths.size,'exact circuit / QR routes,',edges,'connection mappings, physical 3D topology, printable diagrams and invalid references');
const id='FIXTURE',unit=(n)=>({id:String(n),canonical:String(100+n),component_id:'unit',kind:'cap',nominal:'100',identity:{},quality:'accepted'});
const units=[unit(1),unit(2),unit(3),unit(4),{...unit(5),linked:true},{...unit(6),reserved:true}];
assert.equal(matchSets(units,4,400).sets.length,1);assert.equal(matchSets(units,2,100).sets.length,2);
assert.equal(matchSets(units,4,100).sets.length,0);
const checks=Object.fromEntries(Object.keys(tests).map(x=>[x,'pass']));
const good={kind:'test',serial:'A',order:id,line:1,slot:1,pass:true,checks,circuit:{wiring:'modern'}};
const bad={...good,pass:false,checks:{...checks,spec:'fail'}};
assert(!passing({...bad,pass:true}));assert(!passing({...good,checks:{}}));
const second={...good,slot:2,serial:'B'};
const link={order:id,line:1,slot:2,kind:'link',proof:{component:'P',members:[{unit:'1'},{unit:'2'}]}};
const plan=records=>coverage({reference:id,lines:[{line:1,type:'kit',family:'les-paul',quantity:2,circuit:{wiring:'modern'},parts:['P']},
 {line:2,type:'component',component:'C',quantity:1},{line:3,type:'other',quantity:1}],records});
assert.equal(plan([]).missing,2);assert(!plan([good,link]).available);
assert(!plan([bad,good,second]).available);assert(!plan([second,bad]).available);
const ready=plan([good,bad,second,link]);assert(ready.available);
assert.equal(ready.list[0].links.length,0);assert.equal(ready.list[1].count,2);assert.equal(ready.other,1);assert.equal(ready.unlinked,1);
for(const wrong of [{...good,slot:3},{...good,order:'other'},{...good,circuit:{wiring:'50s'}},{...link,slot:0},link,{...second,serial:'A'}])
 assert.throws(()=>plan([wrong,link,good,second]));
console.log('PASS matching, multi-harness coverage, retests, linkage isolation, duplicate bags and changed specifications');
