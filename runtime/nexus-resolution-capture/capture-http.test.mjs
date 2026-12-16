import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const read=n=>readFile(new URL(n,import.meta.url),'utf8');
const v=JSON.parse(await read('../../docs/architecture/nexus-privacy-integrity/edge-full-release-candidate.json')).packages.marketplace116;
const folder=await mkdtemp(join(tmpdir(),'nexus-coverage-'));
try{
 for(const [name,content] of Object.entries({...v.originals,...v.replacements,'handler.mjs':await read('handler-candidate.mjs'),'resolution-coverage.mjs':await read('coverage-candidate.mjs'),'trading-stable-evidence.mjs':await read('../nexus-resolution-stable/trading-stable-evidence.mjs')}))await writeFile(join(folder,name),content);
 const load=n=>import(pathToFileURL(join(folder,n)).href);
 const {coverageReport}=await load('resolution-coverage.mjs');
 const {buyerHashes}=await load('deletion.mjs');
 const {createHandler}=await load('handler.mjs');
 assert.equal(typeof createHandler,'function');
 const salt='fixture_salt_not_a_real_secret_000001';
 const buyer={userId:'FixtureID',username:'FixtureUser',eiasToken:'FixtureLegacy'};
 const keys=buyerHashes(salt,buyer);
 const rows=[{ref:'FixtureOrder1',keys:keys.slice(0,1)},{ref:'FixtureOrder2',keys:[]},{ref:'FixtureOrder3',keys:[]},{ref:'FixtureOrder4',keys:[]},{ref:'FixtureOrder5',keys:[]},{ref:'FixtureOrder5',keys:[]},{ref:null,keys:[]}];
 let calls=0,observed=[];
 const args={inventory:async()=>({rows,revision:'fixture-1'}),matches:async k=>{observed=k;return {pending:100,observedMatches:1,recordedMatches:0}},salt,
 readBatch:async refs=>{calls++;assert.deepEqual(refs,['FixtureOrder1','FixtureOrder2','FixtureOrder3','FixtureOrder4']);return {status:200,body:{orders:[{orderId:'FixtureOrder1',buyer},{orderId:'FixtureOrder2',buyer:{username:'FixtureTwo'}},{orderId:'FixtureOrder3',buyer:{}},{orderId:'UnrelatedOrder',buyer:{userId:'Other'}}]}}}};
 const result=await coverageReport(args);
 assert.equal(calls,1);assert.deepEqual(result.counts,{orders:7,exact:3,unavailable:1,ambiguous:2,invalidReference:1,withoutIdentity:1,storedAgreement:1,missingStoredKeys:1,newKeys:2,storedKeysNotObserved:0});
 assert.deepEqual(result.namespaces,{id:1,username:2,eias:1});assert.equal(observed.length,4);assert.equal(result.snapshotStable,true);assert.equal(result.mayClose,false);assert.equal(result.mayActivate,false);
 assert(!JSON.stringify(result).includes('Fixture'));assert(!JSON.stringify(result).includes(keys[0]));
 let n=0;const changed=await coverageReport({...args,inventory:async()=>({rows,revision:String(++n)})});assert.equal(changed.snapshotStable,false);assert.equal(changed.mayClose,false);
 const paged=await coverageReport({...args,readBatch:async()=>({status:200,body:{orders:[],next:'more'}})});assert.equal(paged.counts.unavailable,4);
 const failed=await coverageReport({...args,readBatch:async()=>{throw Error('fixture')}});assert.equal(failed.counts.unavailable,4);
 await assert.rejects(()=>coverageReport({...args,inventory:async()=>({rows:Array(101).fill(rows[0]),revision:'large'})}));
 const handler=createHandler(()=>undefined,async()=>{throw Error('No network allowed')},Date.now);
 const unauth=await handler(new Request('https://fixture.invalid',{method:'POST',body:JSON.stringify({action:'privacyIdentityCoverage'})}));assert.equal(unauth.status,401);
 // Exercise the actual HTTP action through its authenticated seller verification boundary.
 const cfg={SUPABASE_ANON_KEY:'fixture-anon',SUPABASE_SERVICE_ROLE_KEY:'fixture-service',
  EBAY116_CLIENT_ID:'fixture-client',EBAY116_CLIENT_SECRET:'fixture-secret',EBAY116_RUNAME:'fixture-runame',EBAY116_SELLER:'FixtureSeller',
  EBAY116_DELETION_ENABLED:'true',EBAY116_DELETION_SALT:salt,EBAY116_DELETION_VERIFICATION_TOKEN:'b'.repeat(32)};
 const actor='00000000-0000-4000-8000-000000000001';
 let sellerMatches=true,adminAllowed=true,providerReads=0;
 const fakeFetch=async(url,init={})=>{
  const u=new URL(url),method=init.method??'GET';
  const reply=(v,status=200)=>Response.json(v,{status});
  if(u.hostname==='acdxpxvksvdwfajntzfx.supabase.co'){
   if(u.pathname==='/auth/v1/user')return reply({id:actor});
   const body=JSON.parse(init.body);
   assert.equal(body.p_actor,actor);
   if(!adminAllowed)return reply({code:'42501'},403);
   if(u.pathname.endsWith('/marketplace116_server')){
    if(body.p_action==='connection')return reply({subject:'FixtureSellerID',expiresAt:'2027-01-01T00:00:00Z'});
    if(body.p_action==='token')return reply('fixture-refresh');
   }
   if(u.pathname.endsWith('/marketplace116b_privacy_operator')){assert.equal(body.p_action,'status');return reply({pending:100,testVerified:true});}
   if(u.pathname.endsWith('/nexus_resolution_coverage')){
    assert.equal(body.p_subject,'FixtureSellerID');
    if(body.p_action==='inventory')return reply({revision:'stable',rows:[{ref:'FixtureOrder1',keys:keys.slice(0,1)}]});
    if(body.p_action==='matches'){assert.deepEqual(new Set(body.p_keys),new Set(keys));return reply({pending:100,observedMatches:0,recordedMatches:0});}
   }
   throw Error('Unexpected RPC');
  }
  if(u.hostname==='api.ebay.com'&&u.pathname==='/identity/v1/oauth2/token'){assert.equal(method,'POST');return reply({access_token:'fixture-access',expires_in:7200});}
  if(u.hostname==='apiz.ebay.com'&&u.pathname==='/commerce/identity/v1/user'){assert.equal(method,'GET');return reply({registrationMarketplaceId:'EBAY_GB',username:'FixtureSeller',userId:sellerMatches?'FixtureSellerID':'OtherSellerID'});}
  if(u.hostname==='api.ebay.com'&&u.pathname==='/sell/fulfillment/v1/order'){assert.equal(method,'GET');assert.equal(u.searchParams.get('orderIds'),'FixtureOrder1');providerReads++;return reply({orders:[{orderId:'FixtureOrder1',buyer}]});}
  throw Error('Network target not permitted');
 };
 const http=createHandler(k=>cfg[k],fakeFetch,()=>Date.parse('2026-12-15T12:00:00Z'));
 const req=(body)=>new Request('https://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer fixture-token'},body:JSON.stringify(body)});
 const good=await http(req({action:'privacyIdentityCoverage'}));assert.equal(good.status,200);
 const resultHttp=await good.json();assert.equal(resultHttp.counts.exact,1);assert.equal(resultHttp.namespaces.eias,1);assert.equal(resultHttp.mayClose,false);
 assert(!JSON.stringify(resultHttp).includes('Fixture'));assert(!JSON.stringify(resultHttp).includes(keys[0]));
 sellerMatches=false;assert.equal((await http(req({action:'privacyIdentityCoverage'}))).status,403);assert.equal(providerReads,1);
 sellerMatches=true;adminAllowed=false;assert.equal((await http(req({action:'privacyIdentityCoverage'}))).status,403);assert.equal(providerReads,1);
 adminAllowed=true;assert.equal((await http(req({action:'privacyIdentityCoverage',refs:['arbitrary']}))).status,403);assert.equal(providerReads,1);
 // A fresh exact modern order with stored username evidence is the only eligible trading reference.
 const modern='01-12345-12345',externalSalt=salt,usernameKey=buyerHashes(externalSalt,{username:buyer.username})[0],stableKey=buyerHashes(externalSalt,{eiasToken:'StableFixtureToken'})[0];
 let tradingCalls=0,matchCalls=0,captureCalls=0,privacyMatch=true,linkKeys=[usernameKey],storedRevision='stable';
 const stableFetch=async(url,init={})=>{
  const u=new URL(url);
  if(u.hostname==='acdxpxvksvdwfajntzfx.supabase.co'&&u.pathname.endsWith('/nexus_resolution_coverage')){
   const body=JSON.parse(init.body);assert.equal(body.p_actor,actor);assert.equal(body.p_subject,'FixtureSellerID');
   if(body.p_action==='inventory')return Response.json({revision:storedRevision,rows:[{ref:modern,keys:linkKeys},{ref:'archived-test',keys:[]}]});
   if(body.p_action==='matches'){matchCalls++;return Response.json({pending:100,observedMatches:privacyMatch&&body.p_keys.includes(stableKey)?1:0,recordedMatches:0});}
  }
  if(u.hostname==='acdxpxvksvdwfajntzfx.supabase.co'&&u.pathname.endsWith('/nexus_capture_stable_links')){
   captureCalls++;const body=JSON.parse(init.body);assert.equal(body.p_actor,actor);assert.equal(body.p_subject,'FixtureSellerID');assert.equal(body.p_revision,storedRevision);
   assert.deepEqual(body.p_rows,[{ref:modern,usernameKey,eiasKey:stableKey}]);
   const inserted=linkKeys.includes(stableKey)?0:1;linkKeys=[usernameKey,stableKey];storedRevision='after-capture';
   return Response.json({status:'captured',eligible:1,inserted,matchingNotifications:0,mayClose:false,mayActivate:false});
  }
  if(u.hostname==='api.ebay.com'&&u.pathname==='/sell/fulfillment/v1/order'){assert.equal(u.searchParams.get('orderIds'),modern+',archived-test');return Response.json({orders:[{orderId:modern,buyer:{username:buyer.username}}]});}
  if(u.hostname==='api.ebay.com'&&u.pathname==='/ws/api.dll'){
   tradingCalls++;assert.equal(init.method,'POST');assert.equal(init.headers['X-EBAY-API-CALL-NAME'],'GetOrders');assert.equal(init.headers['X-EBAY-API-IAF-TOKEN'],'fixture-access');
   assert(init.body.includes('<OrderID>'+modern+'</OrderID>'));assert(!init.body.includes('archived-test'));
   return new Response('<GetOrdersResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Success</Ack><HasMoreOrders>false</HasMoreOrders><ReturnedOrderCountActual>1</ReturnedOrderCountActual><OrderArray><Order><OrderID>'+modern+'</OrderID><BuyerUserID>'+buyer.username+'</BuyerUserID><SellerUserID>FixtureSeller</SellerUserID><EIASToken>StableFixtureToken</EIASToken></Order></OrderArray></GetOrdersResponse>',{headers:{'content-type':'text/xml'}});
  }
  return fakeFetch(url,init);
 };
 const actual=createHandler(k=>cfg[k],stableFetch,()=>Date.parse('2026-12-16T09:00:00Z'));
 const ordinary=await actual(req({action:'privacyIdentityCoverage'}));assert.equal(ordinary.status,200);assert.equal(tradingCalls,0);assert.equal((await ordinary.json()).stableEvidence,undefined);
 const stable=await actual(req({action:'privacyStableIdentityCoverage'}));assert.equal(stable.status,200);
 const reportStable=await stable.json();assert.equal(tradingCalls,1);assert.equal(matchCalls,3);assert.equal(reportStable.counts.exact,1);assert.equal(reportStable.counts.unavailable,1);
 assert.equal(reportStable.stableEvidence.eligible,1);assert.equal(reportStable.stableEvidence.stableObserved,1);assert.equal(reportStable.stableEvidence.matchingNotifications,1);assert.equal(reportStable.stableEvidence.mayClose,false);assert.equal(reportStable.mayActivate,false);
 assert(!JSON.stringify(reportStable).includes(modern));assert(!JSON.stringify(reportStable).includes('StableFixtureToken'));assert(!JSON.stringify(reportStable).includes(stableKey));
 sellerMatches=false;assert.equal((await actual(req({action:'privacyStableIdentityCoverage'}))).status,403);assert.equal(tradingCalls,1);
 sellerMatches=true;assert.equal((await actual(req({action:'privacyStableIdentityCoverage',refs:[modern]}))).status,403);assert.equal(tradingCalls,1);
 const held=await actual(req({action:'privacyCaptureStableIdentity'}));assert.equal(held.status,200);assert.equal((await held.json()).captureEvidence.status,'privacy-match-held');assert.equal(captureCalls,0);
 privacyMatch=false;
 const captured=await actual(req({action:'privacyCaptureStableIdentity'}));assert.equal(captured.status,200);const cr=await captured.json();assert.equal(cr.captureEvidence.inserted,1);assert.equal(cr.mayClose,false);assert.equal(captureCalls,1);
 assert(!JSON.stringify(cr).includes(stableKey));assert(!JSON.stringify(cr).includes(modern));
 const replay=await actual(req({action:'privacyCaptureStableIdentity'}));assert.equal(replay.status,200);assert.equal((await replay.json()).captureEvidence.inserted,0);assert.equal(captureCalls,2);
 const postCapture=await actual(req({action:'privacyStableIdentityCoverage'}));assert.equal(postCapture.status,200);const post=await postCapture.json();assert.equal(post.stableEvidence.eligible,1);assert.equal(post.stableEvidence.savedKeyConflicts,0);
 linkKeys=[usernameKey,buyerHashes(salt,{eiasToken:'ConflictingToken'})[0]];
 const conflict=await actual(req({action:'privacyCaptureStableIdentity'}));assert.notEqual(conflict.status,200);assert.equal(captureCalls,2);
 sellerMatches=false;assert.equal((await actual(req({action:'privacyCaptureStableIdentity'}))).status,403);assert.equal(captureCalls,2);
 sellerMatches=true;assert.equal((await actual(req({action:'privacyCaptureStableIdentity',rows:[{ref:modern,eiasKey:stableKey}]}))).status,403);assert.equal(captureCalls,2);
 console.log('Stable capture integrated HTTP: matched notifications held, complete server-generated linkage, replay idempotence, post-capture namespace compatibility, conflict and caller-supplied evidence rejected.');
 console.log('Actual v39-composed stable coverage HTTP action: existing coverage unchanged, exact modern order and username proof, fixed Trading read, separate matching count, unauthorised/foreign-reference denial and aggregate-only response passed.');
 console.log('Actual coverage HTTP action: authenticated seller success, seller/admin mismatch rejection, arbitrary-reference rejection and aggregate-only response passed');
 console.log('Coverage adapter: exact seller-reference matching, missing/duplicate/paginated/failed evidence, typed presence, snapshot drift, data minimisation and unauthenticated denial passed');
}finally{await rm(folder,{recursive:true,force:true});}
