import assert from 'node:assert/strict';
import {scope,reconcile,inspectCosts,financeURL} from '../../static/admin/omniscience/scope.mjs';
import {commercialSummary} from '../../static/admin/omniscience/commercial-summary.mjs';
import {sales} from '../../static/admin/herald/model.mjs';
import {coverage,health,packingRows,recipes,supervision} from '../../static/admin/operations.mjs';
import {collectPages} from '../../static/admin/ironclad/stock-read.mjs';
import {financeRepository} from '../../static/admin/omniscience/watchtower-repository.mjs';
const range={from:'2026-03-25',to:'2026-03-31'};
const a={orderId:'a',reference:'A',currency:'GBP',day:range.to,channel:'EBAY',total:1000,refund:80,classifiedTest:false,archived:false,
 kind:'complete',contribution:120,acquisition:400,estimatedCost:false,evidenceVersion:'1'.repeat(64),items:[{sku:'X',lineTotal:1000,quantity:2}]};
const records=[a,{...a,orderId:'b',kind:'estimated',contribution:-22,estimatedCost:true,advertisingEvidence:{calculationPolicy:'provisional'}},
 {...a,orderId:'c',kind:'partial',acquisition:null,partial:600,channel:'OTHER'},
 {...a,orderId:'d',kind:'review',advertisingEvidence:{calculationPolicy:'hold'}},
 {...a,orderId:'e',classifiedTest:true,archived:true},{...a,orderId:'f',archived:true},
 {...a,orderId:'g',currency:'EUR',kind:'estimated',contribution:0}];
const payload={version:1,scopeRevision:'f'.repeat(64),records};
const view=scope(records,range),gb=view.groups.find(g=>g.currency==='GBP'),herald=sales(payload,range);
assert.deepEqual([gb.ledger,gb.orders,gb.gross,gb.net,gb.completeMinor,gb.estimatedMinor,gb.unresolved,gb.excluded,gb.missing,gb.provisional,gb.held],[6,4,4000,3680,120,-22,2,2,1,1,1]);
assert.deepEqual([herald.n,herald.net,herald.other,herald.excluded,herald.contribution,herald.estimated,herald.unresolved],[4,3680,1,2,120,1,2]);
assert.equal(herald.channels.OTHER.n,1);
assert.equal(herald.products.find(g=>g.channel==='EBAY').estimated,-22);
assert.equal(scope([],range).groups.length,0);
assert.equal(herald.channels.EBAY.net,2760);
const held=[{...a,advertisingEvidence:{calculationPolicy:'hold'}}];
assert.equal(commercialSummary(held,range).products[0].completeCount,0);
assert.equal(sales({...payload,records:held},range).covered,0);
const solo=scope([a],range);
const ledger={orderCount:1,totals:[{currency:'GBP',orders:1,buyerPaid:1000,actualRefund:80}]};
const group={orders:1,currency:'GBP',estimated:0,estimatedMinor:null,complete:1,completeMinor:120,acquisitionKnown:1,acquisitionEstimated:0,review:0,unknown:0,partial:0,unavailable:0};
assert.equal(reconcile(solo,ledger,[group]),solo);
for(const change of [{completeMinor:121},{orders:2},{unknown:1},{acquisitionEstimated:1}])assert.throws(()=>reconcile(solo,ledger,[{...group,...change}]));
assert.throws(()=>reconcile(solo,{...ledger,totals:[{...ledger.totals[0],actualRefund:0}]},[group]));
const big=Array.from({length:500},(_,i)=>({...a,orderId:'row'+i}));
assert.equal(scope(big,range).groups[0].net,460000);
for(const list of [[...big,a],[a,a],[{...a,day:'2026-03-32'}],[{...a,classifiedTest:null}],[{...a,refund:1.25}],[{...a,contribution:null}],[{...a,kind:'other'}]])assert.throws(()=>scope(list,range));
assert.equal(financeURL(range),'/admin/omniscience/?from=2026-03-25&to=2026-03-31');
const detail={...a,calculation:{cogsMinor:400,feesMinor:55,fulfilmentCosts:{packaging:0,shipping:null},unknown:['shipping'],provisional:['Acquisition 0','Acquisition 1','Tax unreviewed'],conflicts:[]}};
const checked=inspectCosts(solo.rows[0],{version:1,records:[detail]});
assert.deepEqual(checked.missing,['Postage']);assert.deepEqual(checked.provisional,['Component costs','Tax review']);
assert.deepEqual(checked.costs.slice(1,3),[['Packaging',0],['Postage',null]]);
for(const change of [{archived:true},{classifiedTest:true},{orderId:'x'},{evidenceVersion:'2'.repeat(64)},{total:999},{calculation:null}])
 assert.throws(()=>inspectCosts(solo.rows[0],{version:1,records:[{...detail,...change}]}));
let calls=0;
const repo=financeRepository({auth:{accessToken:async()=>'mock'},config:{url:'https://fixture.test',publishableKey:'fixture'},request:async()=>{
 calls++;return new Response(JSON.stringify({...payload,groups:[],page:{rows:[]},records:big}),{headers:{'Content-Type':'application/json'}});
}});
const signal=new AbortController().signal;
const result=await Promise.all([repo.period(range,signal),repo.period(range,signal)]);
assert.equal(calls,1);assert.equal(result[0].scope.groups[0].orders,500);
console.log('PASS commercial reconciliation, refunds, archive and test overlap, currencies, fee holds, 500 orders, changed evidence');
const stock=(id,category,n,k=n,h=0)=>({component_id:id,category,physical:n,revision:1,covered:n,known_units:k,reconciliation:false,available:n-h,
 pool:{units:n,costedUnits:k,onHand:n,balanceDelta:0,reservationIntegrity:'consistent',available:n-h}});
const rows=[stock('c','capacitors',30,30,5),stock('r','resistors',20,18,2),stock('o','treble-bleeds',10,3),
 {component_id:'new',physical:2,revision:null},{component_id:'old',physical:100,revision:null}];
const r=coverage(rows,{inactive:['old']});
assert.deepEqual([r.untracked,r.missing,r.gaps.length,r.review],[2,9,2,0]);
assert.throws(()=>coverage(rows,{}));assert.throws(()=>coverage([...rows,rows[0]],{inactive:[]}));
assert.equal(coverage([{...rows[0],available:30}],{inactive:[]}).review,1);
const foundry={components:rows.slice(0,3).map(x=>({id:x.component_id,category:x.category,available:x.available,name:x.component_id})),
 recipes:[{output:'o',capacitor:'c',resistor:'r'}]};
const x=recipes(rows,foundry)[0];assert.deepEqual([x.capacity,x.finished,x.gap,x.unpriced],[18,10,7,true]);
assert.equal(recipes(rows,{...foundry,recipes:[{output:'o',capacitor:'c',resistor:null}]})[0].capacity,25);
assert.equal(recipes(rows.slice(1),foundry)[0].capacity,null);
assert.equal(recipes(rows.map(t=>({...t,available:t.physical})),foundry)[0].capacity,null);
await assert.rejects(collectPages(()=>big.slice(0,50),'orderId'));
const q={schema:1,has_more:false,rows:[{id:'a',reference:'A',stage:'packed',postage_recorded:false}]};
assert.match(packingRows(q,{awaiting:0,packed:1,packing:0})[0].label,/check postage/);
assert.throws(()=>packingRows(q,{awaiting:1,packed:0,packing:0}));
assert.throws(()=>health({market:0}));assert.throws(()=>supervision({jobs:[]}));
console.log('PASS active stock, untracked counts, gaps, held parts, single and shared inputs, pagination, stale stock and queue disagreement');
import {buildTrace} from '../../static/admin/ironclad/trace.mjs';
const builtAt='2026-04-01T09:10:00.234583Z',out={id:'model',before:0,after:5},build={output:out,quantity:5,builtAt};
const match={component_id:'model',kind:'manufacture_output',previous:0,resulting:5,delta:5,created_at:builtAt};
const change={component_id:'model',kind:'upstream',previous:5,resulting:2,delta:-3,created_at:'2026-04-01T09:12:00Z'};
assert.equal(buildTrace(build,[change,match]).after,change);
assert.equal(buildTrace(build,[{...change,created_at:'2026-04-02T09:12:00Z'},match]).after,null);
assert.equal(buildTrace(build,[{...change,kind:'sale'},match]).after,null);
assert.equal(buildTrace(build,[{...match,created_at:'2026-04-01T09:10:00.234584Z'}]),null);
assert.equal(buildTrace(build,[match,match]),null);
assert.equal(buildTrace({...build,historical:true},[match]),null);
assert.equal(recipes(rows,foundry,['c'])[0].capacity,null);
console.log('PASS exact build identity, inactive inputs, ambiguous and out-of-window stock changes');
