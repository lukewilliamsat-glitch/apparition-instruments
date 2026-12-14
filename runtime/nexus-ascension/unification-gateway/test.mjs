import assert from 'node:assert/strict';import {createHmac} from 'node:crypto';import pg from 'pg';
assert.equal(process.env.PGDATABASE,'commerce_fixture');assert.equal(process.env.PGHOST,'127.0.0.1');
const id='11000000-1111-4111-8111-000000000002',admin='11000000-1111-4111-8111-111111111111',other='11000000-1111-4111-8111-111111111112';
const secret=process.env.PGRST_JWT_SECRET;
function jwt(sub){const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');const b=enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub,role:'authenticated',exp:Math.floor(Date.now()/1000)+600});return b+'.'+createHmac('sha256',secret).update(b).digest('base64url');}
async function rpc(name,body,token=jwt(admin)){const r=await fetch('http://127.0.0.1:3000/rpc/'+name,{method:'POST',signal:AbortSignal.timeout(5000),headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});const raw=await r.text();return {status:r.status,body:raw?JSON.parse(raw):null};}
const db=new pg.Client();await db.connect();const q=(s,p=[])=>db.query(s,p);
const state=async()=> (await q("select status,updated_at::text revision,latest_refund_at::text refund_at,md5(jsonb_build_array(payment_status,refunded_pence,items,total_pence,fulfillment_applied_at)::text) finance from orders where id=$1",[id])).rows[0];
try{
 const initial=await state();assert.equal(initial.status,'pending');
 const advance={p_order_id:id,p_expected_updated_at:initial.revision,p_previous:'pending',p_target:'in_production'};
 for(const token of [null,jwt(other)]){const r=await rpc('nocturne91_advance_order',advance,token);assert.ok([401,403,404].includes(r.status),JSON.stringify(r));}
 let r=await rpc('nocturne91_advance_order',advance);assert.equal(r.status,400,JSON.stringify(r));
 assert.deepEqual(await state(),initial);
 r=await rpc('acknowledge_partial_refund',{p_order_id:id,p_expected_pence:100,p_expected_refund_at:initial.refund_at});
 assert.ok([200,204].includes(r.status),JSON.stringify(r));
 r=await rpc('nocturne91_advance_order',advance);assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.body.status,'in_production');
 const moved=await state();assert.equal(moved.finance,initial.finance);
 r=await rpc('nocturne91_advance_order',advance);assert.equal(r.status,409,JSON.stringify(r));assert.equal(r.body.code,'PT409');assert.deepEqual(await state(),moved);
 const correct={p_order_id:id,p_expected_updated_at:moved.revision,p_previous:'in_production',p_target:'pending',p_reason:'Fixture correction'};
 r=await rpc('correct_order_fulfilment',correct);assert.equal(r.status,409,JSON.stringify(r));assert.equal(r.body.code,'PT409');assert.deepEqual(await state(),moved);
 await q("update order_email_deliveries set state='sent' where order_id=$1",[id]);
 r=await rpc('correct_order_fulfilment',correct);assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.body,true);
 const restored=await state();assert.equal(restored.status,'pending');assert.equal(restored.finance,initial.finance);
 r=await rpc('correct_order_fulfilment',correct);assert.equal(r.status,409,JSON.stringify(r));assert.equal(r.body.code,'PT409');
 assert.deepEqual(await state(),restored);
 assert.equal((await q("select n from fixture_inventory")).rows[0].n,9);
 assert.equal((await q("select count(*)::int n from stripe_refunds where order_id=$1",[id])).rows[0].n,1);
 console.log('U3 real PostgREST: anonymous/nonadmin denied; partial refund review, advance, stale and pending notification HTTP409, correction and immutable financial/stock state passed');
}finally{await db.end();}
