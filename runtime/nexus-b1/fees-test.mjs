import assert from 'node:assert/strict';
import {advertising} from './fees.mjs';
const ref='11-11111-11111';
const item={orderId:ref,feeType:'AdFee',bookingEntry:'DEBIT',amount:{currency:'GBP',value:'0.24'},billingTransactionId:'debit'};
const read=rows=>async({offset,filter})=>{
 assert.equal(filter,'orderId:{11-11111-11111}');
 return {total:rows.length,offset,next:rows.length>offset+100,billingActivities:rows.slice(offset,offset+100)};
};
assert.equal((await advertising(ref,read([]))).minor,null);
assert.equal((await advertising(ref,read([item]))).minor,24);
assert.equal((await advertising(ref,read([{...item,amount:{currency:'GBP',value:'0.00'}}]))).minor,0);
const credit={...item,bookingEntry:'CREDIT',billingTransactionId:'credit'};
const pages=[item,...Array.from({length:99},(_,i)=>({...item,billingTransactionId:String(i),feeType:'Other'})),credit];
assert.equal((await advertising(ref,read(pages))).minor,0);
for(const rows of [[credit],[item,item],[{...item,orderId:'12-11111-11111'}],[{...item,amount:{currency:'USD',value:'1.00'}}]])
 await assert.rejects(advertising(ref,read(rows)));
await assert.rejects(advertising(ref,async()=>{throw Error('provider failure')}));
await assert.rejects(advertising(ref,async p=>({...await read(pages)(p),next:null})));
console.log('B2 exact billing identity, pagination, missing, zero, duplicate, debit/credit and failure fixtures passed. Provider access not exercised.');
