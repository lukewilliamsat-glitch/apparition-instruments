import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const read=n=>readFile(new URL(n,import.meta.url),'utf8');
const v=JSON.parse(await read('edge-full-release-candidate.json')).packages.marketplace116;
const folder=await mkdtemp(join(tmpdir(),'nexus-coverage-'));
try{
 for(const [name,content] of Object.entries({...v.originals,...v.replacements,'handler.mjs':await read('resolution-coverage-handler.mjs'),'resolution-coverage.mjs':await read('resolution-coverage.mjs')}))await writeFile(join(folder,name),content);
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
 console.log('Actual coverage HTTP action: authenticated seller success, seller/admin mismatch rejection, arbitrary-reference rejection and aggregate-only response passed');
 console.log('Coverage adapter: exact seller-reference matching, missing/duplicate/paginated/failed evidence, typed presence, snapshot drift, data minimisation and unauthenticated denial passed');
}finally{await rm(folder,{recursive:true,force:true});}
