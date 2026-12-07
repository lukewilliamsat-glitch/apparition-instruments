import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createHandler} from './handler.mjs';

const db=new PGlite();
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema marketplace116; create schema marketplace116a;
create table public.admin_members(user_id uuid primary key);
create table marketplace116.activity(actor uuid,env text,action text,data jsonb);
create table marketplace116a.privacy_events(event_hash text primary key,arrived_at timestamptz default now(),schema_version text,
 outcome text, identity_secret uuid, matched_orders uuid[] default '{}',redacted_orders int default 0,resolved_at timestamptz,resolved_by text);
create function marketplace116a.close_privacy_case(a text,b text,c text) returns boolean language sql as $$
 update marketplace116a.privacy_events set outcome=b,resolved_at=now(),identity_secret=null where event_hash=a returning true
$$;
`);
await db.exec(await readFile(new URL('./operator.sql',import.meta.url),'utf8'));
const query=(statement,args=[])=>db.query(statement,args).then(r=>r.rows);
const actor='3d42e260-05b0-4f02-9d20-f80718a6ee06';
const other='6ee8671b-f89c-4fe1-9a10-dc265ed3777b';
const caseId='a'.repeat(64),linked='b'.repeat(64);
await query('insert into public.admin_members values ($1)',[actor]);
await query("insert into marketplace116a.privacy_events(event_hash,schema_version,outcome,identity_secret,matched_orders) values ($1,'1.0','pending_review',$3,'{}'),($2,'1.0','pending_review',$3,array[$3::uuid])",[caseId,linked,other]);
const privacy=(member,op,id=null,ref=null)=>query('select public.marketplace116b_privacy_operator($1,$2,$3,$4) as result',[member,op,id,ref]).then(r=>r[0].result);
assert.deepEqual(await privacy(actor,'status'),{testVerified:false,pending:2});
const rows=await privacy(actor,'list');
assert.equal(rows.length,2);
assert(!JSON.stringify(rows).includes(other));
assert(!Object.hasOwn(rows[0],'identity_secret'));
await assert.rejects(()=>privacy(other,'list'),/Admin access required/);
await assert.rejects(()=>privacy(actor,'close-test',linked,'PRIV-TEST-FIXTURE'),/outside/);
for(const role of ['anon','authenticated']){
 await db.exec('set role '+role);await assert.rejects(()=>privacy(actor,'list'),/permission denied/);await db.exec('reset role');
}
const env=new Map(Object.entries({EBAY116_CLIENT_ID:'fixture-id',EBAY116_CLIENT_SECRET:'fixture',EBAY116_RUNAME:'fixture-runame',
 EBAY116_SELLER:'fixture-seller', EBAY116_DELETION_ENABLED:'true', EBAY116_DELETION_VERIFICATION_TOKEN:'a'.repeat(64),
 EBAY116_DELETION_SALT:'b'.repeat(64),SUPABASE_ANON_KEY:'fixture-anon',SUPABASE_SERVICE_ROLE_KEY:'fixture-role'}));
let account={},writes=[],providerReads=0;
const future='2027-01-30T00:00:00Z';
async function request(input,options){
 const url=new URL(input);
 if(url.pathname==='/auth/v1/user')return Response.json({id:actor});
 if(url.pathname.endsWith('/marketplace116b_privacy_operator')){
  const a=JSON.parse(options.body);
  return Response.json(await privacy(a.p_actor,a.p_action,a.p_event,a.p_reference));
 }
 if(url.pathname.includes('/rest/v1/rpc/')){
  const b=JSON.parse(options.body);writes.push(b.p_action);
  if(b.p_action==='connection')return Response.json(account);
  if(b.p_action==='token')return Response.json('fixture-refresh');
  if(b.p_action==='consentStart')return Response.json(true);
  return Response.json({});
 }
 if(url.pathname==='/identity/v1/oauth2/token'){
  assert.equal(new URLSearchParams(options.body).get('grant_type'),'refresh_token');
  assert(new URLSearchParams(options.body).get('scope').endsWith('commerce.identity.readonly'));
  return Response.json({access_token:'fixture-access',expires_in:3600});
 }
 if(url.pathname==='/commerce/identity/v1/user'){
  providerReads++;
  assert.equal(options.method,'GET');
  return Response.json({userId:'fixture-id',username:'fixture-seller',registrationMarketplaceId:'EBAY_GB'});
 }
 throw Error('Unexpected fixture call.');
}
const handler=createHandler(k=>env.get(k),request,()=>Date.parse('2026-12-07T10:00:00Z'));
const call=(action,extra={})=>handler(new Request('https://apparitioninstruments.co.uk',{method:'POST',
 headers:{authorization:'Bearer fixture'},body:JSON.stringify({action,...extra})}));
assert.equal((await call('connect')).status,409);
assert.equal((await call('privacyCloseTest',{caseId,reference:'PRIV-TEST-FIXTURE'})).status,409);
assert.equal((await call('privacyCloseTest',{caseId,reference:'PRIV-TEST-FIXTURE',confirmed:true})).status,200);
assert.deepEqual(await privacy(actor,'status'),{testVerified:true,pending:1});
assert.equal((await call('connect')).status,200);
assert.equal((await call('financeApply')).status,403);
assert.equal((await call('import')).status,403);
assert(!writes.some(x=>['bind','financeSave','import'].includes(x)));
account={subject:'fixture-id',expiresAt:future};
const report=await call('verifyConnection');
assert.equal(report.status,200);
assert.deepEqual(await report.json(),{verified:true,marketplace:'EBAY_GB',seller:'fixture-seller',expiresAt:future});
assert.equal(providerReads,1);
account={subject:'unexpected-id',expiresAt:future};
assert.equal((await call('verifyConnection')).status,403);
await db.close();
console.log('Privacy permission, no identities in list, confirmed test gate, UK seller read and commercial-write denial passed.');
