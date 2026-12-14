import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import pg from 'pg';
assert.equal(process.env.PGDATABASE,'nexus_fixture');assert.equal(process.env.PGHOST,'127.0.0.1');
const id='11000000-1111-4111-8111-000000000001',admin='11000000-1111-4111-8111-111111111111',other='11000000-1111-4111-8111-111111111112',seller='fixture-seller';
const secret=process.env.PGRST_JWT_SECRET;
function jwt(sub,role='authenticated'){const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');const body=enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub,role,exp:Math.floor(Date.now()/1000)+600});return body+'.'+createHmac('sha256',secret).update(body).digest('base64url');}
const token=jwt(admin),svc=jwt(admin,'service_role');
async function rpc(name,body,t=token){const r=await fetch('http://127.0.0.1:3000/rpc/'+name,{method:'POST',signal:AbortSignal.timeout(8000),headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(body)});const raw=await r.text();return {status:r.status,body:raw?JSON.parse(raw):null};}
const db=new pg.Client();await db.connect();
const q=(s,p=[])=>db.query(s,p);
const read=async()=>{const r=await rpc('command63_financial_nexus',{p_order_ids:[id]});assert.equal(r.status,200,JSON.stringify(r));return r.body.records[0];};
const save=(p,t=token)=>rpc('command63_financial_save',p,t);
const snapshot=async()=> (await q("select revision,md5(document::text) digest,(select count(*)::int from public.order_financial_revisions where order_id=$1) history,(select count(*)::int from public.order_financial_requests where order_id=$1) requests from public.order_financial_records where order_id=$1",[id])).rows[0];
try{
 const r=await read(),doc=structuredClone(r.savedDocument);doc.fees[1].actualMinor=26;
 const params={p_order_id:id,p_expected_revision:1,p_order_basis_hash:r.orderBasisHash,p_request_id:randomUUID(),p_document:doc};
 const committed=await save(params);assert.equal(committed.status,200,JSON.stringify(committed));assert.equal(committed.body.revision,2);assert.equal(committed.body.outcome,'committed');
 const replay=await save(params);assert.equal(replay.body.idempotent,true);
 const duplicate=await save({...params,p_document:r.savedDocument});assert.equal(duplicate.body.code,'22023');
 const stale=await save({...params,p_request_id:randomUUID()});assert.equal(stale.status,200);assert.equal(stale.body.outcome,'conflict');
 const basis=await save({...params,p_expected_revision:2,p_order_basis_hash:'0'.repeat(64),p_request_id:randomUUID()});assert.equal(basis.body.outcome,'order-conflict');
 const before=await snapshot();assert.equal(before.revision,2);assert.equal(before.history,1);
 await q('update quartermaster79.historical_packaging set packaging_minor=14 where order_id=$1',[id]);
 const changed=await save({...params,p_expected_revision:2,p_request_id:randomUUID(),p_document:r.document});assert.equal(changed.status,409,JSON.stringify(changed));assert.equal(changed.body.code,'PT409');assert.deepEqual(await snapshot(),before);
 await q('update quartermaster79.historical_packaging set packaging_minor=10 where order_id=$1',[id]);
 const pending={...params,p_expected_revision:2,p_request_id:randomUUID(),p_document:r.savedDocument};
 await q("insert into public.order_financial_requests(actor_id,request_id,order_id,payload_hash) values($1,$2,$3,encode(sha256(convert_to(jsonb_build_object('order',$3::uuid,'expectedRevision',$4::bigint,'orderBasis',$5::text,'document',$6::jsonb)::text,'UTF8')),'hex'))",[admin,pending.p_request_id,id,2,pending.p_order_basis_hash,JSON.stringify(pending.p_document)]);
 const withPending=await snapshot();const unresolved=await save(pending);assert.equal(unresolved.status,409,JSON.stringify(unresolved));assert.equal(unresolved.body.code,'PT409');assert.deepEqual(await snapshot(),withPending);
 await q("delete from public.order_financial_requests where actor_id=$1 and request_id=$2",[admin,pending.p_request_id]);
 // Fault injection: a BEFORE UPDATE returning NULL makes the defensive zero-row guard reachable.
 await q("create function public.fixture_suppress_update() returns trigger language plpgsql as $$begin return null;end$$;create trigger fixture_suppress_update before update on public.order_financial_records for each row execute function public.fixture_suppress_update()");
 const suppressed=await save({...pending,p_request_id:randomUUID()});assert.equal(suppressed.status,409,JSON.stringify(suppressed));assert.equal(suppressed.body.code,'PT409');assert.deepEqual(await snapshot(),before);
 await q("drop trigger fixture_suppress_update on public.order_financial_records;drop function public.fixture_suppress_update()");
 for(const t of [null,jwt(other),svc]){const denied=await save({...pending,p_request_id:randomUUID()},t);assert.ok([401,403,404].includes(denied.status),JSON.stringify(denied));}
 assert.deepEqual(await snapshot(),before);
 const restored=await save({...pending,p_request_id:randomUUID()});assert.equal(restored.body.revision,3);
 assert.equal((await snapshot()).history,2);
 console.log('FINAL_GATES SAVE: commit, replay, changed payload, normal revision/basis conflict, all three PT409 guards, rollback invariants and access denial passed');
 const targets=(await q("select id,reference,external_reference from public.orders where reference in ('AI-010055','AI-010106') order by reference")).rows;
 assert.equal(targets.length,2);
 const lookup=(o,t=svc,actor=admin,subject=seller)=>rpc('nexus_ascension_billing_order',{p_actor:actor,p_order:o,p_subject:subject},t);
 for(const o of targets){const v=await lookup(o.id);assert.equal(v.status,200,JSON.stringify(v));assert.deepEqual(v.body,{ref:o.external_reference,reference:o.reference});}
 for(const t of [null,token,jwt(other)]){const v=await lookup(targets[0].id,t);assert.ok([401,403,404].includes(v.status),JSON.stringify(v));}
 for(const [o,a,s] of [[targets[0].id,other,seller],[targets[0].id,admin,'wrong-seller'],[id,admin,seller]]){const v=await lookup(o,svc,a,s);assert.equal(v.status,200);assert.equal(v.body,null);}
 const target=targets[0].id;
 await q("update marketplace116.connection set expires_at=now()-interval '1 minute' where subject=$1",[seller]);assert.equal((await lookup(target)).body,null);
 await q("update marketplace116.connection set expires_at=now()+interval '1 hour' where subject=$1",[seller]);
 await q("update marketplace116.link set env='sandbox' where order_id=$1",[target]);assert.equal((await lookup(target)).body,null);
 await q("update marketplace116.link set env='production',ref='11-00000-00000' where order_id=$1",[target]);assert.equal((await lookup(target)).body,null);
 await q("update marketplace116.link set ref='bad' where order_id=$1;".replace(';',''),[target]);await q("update public.orders set external_reference='bad' where id=$1",[target]);assert.equal((await lookup(target)).body,null);
 await q("update public.orders set external_reference=$2 where id=$1",[target,targets[0].external_reference]);await q("update marketplace116.link set ref=$2 where order_id=$1",[target,targets[0].external_reference]);
 await q("insert into marketplace116.link(order_id,env,subject,ref) select order_id,env,subject,ref from marketplace116.link where order_id=$1",[target]);assert.equal((await lookup(target)).body,null);
 const acl=(await q("select r,has_function_privilege(r,'public.nexus_ascension_billing_order(uuid,uuid,text)','EXECUTE') allowed from unnest(array['anon','authenticated','service_role']) r order by r")).rows;
 assert.deepEqual(acl,[{r:'anon',allowed:false},{r:'authenticated',allowed:false},{r:'service_role',allowed:true}]);
 console.log('FINAL_GATES LOOKUP: service-only SQL ACL, two exact identities, wrong actor/seller, expired connection, sandbox, mismatch, malformed and ambiguous duplicate rejection passed');
}finally{await db.end();}
