import assert from 'node:assert/strict';
import fs from 'node:fs';
import {trials} from '../../static/grimoire/trials.mjs';
import {trails} from '../../static/grimoire/trails.mjs';
import {scan,matching,marking,labState} from '../../static/grimoire/numbers.mjs';
import {diagrams} from './experiments.mjs';
import {readCircuitState,applyCircuitAnalysis} from '../../static/electronics/state/circuit-state.mjs';
import {makeCircuit} from '../../static/wiring-generator/model.mjs';
import {readGeneratorURL} from '../../static/wiring-generator/session.mjs';
import {circuitResponse} from '../../static/electronics/response/circuit.mjs';
import {frequencyResponse} from '../../static/electronics/response/engine.mjs';
const origin='https://apparitioninstruments.co.uk',read=p=>fs.readFileSync('static/'+p,'utf8');
const data=JSON.parse(read('luthier-hub/knowledge.json')),home=read('grimoire/index.html'),map=read('sitemap.xml');
assert.equal(data.guides.length,34);
for(const a of data.guides){
 const url=new URL(a.canonical),html=read(url.pathname.slice(1)+'index.html');
 assert.equal(url.origin,origin);assert(home.includes('href="'+url.pathname+'"'));assert.equal(map.split('<loc>'+a.canonical+'</loc>').length,2,a.id);
 assert(html.includes('rel="canonical" href="'+a.canonical+'"'),a.id);
 assert.equal((html.match(/<h1\b/g)||[]).length,1,a.id);
 assert.equal((html.match(/data-reading="/g)||[]).length,1);
 assert(!html.includes('href="undefined"'));
 for(const schema of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g))JSON.parse(schema[1]);
}
assert.equal(trails.length,7);
for(const path of trails)for(const step of path.steps)assert(data.guides.some(a=>a.id===step.id&&a.canonical===origin+step.url));
const links=new Set();
for(const [key,v] of Object.entries(trials))for(let pos=1;pos<=10;pos++)for(const side of [0,1]){
 const {state,url}=labState(v,side,pos),link=new URL(url,origin);links.add(url);
 const saved=readCircuitState(link.search).state;assert(saved);
 assert.equal(saved.configuration.wiring,'modern');assert.equal(saved.configuration.position,'neck');
 const graph=makeCircuit(saved.configuration);applyCircuitAnalysis(graph,saved);
 const report=circuitResponse(graph,181);
 assert(report.supported);
 assert.deepEqual(report.state,state,key);
 assert.deepEqual(report.points,frequencyResponse(state,181));
}
assert(links.size>=50);
for(const d of diagrams){
 assert.equal(readGeneratorURL(new URL(d.url,origin).search).state.wiring,d.id);
 assert.deepEqual(d.lugs,({'50s':[2,1,2],'60s':[3,1,2],modern:[3,2,1]})[d.id]);
}
assert.equal(scan('22 nF'),scan('.022 µF'));assert.equal(scan('0.022μF'),scan('223J'));
assert.equal(scan('0.047uF'),scan('47 nf'));assert.equal(scan('500 kΩ'),scan('500k'));
assert.equal(marking('223J').pf,22000);assert.equal(marking(' 473k ').tol,10);
assert.equal(marking('181').tol,undefined);assert.equal(marking('102M').pf,1000);
for(const bad of ['225P','1175','1e2','019','222H','999','<svg>',''])assert.throws(()=>marking(bad));
for(const bad of ['','0','-7','1.2.3','0.0000001','nan','1e20'])assert.throws(()=>matching('22','5','2',['22',bad]));
const test=values=>matching('22','5','2',values);
assert.throws(()=>test(['22']));assert.throws(()=>test(['1','2','3']));
assert.equal(test(['21.4','21.7']).percent.toFixed(3),'1.402');
assert(test(['22','22.44']).within);assert(!test(['22','22.440001']).within);
assert.deepEqual(test(['23.1','20.9','23.100001','20.899999']).inside,[true,true,false,false]);
assert(!test(['22.1','22.2','22','22.44001']).within);
console.log('PASS index, trails, 80 full response and Forge states, 3 wiring handoffs and exact numerical boundaries');
