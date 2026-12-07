import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {deletionHandler,endpoint} from './deletion.mjs';

const db=new PGlite();
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema marketplace116a; create schema vault; create schema overseer_aftercare; create schema quartermaster79;
create table public.orders(id uuid primary key,sales_channel text,external_reference text,status text,owner_user_id uuid,
 stripe_checkout_session_id text,stripe_payment_intent_id text,customer jsonb,delivery jsonb,dispatch_details jsonb,
 internal_notes text,confirmation_email_failure text,total_pence bigint);
create table public.order_email_deliveries(order_id uuid,state text,external_requested_by uuid,recipient_email text,order_snapshot jsonb,
 failure_reason text,resend_of uuid,resend_reason text);
create table public.order_aftercare(order_id uuid);
create table overseer_aftercare.messages(order_id uuid);
create table quartermaster79.packing(order_id uuid,tracking text);
create table vault.secrets(id uuid primary key default gen_random_uuid(),secret text);
create view vault.decrypted_secrets as select id,secret as decrypted_secret from vault.secrets;
create function vault.create_secret(input text,n text,d text) returns uuid language sql as
 $$insert into vault.secrets(secret) values(input) returning id$$;
create table marketplace116a.buyer_links(order_id uuid references public.orders,identity_key text,primary key(order_id,identity_key));
create table marketplace116a.privacy_events(event_hash text primary key,arrived_at timestamptz default now(),
 identity_keys text[],matched_orders uuid[],outcome text);
`);
await db.exec(await readFile(new URL('./privacy.sql',import.meta.url),'utf8'));
const sql=(text,args=[])=>db.query(text,args).then(r=>r.rows);
const settings=new Map(Object.entries({
 EBAY116_DELETION_ENABLED:'true',
 EBAY116_DELETION_VERIFICATION_TOKEN:'fixture_'+'a'.repeat(56),
 EBAY116_DELETION_SALT:'b'.repeat(64),
 EBAY116_CLIENT_ID:'fixture-client',
 EBAY116_CLIENT_SECRET:'fixture-secret',
 SUPABASE_SERVICE_ROLE_KEY:'fixture-service'
}));
const signer=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const pem=signer.publicKey.export({format:'pem',type:'spki'});
const expectedEvent=createHash('sha256').update('fixture-event').digest('hex');
let authCalls=0,keyCalls=0,rpcCalls=0,broken=false,when=10_000;
async function fake(url,request){
 const {origin,pathname}=new URL(url);
 if(origin==='https://api.ebay.com'&&pathname==='/identity/v1/oauth2/token'){
  authCalls++;assert.equal(request.method,'POST');
  assert.equal(new URLSearchParams(request.body).get('grant_type'),'client_credentials');
  return Response.json({access_token:'fixture',expires_in:7200});
 }
 if(origin==='https://api.ebay.com'&&pathname==='/commerce/notification/v1/public_key/fixture-key'){
  keyCalls++;return Response.json({algorithm:'ECDSA',digest:'SHA256',key:pem});
 }
 assert.equal(origin,new URL(endpoint).origin);
 assert.equal(pathname,'/rest/v1/rpc/marketplace116b_privacy_intake');
 assert.equal(request.headers.apikey,'fixture-service');
 rpcCalls++;
 if(broken)return new Response('',{status:503});
 const d=JSON.parse(request.body);
 assert(!Object.hasOwn(d.p_identity,'unneeded'));
 const result=await sql('select public.marketplace116b_privacy_intake($1,$2,$3,$4)',[d.p_event,d.p_identifiers,d.p_identity,d.p_schema]);
 return Response.json(result[0].marketplace116b_privacy_intake);
}
const handle=deletionHandler(key=>settings.get(key),fake,()=>when);
const challenge='sample-+%';
const get=()=>handle(new Request(endpoint+'?challenge_code='+encodeURIComponent(challenge)));
const response=await get();
assert.equal(response.status,200);
assert.equal(response.headers.get('content-type'),'application/json');
const expected=createHash('sha256').update(challenge).update(settings.get('EBAY116_DELETION_VERIFICATION_TOKEN')).update(endpoint).digest('hex');
assert.deepEqual(await response.json(),{challengeResponse:expected});
assert.equal((await handle(new Request(endpoint+'?challenge_code=a&challenge_code=b'))).status,400);
assert.equal((await handle(new Request(endpoint,{method:'OPTIONS'}))).status,405);
for(const key of ['EBAY116_DELETION_VERIFICATION_TOKEN','EBAY116_DELETION_SALT','EBAY116_CLIENT_ID','EBAY116_CLIENT_SECRET','EBAY116_DELETION_ENABLED']){
 const saved=settings.get(key);settings.set(key,'');assert.equal((await get()).status,404);settings.set(key,saved);
}
assert.equal(authCalls,0);
const envelope={metadata:{topic:'MARKETPLACE_ACCOUNT_DELETION',schemaVersion:'1.0'},notification:{
 notificationId:'fixture-event',data:{username:'fixture-account',userId:'fixture-opaque-account',unneeded:'not persisted'}
}};
const raw=JSON.stringify(envelope,null,2);
const signHeader=value=>Buffer.from(JSON.stringify({alg:'ecdsa',kid:'fixture-key',digest:'SHA256',
 signature:sign('SHA256',Buffer.from(value),signer.privateKey).toString('base64')})).toString('base64');
const post=(body=raw,signature=signHeader(body))=>handle(new Request(endpoint,{method:'POST',headers:{
 'content-type':'application/json','x-ebay-signature':signature
},body}));
assert.equal((await post(raw,'')).status,412);
assert.equal((await post(raw.replace('test','different'),signHeader(raw+'edited'))).status,412);
assert.equal((await post('{')).status,400);
assert.equal((await post(JSON.stringify({...envelope,metadata:{...envelope.metadata,schemaVersion:'2.0'}}))).status,400);
assert.equal(rpcCalls,0);

const assigned='7f0d20cb-d25e-4a2b-ae03-f57b398aa7d0',website='76fe8cce-5329-4e01-a1d1-938e790e0623';
await sql(`insert into public.orders values
 ($1,'EBAY','fixture-ebay-ref','completed',null,null,null,'{"email":"anon@example.invalid"}','{"line1":"fixture"}','{"tracking_reference":"fixture","carrier":"fixture carrier"}','fixture PII',null,499),
 ($2,'WEBSITE','fixture-web-ref','completed',null,null,null,'{"email":"web@example.invalid"}','{}','{}','preserved',null,1500)`,[assigned,website]);
await sql(`insert into public.order_email_deliveries values ($1,'sent',$2,'source@example.invalid','{"customer":"fixture"}',null,null,null)`,[assigned,website]);
broken=true;assert.equal((await post()).status,503);broken=false;
assert.equal((await post()).status,204);
assert.equal((await post()).status,204);
assert.equal(authCalls,1);assert.equal(keyCalls,1);
assert.equal((await sql('select count(*)::int n from vault.secrets'))[0].n,1);
assert.equal((await sql('select count(*)::int n from marketplace116a.privacy_events'))[0].n,1);
const data=(await sql('select marketplace116a.privacy_case($1) result',[expectedEvent]))[0].result;
assert.deepEqual(data.identity,{userId:'fixture-opaque-account',username:'fixture-account'});
assert.deepEqual(data.matches,[]);
assert.equal((await sql('select customer from public.orders where id=$1',[assigned]))[0].customer.email,'anon@example.invalid');
for(const role of ['anon','authenticated','service_role']){
 await db.exec('set role '+role);
 await assert.rejects(()=>sql('select marketplace116a.privacy_case($1)',[expectedEvent]),/permission denied/);
 await assert.rejects(()=>sql('select marketplace116a.redact_completed_ebay_order($1,$2,$3,$4)',[expectedEvent,assigned,'fixture-ebay-ref','PRIV-TEST-FIXTURE']),/permission denied/);
 if(role!=='service_role')await assert.rejects(()=>sql("select public.marketplace116b_privacy_intake(null,null,null,null)"),/permission denied/);
 await db.exec('reset role');
}
const redact=(id,reference)=>sql('select marketplace116a.redact_completed_ebay_order($1,$2,$3,$4) result',
 [expectedEvent,id,reference,'PRIV-TEST-FIXTURE']).then(r=>r[0].result);
await assert.rejects(()=>redact(website,'fixture-web-ref'),/outside the supported/);
await assert.rejects(()=>redact(assigned,'wrong-ref'),/outside the supported/);
await sql("insert into quartermaster79.packing values ($1,'requires-review')",[assigned]);
await assert.rejects(()=>redact(assigned,'fixture-ebay-ref'),/Review active delivery/);
await sql('delete from quartermaster79.packing where order_id=$1',[assigned]);
assert.equal(await redact(assigned,'fixture-ebay-ref'),true);
assert.equal(await redact(assigned,'fixture-ebay-ref'),false);
const order=(await sql('select customer,delivery,dispatch_details,internal_notes,total_pence from public.orders where id=$1',[assigned]))[0];
assert.deepEqual(order,{customer:{},delivery:{},dispatch_details:{carrier:'fixture carrier'},internal_notes:'',total_pence:499});
assert.deepEqual((await sql('select recipient_email,order_snapshot,state from public.order_email_deliveries'))[0],
 {recipient_email:'erased@privacy.invalid',order_snapshot:{},state:'sent'});
assert.equal((await sql('select customer from public.orders where id=$1',[website]))[0].customer.email,'web@example.invalid');
assert.equal((await sql("select marketplace116a.close_privacy_case($1,'erased','PRIV-TEST-FIXTURE') result",[expectedEvent]))[0].result,true);
assert.equal((await sql('select count(*)::int n from vault.secrets'))[0].n,0);
assert.equal((await post()).status,204);
assert.equal((await sql('select count(*)::int n from vault.secrets'))[0].n,0);
when+=3600001;
const legacy=structuredClone(envelope);
legacy.notification={notificationId:'legacy-event',data:{eiasToken:'fixture-eias-token'}};
assert.equal((await post(JSON.stringify(legacy))).status,204);
assert.equal(keyCalls,2);
assert.equal(authCalls,1);
await db.close();
console.log('Challenge, signed original bytes, invalid schema and signature, fixed provider key cache, case persistence/replay, private roles and scoped erasure passed.');
