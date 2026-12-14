import assert from 'node:assert/strict';import {createHmac} from 'node:crypto';
import pg from 'pg';
const id='11000000-1111-4111-8111-000000000001',admin='11000000-1111-4111-8111-111111111111',other='11000000-1111-4111-8111-111111111112';
const secret=process.env.PGRST_JWT_SECRET;
function jwt(sub){const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');const b=enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub,role:'authenticated',exp:Math.floor(Date.now()/1000)+600});return b+'.'+createHmac('sha256',secret).update(b).digest('base64url');}
async function rpc(body,token=jwt(admin)){const r=await fetch('http://127.0.0.1:3000/rpc/command63_financial_nexus',{method:'POST',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {status:r.status,body:await r.json()};}
const db=new pg.Client();await db.connect();const q=(s,p=[])=>db.query(s,p);
try{
 const before=(await q("select md5(string_agg(document::text,',' order by order_id)) hash from public.order_financial_records")).rows[0].hash;
 const one=await rpc({p_order_ids:[id]});assert.equal(one.status,200,JSON.stringify(one));const row=one.body.records[0];assert.equal(row.kind,'estimated',JSON.stringify(row));assert.equal(row.calculation.contributionMinor,145);
 const report=await rpc({p_from:'2026-12-01',p_to:'2026-12-31'});assert.equal(report.status,200,JSON.stringify(report));assert.equal(report.body.records.length,260);
 assert.equal(report.body.records.find(x=>x.orderId===id).evidenceVersion,row.evidenceVersion);
 assert.equal(report.body.records.filter(x=>x.contribution===145).length,260);
 assert.equal((await q("select count(*)::int n from public.order_financial_records where document#>>'{costs,packaging,state}'='unknown'")).rows[0].n,38);
 const stale=await rpc({p_order_ids:[id],p_expected:'0'.repeat(64)});assert.equal(stale.status,409);assert.equal(stale.body.code,'PT409');
 for(const t of [null,jwt(other)])assert.ok([401,403,404].includes((await rpc({p_order_ids:[id]},t)).status));
 const after=(await q("select md5(string_agg(document::text,',' order by order_id)) hash from public.order_financial_records")).rows[0].hash;assert.equal(after,before);
 console.log('E2 260 synthetic financial records, 38 historical gaps, exact detail/report parity, PT409, nonadmin/anon denial and saved-record integrity passed');
}finally{await db.end();}
