import assert from 'node:assert/strict';
import {inspect,receipt} from './watch.mjs';
const now=Date.parse('2026-06-28T00:06:02Z'),from=now-604800000;
const price=value=>({currency:'GBP',value});
const sale={orderId:'00-00000-00001',orderPaymentStatus:'PAID',orderFulfillmentStatus:'FULFILLED',legacyOrderId:'legacy1',
 creationDate:new Date(now-86400000).toISOString(),buyer:{username:'excluded'},paymentSummary:{refunds:[]},
 cancelStatus:{cancelState:'NONE_REQUESTED',cancelRequests:[]},
 pricingSummary:{total:price('12.00'),deliveryCost:price('1.00')},
 lineItems:[{lineItemId:'l',legacyItemId:'999999',sku:'PAIR',legacyVariationId:'123',quantity:2,lineItemFulfillmentStatus:'FULFILLED',
 lineItemCost:price('12.00'),discountedLineItemCost:price('11.00')}]};
const local={external_reference:sale.orderId,id:'local',status:'pending',payment_status:'paid',refunded_pence:0,total_pence:1200,delivery_pence:100};
const check=(o=sale,l=local,second=o)=>inspect({raw:[o],locals:l?[l]:[],from,now,exact:async refs=>{
 assert.deepEqual(refs,[sale.orderId]);return {orders:[second],total:1};
}});
const [ok]=await check();
assert.equal(ok.reason,'verified');assert.equal(ok.proof.lines[0].qty,2);assert.equal(ok.proof.total,1200);
assert(!JSON.stringify(ok).includes('excluded'));
let tested=0;
for(const change of [
 x=>x.orderPaymentStatus='PARTIALLY_REFUNDED',x=>x.orderFulfillmentStatus='IN_PROGRESS',x=>x.cancelStatus=null,
 x=>x.cancelStatus.cancelRequests=[{}],x=>x.cancelStatus.cancelState='CANCELED',x=>x.paymentSummary.refunds=[{}],
 x=>x.lineItems[0].refunds=[{}],x=>x.lineItems[0].quantity=0,x=>x.lineItems[0].quantity=1.5,x=>x.lineItems[0].quantity=100,
 x=>x.lineItems[0].lineItemFulfillmentStatus='NOT_STARTED',x=>delete x.lineItems[0].lineItemFulfillmentStatus,
 x=>x.lineItems[0].sku='',x=>x.lineItems[0].legacyVariationId='?',x=>x.lineItems[0].lineItemId=null,
 x=>x.lineItems[0].lineItemCost=price('0'),x=>x.lineItems[0].discountedLineItemCost=price('12.00'),
 x=>x.pricingSummary.total.currency='USD',x=>x.pricingSummary.deliveryCost=null,x=>x.pricingSummary.total=price('1200'),
 x=>x.creationDate=new Date(now+1).toISOString(),x=>x.creationDate=new Date(from-1).toISOString(),
 x=>x.lineItems.push(x.lineItems[0]),x=>x.lineItems=[],x=>delete x.creationDate]){
 const altered=structuredClone(sale);change(altered);
 assert.equal(receipt(altered,from,now),null,change.toString());
 assert.equal((await check(sale,local,altered))[0].reason,'conflict');tested++;
}
for(const change of [x=>x.lineItems[0].sku='OTHER',x=>x.lineItems[0].legacyItemId='1000000',x=>x.lineItems[0].quantity=1,
 x=>x.lineItems[0].legacyVariationId='124',x=>x.legacyOrderId='legacy2',x=>x.creationDate=new Date(now).toISOString()]){
 const altered=structuredClone(sale);change(altered);
 assert.equal((await check(sale,local,altered))[0].reason,'conflict');tested++;
}
for(const change of [{status:'ready_to_dispatch'},{total_pence:1300},{delivery_pence:0},{payment_status:'unpaid'},{refunded_pence:1}]){
 assert.equal((await check(sale,{...local,...change}))[0].reason,'conflict');tested++;
}
assert.deepEqual(await check(sale,{...local,status:'dispatched'}),[]);
assert.equal((await check(sale,null))[0].reason,'missing');
const open={...sale,orderFulfillmentStatus:'NOT_STARTED',lineItems:sale.lineItems.map(x=>({...x,lineItemFulfillmentStatus:'NOT_STARTED'}))};
assert.deepEqual(await check(open),[]);
assert.deepEqual(await check({...open,creationDate:new Date(now-599999).toISOString()},null),[]);
assert.equal((await check(open,null))[0].reason,'missing');
assert.equal((await check({...sale,orderPaymentStatus:'FULLY_REFUNDED'}))[0].reason,'payment');
assert.equal((await check(sale,{...local,external_reference:'legacy1'}))[0].reason,'identity');
assert.equal((await inspect({raw:[sale,sale],locals:[local],now,from}))[0].reason,'identity');
for(const body of [{},{orders:[]},{orders:[sale],next:'more'},{orders:[sale,sale]},{orders:[sale],total:3},{orders:[{...sale,orderId:'other'}]}]){
 await assert.rejects(inspect({raw:[sale],locals:[local],now,from,exact:async()=>body}),/Incomplete exact/);tested++;
}
const raw=Array.from({length:51},(_,i)=>({...sale,orderId:'00-11111-'+String(10000+i),legacyOrderId:'l'+i}));
const locals=raw.map((o,i)=>({...local,id:'local'+i,external_reference:o.orderId}));
await assert.rejects(inspect({raw,locals,now,from}),/capacity/);
const covered=new Set();
for(let i=0;i<5;i++){
 const t=now+i*300000;
 const rows=await inspect({raw:raw.slice(0,50),locals,from:t-604800000,now:t,exact:async refs=>{
  assert.equal(refs.length,10);for(const id of refs)covered.add(id);
  return {orders:raw.filter(o=>refs.includes(o.orderId))};
 }});
 assert.equal(rows.filter(x=>x.reason==='verified').length,10);
}
assert.equal(covered.size,50);
console.log('Fulfilment verification passed',tested,'adversarial variations, duplicate and legacy references, missing sales and 50-order rotation');
