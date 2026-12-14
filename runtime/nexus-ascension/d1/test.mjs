import assert from 'node:assert/strict';
import {generateKeyPairSync,verify} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]);
const {createHandler}=await import(pathToFileURL(resolve(root,'handler.mjs')));
const {ukFinanceSigner}=await import(pathToFileURL(resolve(root,'sign.mjs')));
const {readBilling}=await import(pathToFileURL(resolve(root,'billing-diagnostic.mjs')));
const owner='11000000-1111-4111-8111-111111111111',other='11000000-1111-4111-8111-111111111112',order='11000000-1111-4111-8111-000000000055',ref='11-11111-11111';
const now=Date.now(),pair=generateKeyPairSync('ed25519'),key=pair.privateKey.export({format:'pem',type:'pkcs8'}).toString();
const env={NEXUS_BILLING_DIAGNOSTIC_ENABLED:'true',NEXUS_BILLING_DIAGNOSTIC_OWNER:owner,SUPABASE_ANON_KEY:'fixture',SUPABASE_SERVICE_ROLE_KEY:'fixture',EBAY116_CLIENT_ID:'fixture',EBAY116_CLIENT_SECRET:'fixture',EBAY116_RUNAME:'fixture',EBAY116_SELLER:'apparitioninstruments',EBAY116_DELETION_ENABLED:'true',EBAY116_DELETION_SALT:'a'.repeat(40),EBAY116_DELETION_VERIFICATION_TOKEN:'b'.repeat(40)};
let actor=owner,linked=true,reads=[],mode='positive';
const row={orderId:ref,billingTransactionId:'fixture-1',feeType:'AdFee',amount:{currency:'GBP',value:'0.24'},bookingEntry:'DEBIT'};
const page=rows=>({offset:0,total:rows.length,count:rows.length,limit:100,billingActivities:rows});
const fetcher=async(url,options)=>{
 const u=new URL(url),method=options.method??'GET';reads.push([u.host,u.pathname,method]);
 if(u.pathname==='/auth/v1/user')return Response.json({id:actor});
 if(u.host.endsWith('.supabase.co')){
  const x=JSON.parse(options.body),name=u.pathname.split('/').pop();
  if(name==='marketplace116_server'&&x.p_action==='connection')return Response.json({subject:'seller',seller:'apparitioninstruments',expiresAt:new Date(now+3600000).toISOString()});
  if(name==='marketplace116b_privacy_operator'&&x.p_action==='status')return Response.json({testVerified:true});
  if(name==='nexus_ascension_billing_order'){assert.equal(x.p_actor,owner);assert.equal(x.p_order,order);assert.equal(x.p_subject,'seller');return Response.json(linked?{ref,reference:'AI-010055'}:null);}
  if(name==='marketplace116b_operational'&&x.p_action==='key-read'){if(mode==='key-read')return new Response(null,{status:503});return Response.json(mode==='key-unavailable'?{expiresAt:now-1}:{privateKeyPem:mode==='signature'?'invalid':key,jwe:'a.b.c.d.e',expiresAt:now+3600000});}
  if(name==='marketplace116_server'&&x.p_action==='token')return Response.json('synthetic-refresh');
  assert.fail('unexpected database action '+name+':'+x.p_action);
 }
 if(u.host==='api.ebay.com'&&u.pathname==='/identity/v1/oauth2/token'){assert.equal(method,'POST');if(mode==='oauth-token')return new Response(null,{status:401});return Response.json({access_token:'synthetic-token',expires_in:3600});}
 assert.equal(u.host,'api.ebay.com');assert.equal(u.pathname,'/sell/finances/v1/billing_activity');assert.equal(method,'GET');
 assert.equal(u.searchParams.get('filter'),'orderId:{'+ref+'}');assert.equal(u.searchParams.get('limit'),'100');assert.ok(options.headers.signature);assert.equal(options.redirect,'error');
 const params=options.headers['signature-input'].slice(5),base='"x-ebay-signature-key": '+options.headers['x-ebay-signature-key']+'\n"@method": GET\n"@path": '+u.pathname+'\n"@authority": '+u.host+'\n"@signature-params": '+params;
 assert.ok(verify(null,Buffer.from(base,'ascii'),pair.publicKey,Buffer.from(options.headers.signature.slice(6,-1),'base64')),'Actual API hostname must be signed');
 if(mode==='failure')return new Response(null,{status:503});
 if(mode==='forbidden')return new Response(null,{status:403});
 if(mode==='transport')throw Error('private synthetic failure: do not expose');
 return Response.json(page(mode==='empty'?[]:mode==='wrong'?[{...row,orderId:'22-22222-22222'}]:[row]));
};
const call=async(extra={})=>{const h=createHandler(k=>env[k],fetcher,()=>now);const r=await h(new Request('https://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer synthetic',Origin:'https://apparitioninstruments.co.uk'},body:JSON.stringify({action:'nexusBillingDiagnostic',id:order,...extra})}));return {status:r.status,data:await r.json()};};
const positive=await call();assert.equal(positive.data.minor,24);assert.equal(positive.data.providerStatus,200);assert.equal(positive.data.failureStage,null);
for(const m of ['empty','wrong','failure']){mode=m;const v=await call();assert.equal(v.data.coverage,m==='empty'?'unknown':'unavailable');assert.equal(v.data.minor,null);}
for(const [m,stage,status] of [['wrong','response-validation',200],['failure','provider-http',503],['forbidden','provider-http',403],['key-read','key-read',null],['key-unavailable','key-unavailable',null],['oauth-token','oauth-token',null],['signature','signature',null],['transport','transport',null]]){mode=m;const v=await call();assert.equal(v.data.coverage,'unavailable',m);assert.equal(v.data.failureStage,stage,m);assert.equal(v.data.providerStatus,status,m);assert.equal(v.data.minor,null);assert.equal(v.data.zeroConfirmed,false);assert.deepEqual(Object.keys(v.data).sort(),['reference','coverage','entries','minor','zeroConfirmed','failureStage','providerStatus'].sort());}
mode='positive';
reads=[];actor=other;assert.equal((await call()).status,403);assert.equal(reads.length,1);actor=owner;
reads=[];delete env.NEXUS_BILLING_DIAGNOSTIC_ENABLED;assert.equal((await call()).status,403);assert.equal(reads.length,1);env.NEXUS_BILLING_DIAGNOSTIC_ENABLED='true';
reads=[];linked=false;assert.equal((await call()).status,403);assert.ok(!reads.some(x=>x[0].endsWith('ebay.com')));linked=true;
assert.equal((await call({ref})).status,400);assert.equal((await call({env:'sandbox'})).status,403);
assert.equal((await readBilling(ref,async()=>page([{...row,amount:{currency:'GBP',value:'0'}}]))).zeroConfirmed,false);
await assert.rejects(readBilling(ref,async()=>page([row,row])));
await assert.rejects(readBilling(ref,async()=>page([{...row,bookingEntry:'CREDIT'}])));
await assert.rejects(readBilling(ref,async()=>({...page([row]),count:2})));
await assert.rejects(readBilling(ref,async()=>({...page([row]),limit:200})));
const vault={signingKey:()=>({account:'seller',environment:'production',privateKeyPem:key,jwe:'a.b.c.d.e',expiresAt:now+3600000})};
const regular=ukFinanceSigner({environment:'production',vault,now:()=>now});
const specific=ukFinanceSigner({environment:'production',vault,now:()=>now,billingApi:true});
for(const path of ['transaction','payout','billing_activity'])assert.ok((await regular({account:'seller',method:'GET',url:'https://apiz.ebay.com/sell/finances/v1/'+path})).signature);
await assert.rejects(regular({account:'seller',method:'GET',url:'https://api.ebay.com/sell/finances/v1/billing_activity'}));
for(const [method,url] of [['GET','https://api.ebay.com/sell/finances/v1/transaction'],['POST','https://api.ebay.com/sell/finances/v1/billing_activity'],['GET','https://evil.invalid/sell/finances/v1/billing_activity']])await assert.rejects(specific({account:'seller',method,url}));
console.log('D1 actual signed authority, endpoint-only opt-in, legacy signature routes, redacted fixed failure stages/statuses, no-write fixture, permission and strict parser checks passed');
console.log('ASCENSION_DIAGNOSTIC signed fixture read, disabled/nonowner denial, unlinked denial, fixed scope, no write RPC, malformed provider identity, duplicate, credit-only and unknown zero passed');
