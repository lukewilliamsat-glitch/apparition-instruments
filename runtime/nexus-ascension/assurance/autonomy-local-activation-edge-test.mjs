import assert from 'node:assert/strict';
import {createHandler} from './handler.mjs';
const now=Date.parse('2026-12-15T12:23:00Z'),actor='22222222-2222-4222-8222-222222222222';
const config={SUPABASE_ANON_KEY:'fixture-anon',SUPABASE_SERVICE_ROLE_KEY:'fixture-service',EBAY116_CLIENT_ID:'fixture',EBAY116_CLIENT_SECRET:'fixture',EBAY116_RUNAME:'fixture',EBAY116_SELLER:'fixture-seller',EBAY116_DELETION_ENABLED:'true',EBAY116_DELETION_SALT:'a'.repeat(64),EBAY116_DELETION_VERIFICATION_TOKEN:'b'.repeat(32),EBAY116_ACTIVATION_APPROVED:'true',EBAY116_CUTOVER:new Date(now-86400000).toISOString()};
let calls=[],identity='fixture-seller',pending=0,admin=true;
const operations=['Order retrieval','Financial retrieval','Order import','Financial reconciliation','Listing stock','Dispatch'];
const automation=operations.map((operation,i)=>({operation,enabled:i<2,canEnable:i<2,minutes:60,revision:1}));
const handler=createHandler(k=>config[k],async(url,options)=>{
 const u=new URL(url);
 if(u.hostname==='acdxpxvksvdwfajntzfx.supabase.co'){
  if(u.pathname==='/auth/v1/user')return admin?Response.json({id:actor}):new Response(null,{status:401});
  const b=JSON.parse(options.body);
  if(u.pathname.endsWith('/marketplace116_server')){
   if(b.p_action==='connection')return Response.json({subject:'fixture-seller',seller:'fixture-seller',expiresAt:new Date(now+86400000).toISOString()});
   if(b.p_action==='token')return Response.json('fixture-refresh');
  }
  if(u.pathname.endsWith('/marketplace116b_privacy_operator')&&b.p_action==='status')return Response.json({testVerified:true,pending});
  if(u.pathname.endsWith('/marketplace116b_operational')&&b.p_action==='key-status')return Response.json({expiresAt:new Date(now+86400000).toISOString()});
  if(u.pathname.endsWith('/marketplace116a_admin')&&b.p_action==='overview')return Response.json({automation});
  if(u.pathname.endsWith('/marketplace116a_activate_local')){calls.push(b);return Response.json({operation:b.p_operation,revision:b.p_revision+1,minutes:b.p_minutes,enabled:true});}
  throw Error('Unexpected fixture RPC '+u.pathname+' '+b.p_action);
 }
 if(u.hostname==='api.ebay.com'&&u.pathname==='/identity/v1/oauth2/token')return Response.json({access_token:'fixture-access',expires_in:3600});
 if(u.hostname==='apiz.ebay.com'&&u.pathname==='/commerce/identity/v1/user'){assert.equal(options.method,'GET');return Response.json({userId:identity,username:'fixture-seller',registrationMarketplaceId:'EBAY_GB'});}
 throw Error('Unexpected provider write or route');
},()=>now);
const request=(body,auth=true)=>handler(new Request('https://fixture.invalid',{method:'POST',headers:auth?{Authorization:'Bearer fixture'}:{},body:JSON.stringify(body)}));
const setting=(operation='Order import',env='production')=>({action:'settings',env,setting:{operation,enabled:true,minutes:15,revision:1,authorize:true}});
let result=await request({action:'settingsStatus'});assert.equal(result.status,200);let status=await result.json();assert.deepEqual(status.automation.filter(a=>a.canAuthorize).map(a=>a.operation),['Order import','Financial reconciliation']);
assert.equal((await request(setting(),false)).status,401);
admin=false;assert.equal((await request(setting())).status,401);admin=true;
assert.equal((await request(setting('Listing stock'))).status,403);
assert.equal((await request(setting('Order import','sandbox'))).status,403);
config.EBAY116_ACTIVATION_APPROVED='false';assert.equal((await request(setting())).status,403);config.EBAY116_ACTIVATION_APPROVED='true';
pending=1;assert.equal((await request(setting())).status,403);pending=0;
identity='wrong';assert.equal((await request(setting())).status,403);identity='fixture-seller';
assert.equal(calls.length,0);
result=await request(setting());assert.equal(result.status,200);assert.equal(calls.length,1);assert.deepEqual(calls[0],{p_actor:actor,p_subject:'fixture-seller',p_operation:'Order import',p_revision:1,p_minutes:15});
result=await request(setting('Financial reconciliation'));assert.equal(result.status,200);assert.equal(calls.length,2);
console.log('Actual interactive handler: authenticated identity, local scopes, commercial approval, privacy, exact seller and settings receipt passed; no external write.');
