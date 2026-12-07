import assert from 'node:assert/strict';
import {createHandler} from './handler.mjs';
import {parseHTML} from 'linkedom';
import {pathToFileURL} from 'node:url';
const actor='00000000-0000-4000-8000-00000000116b', env=new Map(Object.entries({
 SUPABASE_ANON_KEY:'fixture-anon',SUPABASE_SERVICE_ROLE_KEY:'fixture-service',EBAY116_CLIENT_ID:'fixture-app',
 EBAY116_CLIENT_SECRET:'fixture-secret',EBAY116_RUNAME:'  registered-runame  ',EBAY116_SELLER:'  fixture-seller  ',
 EBAY116_DELETION_ENABLED:'true',EBAY116_DELETION_VERIFICATION_TOKEN:'v'.repeat(64),EBAY116_DELETION_SALT:'s'.repeat(64)}));
const automation=['Order retrieval','Order import','Financial retrieval','Financial reconciliation','Dispatch','Listing stock'].map(operation=>({operation,enabled:false,minutes:5,canEnable:false,revision:1}));
let completed=true,storedState=null,bound=false,denyProfile=false;
const calls=[];
const fake=async(input,options)=>{
 const url=new URL(input);
 if(url.pathname==='/auth/v1/user')return denyProfile?new Response(null,{status:401}):Response.json({id:actor});
 if(url.hostname.endsWith('ebay.com')){
  if(url.pathname==='/identity/v1/oauth2/token'){
   const form=new URLSearchParams(options.body);
   assert(['authorization_code','refresh_token'].includes(form.get('grant_type')));
   if(form.get('grant_type')==='authorization_code')assert.equal(form.get('redirect_uri'),'registered-runame');
   return Response.json({access_token:'fixture-token',expires_in:7200,refresh_token:'fixture-refresh',refresh_token_expires_in:31536000});
  }
  assert.equal(options.method,'GET');
  assert.equal(url.pathname,'/commerce/identity/v1/user');
  return Response.json({username:'fixture-seller',userId:'known-subject',registrationMarketplaceId:'EBAY_GB'});
 }
 const body=JSON.parse(options.body);calls.push(body.p_action);
 assert.equal(body.p_actor,actor);
 if(url.pathname.endsWith('/marketplace116b_privacy_operator'))return Response.json({testVerified:completed,pending:31});
 if(url.pathname.endsWith('/marketplace116a_admin'))return Response.json({automation});
 if(body.p_action==='connection')return Response.json({subject:bound?'known-subject':null,expiresAt:bound?'2029-01-01T00:00:00Z':null});
 if(body.p_action==='overview')return new Response(null,{status:503});
 if(body.p_action==='consentStart'){storedState=body.p_data.hash;return Response.json(true);}
 if(body.p_action==='consentTake'){const passed=storedState===body.p_data.hash;storedState=null;return Response.json(passed);}
 if(body.p_action==='bind'){assert.equal(body.p_data.subject,'known-subject');assert.equal(body.p_data.seller,'fixture-seller');bound=true;return Response.json(true);}
 if(body.p_action==='token')return Response.json('fixture-refresh');
 throw Error('Unexpected fixture operation');
};
const handle=createHandler(n=>env.get(n),fake,()=>Date.parse('2026-12-07'));
const request=(action,data={})=>handle(new Request('https://apparitioninstruments.co.uk',{method:'POST',headers:{authorization:'Bearer fixture'},body:JSON.stringify({action,...data})}));
const settings=await (await request('settingsStatus')).json();
assert.equal(settings.privacyTestVerified,true);assert.equal(settings.configured,true);assert.equal(settings.oauthRuNameConfigured,true);
assert.equal(settings.oauthSellerConfigured,true);assert.equal(settings.connected,false);assert.deepEqual(settings.automation,automation);
assert.equal(calls.filter(x=>x==='overview').length,1);
assert.equal((await request('overview')).status,409);
completed=false;assert.equal((await request('connect')).status,409);assert.equal(storedState,null);
completed=true;
const consent=new URL((await (await request('connect')).json()).url);
assert.equal(consent.origin,'https://auth.ebay.com');
assert.equal(consent.searchParams.get('redirect_uri'),'registered-runame');
assert.equal(consent.searchParams.get('scope').split(' ').length,3);
const state=consent.searchParams.get('state');
assert.equal((await request('callback',{code:'fixture-code',state})).status,200);
assert.equal((await request('callback',{code:'fixture-code',state})).status,409);
assert.equal((await request('verifyConnection')).status,200);
assert.equal((await request('import')).status,403);assert.equal((await request('financeApply')).status,403);
denyProfile=true;assert.equal((await request('settingsStatus')).status,401);

const {mountMarketplace}=await import(pathToFileURL(process.argv[2]+'/admin/marketplace/workspace.mjs'));
async function view(result){
 const {window,document}=parseHTML('<main></main>');
 window.location={href:'https://apparitioninstruments.co.uk/admin/marketplace/#settings'};
 window.history={replaceState(){}};
 const prototype=Object.getPrototypeOf(document.createElement('select'));
 const descriptor=Object.getOwnPropertyDescriptor(prototype,'value');
 if(!descriptor.set)Object.defineProperty(prototype,'value',{...descriptor,set(value){
  for(const option of this.querySelectorAll('option'))option.selected=option.value===value;
 }});
 window.sessionStorage={getItem:()=>null};
 const actions=[],root=document.querySelector('main');
 const app=mountMarketplace({document,root,client:async action=>{
  actions.push(action);assert.equal(action,'settingsStatus');if(result instanceof Error)throw result;return result;
 }});
 await new Promise(resolve=>setTimeout(resolve,10));
 return {root,app,actions};
}
const loaded=await view(settings),buttons=[...loaded.root.querySelectorAll('button')];
assert.equal(buttons.find(x=>x.textContent==='Connect or reauthorise eBay').disabled,false);
assert.equal(buttons.find(x=>x.textContent==='Verify UK seller connection').disabled,true);
assert.equal(loaded.root.querySelectorAll('tbody tr').length,6);
assert.deepEqual(loaded.actions,['settingsStatus']);loaded.app.lock();
const missing=await view(new Error('Overview service unavailable'));
assert(missing.root.textContent.includes('Retry Marketplace settings'));
assert(!missing.root.textContent.includes('Confirm the signed eBay test under Privacy'));missing.app.lock();
console.log('Privacy gate, direct Settings rendering after an overview failure, six disabled automation rows, single-use UK consent, refresh, and commercial denial passed.');
