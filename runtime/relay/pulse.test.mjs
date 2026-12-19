import assert from 'node:assert/strict';
import {evidencePulse,orderConcern,mappedUnits} from './pulse.mjs';
const t=Date.now(),at=new Date(t).toISOString();
const a={key:'offer 1',expected:5,available:5},b={key:'offer 2',expected:2,available:2};
const observation={operation:'Listing stock',examined:2,confirmed:0,aligned:2,held:0,readings:[a,b]};
const compare=(data={},timestamp=at)=>evidencePulse({connected:true,activity:[{action:'nexus-outbound',at:timestamp,data:{...observation,...data}}]},t).stock;
assert.equal(compare().clear,true);
for(const data of [{readings:[a,a]},{readings:[a,null]},{examined:1},{readings:[a]},{readings:[]},{reasons:{pending:1}},
 {readings:[a,{...b,expected:0}]},{readings:[a,{...b,available:-1}]},{held:1,aligned:1},{examined:'2'},{confirmed:null}]){
 assert.equal(compare(data).clear,false);
}
for(const ts of [null,'bad',new Date(t+61000).toISOString(),new Date(t-1200000).toISOString()])assert.equal(compare({},ts).clear,false);
const history=[{action:'fulfilment-check',at,data:{checked:1,updated:1,held:0}},{action:'autonomy-finance-reconciliation',at,data:{applied:1,deferred:0,review:0,examined:1,stopped:false}}];
const view={connected:true,activity:history,issueCount:0,issues:[]};
assert(evidencePulse(view,t).watch.clear&&evidencePulse(view,t).finance.clear);
assert(!evidencePulse({...view,issues:[{kind:'fulfilment'}]},t).watch.clear);
assert(!evidencePulse({...view,issueCount:120},t).watch.clear);
history[1].data.stopped=true;history[0].data.held=1;
assert(!evidencePulse(view,t).watch.clear&&!evidencePulse(view,t).finance.clear);
assert.match(mappedUnits({qty:3,mapping:{units:2,sku:'pair'}}),/^6 × pair/);
assert.equal(orderConcern({commercial:{mode:'historical'}}),'history');
assert.equal(orderConcern({fulfilment:'FULFILLED',local:{status:'pending'}}),'conflict');
assert.equal(orderConcern({fulfilment:'FULFILLED',local:{status:'completed'}}),'');
console.log('PASS Freshness, incomplete coverage, distinct listings, reconciliation and physical unit counts');
