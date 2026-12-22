import assert from 'node:assert/strict';
import {createAdminOrderRepository} from '../../static/backend/order-data.mjs';
import {createRefreshControl,readWorkspace} from '../../static/admin/orders/refresh.mjs';
import {historyOrderIds,loadHistory} from '../../static/admin/orders/history.mjs';
import {historicalCompletionEligible} from '../../static/admin/orders/fulfilment-table.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const day='2026-12-21T12:00:00Z';
const row=n=>({id:id(n),reference:'AI-'+n,created_at:day,updated_at:day,customer:{name:'Fixture customer'},delivery:{line1:'Fixture address'},items:[{productId:'cap',quantity:1,sku:'CAP',lineTotal:100}],status:'ready_to_dispatch',payment_status:n===2?'partially_refunded':'paid',refunded_pence:n===2?50:0,latest_refund_at:n===2?day:null,sales_channel:'EBAY',external_reference:'fixture-'+n,order_date:'2026-12-21',paid_at:day,fulfillment_applied_at:day,subtotal_pence:100,delivery_pence:399,total_pence:499,delivery_service:{id:'locker',name:'Locker delivery',price:399}});
const data={orders:Array.from({length:205},(_,i)=>row(i+1)),partial_refund_reviews:[{id:id(999),order_id:id(2),refunded_pence:50,refund_at:day}],order_email_deliveries:[
 {id:id(701),order_id:id(1),state:'pending',automatic_delivery_eligible:true,created_at:day,kind:'dispatched'},
 {id:id(702),order_id:id(2),state:'sent',created_at:'2026-12-21T12:00:00.000010Z',kind:'dispatched'},
 {id:id(703),order_id:id(2),state:'sent',created_at:'2026-12-21T12:00:00.000011Z',kind:'dispatched'}]};
const calls=[];
const repo=createAdminOrderRepository({async send(table,{query,method}){
 assert.equal(method,undefined);calls.push({table,query});
 const q=new URLSearchParams(query);let a=data[table].filter(r=>{
  const filter=q.get('id'),scope=q.get('order_id'),state=q.get('state');
  return (!filter||filter.startsWith('eq.')&&r.id===filter.slice(3)||filter.startsWith('gt.')&&r.id>filter.slice(3))&&(!scope||r.order_id===scope.slice(3))&&(!state||['pending','claimed'].includes(r.state));
 }).sort((x,y)=>x.id.localeCompare(y.id)).slice(0,+(q.get('limit')||100));
 if(q.get('select')!=='*')a=a.map(x=>Object.fromEntries(q.get('select').split(',').filter(k=>Object.hasOwn(x,k)).map(k=>[k,x[k]])));
 return Response.json(a);
}});
const all=await repo.list();
assert.equal(all.length,205);
assert.equal(calls.filter(c=>c.table==='orders').length,3);
assert(calls.filter(c=>c.table==='orders').every(c=>!c.query.includes('select=*')));
assert.equal(all.find(r=>r.id===id(2)).partialRefundAcknowledged,true);
assert.equal(historicalCompletionEligible(all.find(r=>r.id===id(1))),false);
assert.equal(historicalCompletionEligible(all.find(r=>r.id===id(3))),true);
assert(all.every(r=>r.delivery.line1===undefined));
calls.length=0;const one=await repo.get(id(2));
assert.equal(one.delivery.line1,'Fixture address');assert.equal(one.deliveryService.id,'locker');assert.equal(one.partialRefundAcknowledged,true);
assert.equal(one.emailDeliveries[0].id,id(703));assert.equal(calls.length,3);
assert(calls.every(c=>c.query.includes('eq.'+id(2))));
calls.length=0;assert.equal(await repo.get(id(900)),null);assert.equal(calls.length,1);
calls.length=0;await assert.rejects(()=>repo.get('invalid&select=*'));assert.equal(calls.length,0);
// Malformed paging or mismatched server identities must not appear as complete records.
await assert.rejects(()=>createAdminOrderRepository({send:async()=>Response.json([row(1),row(1)])}).list(),/identity/);
await assert.rejects(()=>createAdminOrderRepository({send:async()=>Response.json([row(1)])}).get(id(2)),/identity/);
let reads=[];const stub={get:async()=>{reads.push('get');return one},list:async()=>{reads.push('list');return all},aftercare:async()=>{reads.push('care');return []}};
const archive=async()=>{reads.push('archive');return []},tests=async()=>{reads.push('tests');return []};
for(const [scope,expected] of [[{creating:true},[]],[{aftercareView:true},['care']],[{detailId:id(2)},['get','care','archive','tests']],[{},['list','archive','tests']]]){
 reads=[];await readWorkspace({repository:stub,archive,tests,...scope});assert.deepEqual(reads,expected);
}
let now=0,runs=[],blocked=false,resolve=[];
const control=createRefreshControl({clock:()=>now,blocked:()=>blocked,run:({automatic})=>{runs.push(automatic);return new Promise(ok=>resolve.push(ok))}});
let first=control.explicit();let duplicate=control.automatic();await Promise.resolve();
assert.deepEqual(runs,[false]);resolve.shift()(true);await Promise.all([first,duplicate]);
now=200;await control.automatic();assert.equal(runs.length,1);
now=1500;blocked=true;await control.automatic();assert.equal(runs.length,1);
blocked=false;let passive=control.automatic();await Promise.resolve();let fresh=control.explicit();await Promise.resolve();assert.deepEqual(runs,[false,true,false]);resolve.shift()(false);resolve.shift()(true);await Promise.all([passive,fresh]);control.close();await control.explicit();assert.equal(runs.length,3);
const records=Array.from({length:125},(_,i)=>({...one,id:id(i+1),channel:i<65?'DIRECT':'EBAY',orderDate:i<65?'2026-12-19':'2026-12-21'}));
assert.equal(historyOrderIds(records,{from:'2026-12-20',channel:'EBAY'}).length,60);
assert.throws(()=>historyOrderIds(records,{from:'2026-12-21',to:'2026-12-20'}));
const wanted=historyOrderIds(records,{});let batches=[];
const res=await loadHistory(wanted,{batch:async ids=>{batches.push(ids);return {records:ids.slice(0,ids.length>10?10:ids.length).map(orderId=>({orderId})),bytes:10,complete:ids.length<=10}}});
assert.equal(res.saved.size,125);assert.equal(res.checked,125);assert(res.complete);assert(batches.every(x=>x.length<=50));
const missing=await loadHistory([id(1),id(2)],{batch:async ids=>({records:[],complete:true})});assert.equal(missing.checked,2);assert.equal(missing.saved.size,0);assert.equal(missing.complete,true);
const huge=await loadHistory([id(1)],{batch:async()=>({records:[],complete:false})});assert.equal(huge.oversized,1);assert(!huge.complete);
let current=true;const cancelled=await loadHistory(wanted,{batch:async()=>{current=false;return {records:[],complete:false}}},{current:()=>current});assert.equal(cancelled.checked,0);
console.log('PASS scoped reads, 205-order pagination, exact refund/notification guards, workspace isolation, refresh coalescing, historical report scope and truncation');
