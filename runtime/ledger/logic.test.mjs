import assert from 'node:assert/strict';
import {collectPages,classifyStock,costSnapshot,estimateLink,receiptCost,dispatchEvidence,unusedSource} from './logic.mjs';
const stock={component_id:'cap',revision:1,physical:30,covered:30,known_units:4,reconciliation:false,available:30,
 pool:{reservationIntegrity:'consistent',balanceDelta:0,units:30,costedUnits:4,onHand:30,available:30}};
const line={component_id:'cap',id:'test',quantity:12,received:2,merchandise_minor:119,allocation_minor:3};
const b={component_id:'cap',id:'stock',origin:'adjustment',quantity:26,remaining:26,cost_minor:null,measured:0};
assert.deepEqual(estimateLink(stock,[b],line),{max:10,left:16});
assert.equal(receiptCost(line,10),102);
for(const q of [0,-1,1.25,11,Infinity,'1'])assert.equal(receiptCost(line,q),null);
for(let n=1;n<125;n++){
 const p={...line,quantity:n,received:0,merchandise_minor:211,allocation_minor:11};
 let cost=0;
 for(let i=0;i<n;i++)cost+=receiptCost({...p,received:i},1);
 assert.equal(cost,222);
}
for(const change of [{cost_minor:0},{measured:1},{receipt_ref:'other'},{purchase_ref:'other'},{remaining:20},{origin:'receipt'},{component_id:'different'}]){
 assert(!unusedSource({...b,...change},'cap'));assert.equal(estimateLink(stock,[{...b,...change}],line),null);
}
for(const change of [{physical:-1},{revision:null},{revision:undefined},{covered:25},{known_units:31},{known_units:null},{available:29},{pool:null},{reconciliation:true}]){
 assert.equal(estimateLink({...stock,...change},[b],line),null);
}
const held={...stock,available:28,pool:{...stock.pool,available:28}};
assert(classifyStock(held).held);assert.equal(estimateLink(held,[b],line),null);
const summary=costSnapshot([stock,{physical:99,revision:null},{...stock,reconciliation:true},{...stock,physical:0,revision:null}]);
assert.deepEqual([summary.units,summary.costed,summary.missing,summary.untracked,summary.review],[30,4,26,99,1]);
const rows=Array.from({length:100},(_,i)=>({id:'id-'+i}));
assert.deepEqual(await collectPages(({offset,limit})=>rows.slice(offset,offset+limit),'id'),rows);
await assert.rejects(collectPages(()=>rows.slice(0,50),'id'),/changed/);
await assert.rejects(collectPages(()=>null,'id'),/Incomplete/);
const controller=new AbortController();controller.abort();
await assert.rejects(collectPages(()=>[],'id',controller.signal));
const now=Date.now(),at=new Date(now).toISOString();
const check=(examined,confirmed,held,t=at)=>dispatchEvidence([{at:t,action:'nexus-outbound',data:{operation:'Dispatch',examined,confirmed,held}}],now)[0];
assert.equal(check(0,0,0).text,'No shipment examined');
assert.equal(check(1,1,0).text,'Tracking matched on eBay');
assert.equal(check(2,1,1).text,'Check before retrying');
for(const args of [[1,2,0],[1,0,0],[4,4,0],[1,null,1],[2,1,1,'bad'],[0,-1,1]])assert(!check(...args).valid);
assert(!check(1,1,0,new Date(now-1200000).toISOString()).fresh);
assert.deepEqual(dispatchEvidence([]),[]);
console.log('PASS coverage isolation, stale and held sources, paging, penny conservation and dispatch receipt integrity');
