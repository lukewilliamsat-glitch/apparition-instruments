import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]);
const {createHandler}=await import(pathToFileURL(resolve(root,'handler.mjs')));
const {readBilling}=await import(pathToFileURL(resolve(root,'billing-diagnostic.mjs')));
const owner='11000000-1111-4111-8111-111111111111',other='11000000-1111-4111-8111-111111111112',order='11000000-1111-4111-8111-000000000055',ref='11-11111-11111';
const now=Date.now(),key=generateKeyPairSync('ed25519').privateKey.export({format:'pem',type:'pkcs8'}).toString();
const env={NEXUS_BILLING_DIAGNOSTIC_ENABLED:'true',NEXUS_BILLING_DIAGNOSTIC_OWNER:owner,SUPABASE_ANON_KEY:'fixture',SUPABASE_SERVICE_ROLE_KEY:'fixture',EBAY116_CLIENT_ID:'fixture',EBAY116_CLIENT_SECRET:'fixture',EBAY116_RUNAME:'fixture',EBAY116_SELLER:'apparitioninstruments',EBAY116_DELETION_ENABLED:'true',EBAY116_DELETION_SALT:'a'.repeat(40),EBAY116_DELETION_VERIFICATION_TOKEN:'b'.repeat(40)};
let actor=owner,linked=true,reads=[],mode='positive';
const row={orderId:ref,billingTransactionId:'fixture-1',feeType:'AdFee',amount:{currency:'GBP',value:'0.24'},bookingEntry:'DEBIT'};
const page=rows=>({offset:0,total:rows.length,billingActivities:rows});
const fetcher=async(url,options)=>{
 const u=new URL(url),method=options.method??'GET';reads.push([u.host,u.pathname,method]);
 if(u.pathname==='/auth/v1/user')return Response.json({id:actor});
 if(u.host.endsWith('.supabase.co')){
  const x=JSON.parse(options.body),name=u.pathname.split('/').pop();
  if(name==='marketplace116_server'&&x.p_action==='connection')return Response.json({subject:'seller',seller:'apparitioninstruments',expiresAt:new Date(now+3600000).toISOString()});
  if(name==='marketplace116b_privacy_operator'&&x.p_action==='status')return Response.json({testVerified:true});
  if(name==='nexus_ascension_billing_order'){assert.equal(x.p_actor,owner);assert.equal(x.p_order,order);assert.equal(x.p_subject,'seller');return Response.json(linked?{ref,reference:'AI-010055'}:null);}
  if(name==='marketplace116b_operational'&&x.p_action==='key-read')return Response.json({privateKeyPem:key,jwe:'a.b.c.d.e',expiresAt:now+3600000});
  if(name==='marketplace116_server'&&x.p_action==='token')return Response.json('synthetic-refresh');
  assert.fail('unexpected database action '+name+':'+x.p_action);
 }
 if(u.host==='api.ebay.com'&&u.pathname==='/identity/v1/oauth2/token'){assert.equal(method,'POST');return Response.json({access_token:'synthetic-token',expires_in:3600});}
 assert.equal(u.host,'apiz.ebay.com');assert.equal(u.pathname,'/sell/finances/v1/billing_activity');assert.equal(method,'GET');
 assert.equal(u.searchParams.get('filter'),'orderId:{'+ref+'}');assert.equal(u.searchParams.get('limit'),'100');assert.ok(options.headers.signature);
 if(mode==='failure')return new Response(null,{status:503});
 return Response.json(page(mode==='empty'?[]:mode==='wrong'?[{...row,orderId:'22-22222-22222'}]:[row]));
};
const call=async(extra={})=>{const h=createHandler(k=>env[k],fetcher,()=>now);const r=await h(new Request('https://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer synthetic',Origin:'https://apparitioninstruments.co.uk'},body:JSON.stringify({action:'nexusBillingDiagnostic',id:order,...extra})}));return {status:r.status,data:await r.json()};};
assert.equal((await call()).data.minor,24);
for(const m of ['empty','wrong','failure']){mode=m;const v=await call();assert.equal(v.data.coverage,m==='empty'?'unknown':'unavailable');assert.equal(v.data.minor,null);}
reads=[];actor=other;assert.equal((await call()).status,403);assert.equal(reads.length,1);actor=owner;
reads=[];delete env.NEXUS_BILLING_DIAGNOSTIC_ENABLED;assert.equal((await call()).status,403);assert.equal(reads.length,1);env.NEXUS_BILLING_DIAGNOSTIC_ENABLED='true';
reads=[];linked=false;assert.equal((await call()).status,403);assert.ok(!reads.some(x=>x[0].endsWith('ebay.com')));linked=true;
assert.equal((await call({ref})).status,400);assert.equal((await call({env:'sandbox'})).status,403);
assert.equal((await readBilling(ref,async()=>page([{...row,amount:{currency:'GBP',value:'0'}}]))).zeroConfirmed,false);
await assert.rejects(readBilling(ref,async()=>page([row,row])));
await assert.rejects(readBilling(ref,async()=>page([{...row,bookingEntry:'CREDIT'}])));
console.log('ASCENSION_DIAGNOSTIC signed fixture read, disabled/nonowner denial, unlinked denial, fixed scope, no write RPC, malformed provider identity, duplicate, credit-only and unknown zero passed');
