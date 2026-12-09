import assert from 'node:assert/strict';
import {createSummaryLoader,summaryState} from './summary-loader.mjs';
let batches=[],rows=[],status=[],disposals=0;
const loader=createSummaryLoader({read:()=>({batch:async ids=>{batches.push(ids);return {records:ids.map(orderId=>({orderId})),complete:true};},dispose:()=>disposals++}),
 onRows:ids=>rows.push(...ids),onStatus:s=>status.push(s)});
const ids=Array.from({length:117},(_,i)=>String(i));
await loader.load(ids);await loader.load(ids);
assert.deepEqual(batches.map(x=>x.length),[50,50,17]);assert.deepEqual(rows,ids);
assert.equal(disposals,1);
assert.equal(summaryState({status:'Needs review',calculation:{status:'incomplete'}}),'Incomplete');
assert.equal(summaryState({status:'Needs review',calculation:{status:'unreconciled'}}),'Requires attention');
assert.equal(summaryState(null),'Not recorded');
loader.dispose();
console.log('Summary batching, stable scope, evidence states and cleanup passed.');
