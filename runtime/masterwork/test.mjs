import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {diagram,tests,qcCard,harnessCard} from '../../static/admin/artificer/paper.mjs';
import {matchSets,scaled} from '../../static/admin/artificer/matching.mjs';
import {aggregate} from './promotions.mjs';
import {prepare} from './import.mjs';
assert.equal(scaled('1.2300000000'),1230000000n);
for(const bad of ['.','12.','1.2.3','2e7','-1','1.0000000002'])assert.throws(()=>scaled(bad));
const sample=['22001','22000','22000','22010','22400','22402','46999','47000'].map((canonical,i)=>({
 id:'unit-'+i,component_id:'cap',identity:{manufacturer:'CDE',specs:{}},kind:'capacitance',nominal:'22000',canonical,quality:'accepted'}));
const group=matchSets(sample,2,10);
assert.equal(group.sets.length,4);assert.equal(new Set(group.sets.flat().map(x=>x.id)).size,8);
assert.equal(matchSets(sample,4,10).sets.length,1);
assert.equal(matchSets(sample,2,0).best[0].canonical,'22000');
for(const extra of [{reserved:true},{linked:true},{setId:'other'},{quality:'rejected'},{component_id:'other'},{nominal:'22001'},{identity:{manufacturer:'other'}}]){
 assert.equal(matchSets([sample[1],{...sample[2],...extra}],2,10).best.length,0);
}
assert.equal(matchSets([sample[1],{...sample[2],canonical:'22220'}],2,100).sets.length,1);
assert.equal(matchSets([sample[1],{...sample[2],canonical:'22220.000000001'}],2,100).sets.length,0);
assert.equal(Object.keys(tests).length,8);
assert.throws(()=>harnessCard({pass:false}));assert.throws(()=>qcCard({members:[{qc:'outside'}]}));
const c={neckCap:'0.022',bridgeCap:'0.047',bleed:'none'};
let cases=0;
for(const wiring of ['50s','60s','modern'])for(const bleed of ['none','duncan','prs','cap']){
 const run=diagram({...c,wiring,bleed});
 if(wiring==='50s'&&bleed!=='none'){await assert.rejects(run);continue}
 const r=await run;
 assert(r.svg.includes('les-paul:'+wiring+':hardware'));
 assert.equal(r.guide.connections.length,r.guide.groups.reduce((n,g)=>n+g.connections.length,0));
 for(const url of [r.generator,r.guideURL]){
  const x=JSON.parse(new URL(url,'https://fixture.test').searchParams.get('g'));
  assert.equal(x.bridgeCap,c.bridgeCap);assert.equal(x.wiring,wiring);assert.equal(x.bleed,bleed);
 }
 cases++;
}
assert.equal(cases,9);
await assert.rejects(diagram({...c,neckCap:'0.023',wiring:'50s'}));
for(const f of ['orders/app.mjs','quartermaster/workshop.mjs']){
 assert(readFileSync('static/admin/'+f,'utf8').includes('#order-and-harness'));
}
const d='2026-11-04',r={date:d,promoted_listings_currency:'GBP',promoted_listings_impressions:110,promoted_listings_clicks:5,promoted_listings_ad_fees:1.12,promoted_listings_sale_amount:12.90,promoted_listings_sales:2};
assert(prepare([r],d,d).includes("('2026-11-04',110,5,112,1290,2)"));
for(const rows of [[r,r],[{...r,promoted_listings_currency:'USD'}],[{...r,promoted_listings_clicks:null}],[{...r,promoted_listings_ad_fees:0.011}],[]])assert.throws(()=>prepare(rows,d,d));
assert.throws(()=>prepare([r],d,'2026-11-05'));
assert.equal(aggregate([],{from:d,to:d}),null);
console.log('PASS matching, eligibility, nine circuit families, document routing, GBP and campaign coverage');
