import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
const base='http://127.0.0.1:3000',secret=process.env.PGRST_JWT_SECRET;
assert.ok(secret?.length>=32);
const id='11000000-1111-4111-8111-000000000001',admin='11000000-1111-4111-8111-111111111111',other='11000000-1111-4111-8111-111111111112';
function jwt(sub,expired=false){
 const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const body=enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub,role:'authenticated',exp:Math.floor(Date.now()/1000)+(expired?-60:600)});
 return body+'.'+createHmac('sha256',secret).update(body).digest('base64url');
}
const call=async(path,token,body)=>{
 const response=await fetch(base+path,{signal:AbortSignal.timeout(8000),method:body===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {status:response.status,body:await response.json()};
};
const rpc=(token,body)=>call('/rpc/command63_financial_nexus',token,body);
const token=jwt(admin),params={p_order_ids:[id]};
const r=await rpc(token,params);assert.equal(r.status,200,JSON.stringify(r.body));
const row=r.body.records[0];assert.equal(row.calculation.contributionMinor,145);assert.equal(row.kind,'estimated');
assert.equal(row.acquisition[0].provenance,'estimated_landed');assert.equal(row.fulfilment.orderId,id);
const report=await rpc(token,{p_from:'2026-12-01',p_to:'2026-12-31'});
assert.equal(report.status,200,JSON.stringify(report.body));assert.equal(report.body.records.length,260);
assert.equal(report.body.records.find(x=>x.orderId===id).evidenceVersion,row.evidenceVersion);
const next=await rpc(token,{...params,p_expected:r.body.scopeRevision});assert.equal(next.status,200);
const stale=await rpc(token,{...params,p_expected:'0'.repeat(64)});assert.equal(stale.status,409);assert.equal(stale.body.code,'PT409');console.log('ASCENSION_CONFLICT HTTP 409 returned without retry');
for(const [name,t] of [['anonymous',null],['nonmember',jwt(other)],['expired',jwt(admin,true)],['tampered',token.slice(0,-6)+'AAAAAA']]){
 const v=await rpc(t,params);assert.ok([401,403,404].includes(v.status),name+' '+JSON.stringify(v));console.log('ASCENSION_DENIAL',name,v.status,v.body.code);
}
for(const path of ['/order_financial_records','/orders']){
 const v=await call(path,token);assert.ok([401,403,404].includes(v.status),JSON.stringify(v));}
for(const path of ['/rpc/nexus_stock','/rpc/nexus_acquisition','/rpc/nexus_fulfilment']){
 const v=await call(path,token,{});assert.ok(v.status>=400);}
const invalid=await rpc(token,{p_order_ids:[id,id]});assert.equal(invalid.body.code,'22023');
console.log('ASCENSION_GATEWAY real PostgREST role switching, combined detail/report parity, revision rejection, invalid bounds and negative permissions passed');
