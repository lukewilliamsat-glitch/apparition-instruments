import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {harness,history,pending,shortage,sharesStock} from './harness.mjs';

const web=await harness(process.argv[2]);
try{
 const {sql,counts}=web;
 // Provider fixture and both database RPCs go through the actual Edge handler.
 const action=async (action,data={})=>{
  const response=await fetch(web.url+'../../functions/v1/marketplace116',{method:'POST',
   headers:{Authorization:'Bearer isolated-admin-acceptance-token','Content-Type':'application/json'},
   body:JSON.stringify({action,...data,env:'production'})});
  assert.equal(response.status,200,action);
  return response.json();
 };
 const dates={from:new Date(Date.now()-8*864e5).toISOString(),to:new Date().toISOString()};
 const {rows}=await action('orders',dates);
 const pick=(row,stock='deduct')=>({
  ref:row.orderId,requestId:randomUUID(),stock,fingerprint:rows.find(x=>x.ref===row.orderId).commercial.fingerprint
 });
 const choices=[pick(shortage),pick(sharesStock),pick(pending),pick(history,'accounted')];
 const first=await action('importCommercial',{selection:choices});
 const states=first.results.map(x=>x.state);
 assert.deepEqual(states,['imported','failed','imported','imported']);
 assert.equal(first.results[1].code,'insufficient-stock');
 assert.equal((await counts()).stock,6);
 const pricing=(await sql("select o.total_pence, (f.document#>>'{discount,minor}')::int discount from public.orders o join public.fixture_finance f on f.order_id=o.id where external_reference=$1",pending.orderId))[0];
 assert.deepEqual(pricing,{total_pence:999,discount:100});
 const stored=await action('importReceipts');
 assert.equal(stored.results.length,choices.length);
 assert(stored.results.some(x=>x.code==='insufficient-stock'));
 assert.deepEqual(await action('importCommercial',{selection:choices}),first);
 assert.equal((await counts()).stock,6);

 const reselected=await action('importCommercial',{selection:[pick(history,'accounted')]});
 assert.equal(reselected.results[0].state,'existing');
 assert.equal((await counts()).stock,6);

 const retry=pick(sharesStock);
 await sql('update public.fixture_stock set on_hand=on_hand+3');
 assert.equal((await action('importCommercial',{selection:[retry]})).results[0].state,'imported');
 assert.equal((await counts()).stock,0);
 assert.equal((await counts()).financial,4);
 assert.equal((await sql('select count(*)::int n from marketplace116a.commercial_tickets where receipt is null'))[0].n,0);

 const commercialId=first.results[0].id;
 const retention=async (...args)=>(await sql('select public.marketplace116c_order_retention($1,$2,$3,$4) value',
  args[0],args[1]??null,args[2]??null,args[3]??null))[0].value;
 const snapshot=await counts();
 assert.equal((await retention('preview',commercialId)).deletable,false);
 await assert.rejects(retention('delete-test',commercialId),/specific owner approval/);
 await retention('archive',commercialId);
 await retention('archive',commercialId);
 assert.deepEqual(await retention('list'),[commercialId]);
 assert.deepEqual(await counts(),snapshot);
 assert.equal((await action('importCommercial',{selection:[pick(shortage)]})).results[0].state,'existing');
 await retention('restore',commercialId);
 assert.deepEqual(await retention('list'),[]);
 const approved=(await sql(`insert into public.orders(reference,sales_channel,items,customer,delivery,subtotal_pence,
  delivery_pence,total_pence,payment_status,status,refunded_pence,dispatch_details)
  values('FX-ATTESTED','DIRECT','[]','{}','{}',0,0,0,'unpaid','pending',0,'{}') returning id`))[0].id;
 await sql(`insert into marketplace116a.approved_test_deletions(order_id,owner_actor,approved_until,evidence_ref)
  select $1,auth.uid(),now()+interval '10 minutes','fixture/owner-approval'`,approved);
 const preview=await retention('preview',approved);
 assert.equal(preview.deletable,true);
 await assert.rejects(retention('delete-test',approved,'wrong',preview.basis),/order changed/);
 await sql('insert into dominion79.holds values($1)',approved);
 await assert.rejects(retention('delete-test',approved,'FX-ATTESTED',preview.basis),/order changed/);
 await sql('delete from dominion79.holds where order_id=$1',approved);
 assert.equal((await retention('delete-test',approved,'FX-ATTESTED',preview.basis)).deleted,true);
 assert.deepEqual((await sql('select action from marketplace116a.order_retention_audit order by id')).map(r=>r.action),
  ['archive','restore','delete-test']);
 assert.deepEqual(await counts(),snapshot);
 console.log('Shared-stock contention, persistent outcomes, exact retry, archive, restore, and attested zero-impact deletion passed');
}finally{await web.close();}
