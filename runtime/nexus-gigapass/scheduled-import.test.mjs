import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const read=n=>readFile(new URL(n,import.meta.url),'utf8');
const p=JSON.parse(await read('../../docs/architecture/nexus-privacy-integrity/edge-full-release-candidate.json')).packages['marketplace116a-jobs'];
const dir=await mkdtemp(join(tmpdir(),'nexus-forward-import-'));
try{
 for(const [name,content] of Object.entries({...p.originals,...p.replacements,'handler.mjs':await read('jobs-handler-candidate.mjs'),'new-sale-identity.mjs':await read('new-sale-identity.mjs'),'saxes-local.mjs':await read('saxes-local.mjs'),'trading-stable-evidence.mjs':await read('../nexus-resolution-stable/trading-stable-evidence.mjs')}))await writeFile(join(dir,name),content);
 const load=n=>import(pathToFileURL(join(dir,n)).href);
 const {createHandler}=await load('handler.mjs'),{buyerHashes}=await load('deletion.mjs'),{completeNewSaleIdentity}=await load('new-sale-identity.mjs');
 const actor='00000000-0000-4000-8000-000000000001',job='00000000-0000-4000-8000-000000000002',secret='a'.repeat(64),salt='fixture_salt_not_a_real_secret_000001',ref='01-12345-12345';
 const now=Date.parse('2026-12-16T10:00:00Z'),seller={registrationMarketplaceId:'EBAY_GB',username:'FixtureSeller',userId:'FixtureSellerId'};
 const gb=value=>({currency:'GBP',value:String(value)});
 const base={orderId:ref,creationDate:new Date(now-3600000).toISOString(),buyer:{username:'FixtureUser'},orderPaymentStatus:'PAID',orderFulfillmentStatus:'NOT_STARTED',cancelStatus:{cancelState:'NONE_REQUESTED'},lineItems:[{lineItemId:'FixtureLine1',legacyItemId:'123456789012',title:'Synthetic component',sku:'FIXTURE-CAP',quantity:1,lineItemFulfillmentStatus:'NOT_STARTED',lineItemCost:gb('7.49')}],pricingSummary:{total:gb('8.49'),priceSubtotal:gb('7.49'),deliveryCost:gb('1.00'),priceDiscount:gb('0.00'),tax:gb('0.00')},paymentSummary:{refunds:[],payments:[{paymentStatus:'PAID',paymentDate:new Date(now-3600000).toISOString()}]},fulfillmentStartInstructions:[{shippingStep:{shipTo:{fullName:'Fixture Recipient',contactAddress:{addressLine1:'Synthetic Road',city:'Fixture City',postalCode:'ZZ1 1ZZ',countryCode:'GB'}}}}]};
 const overview={catalogue:[{listing:'123456789012',sku:'FIXTURE-CAP',target:'fixture-component',units:1}],mappings:[]};
 const cfg={SUPABASE_ANON_KEY:'fixture-anon',SUPABASE_SERVICE_ROLE_KEY:'fixture-service',EBAY116_CLIENT_ID:'fixture-client',EBAY116_CLIENT_SECRET:'fixture-secret',EBAY116_RUNAME:'fixture-runame',EBAY116_SELLER:seller.username,EBAY116_CUTOVER:new Date(now-86400000).toISOString(),EBAY116_DELETION_ENABLED:'true',EBAY116_DELETION_SALT:salt,EBAY116_DELETION_VERIFICATION_TOKEN:'b'.repeat(32)};
 const request=(body,headers={})=>new Request('https://fixture.invalid',{method:'POST',headers,body:JSON.stringify(body)});
 const run=async({pending=0,mode='stable',first=base,second=first,claimed=true,clock=now}={})=>{
  let reads=0,trade=0,commit=0,finish=null,proof=null;
  const fake=async(url,init={})=>{
   const u=new URL(url);
   if(u.hostname==='acdxpxvksvdwfajntzfx.supabase.co'){
    const b=JSON.parse(init.body);
    if(u.pathname.endsWith('/marketplace116b_operational')&&b.p_action==='scheduler-hash')return Response.json(createHash('sha256').update(secret).digest('hex'));
    if(u.pathname.endsWith('/marketplace116a_job')&&b.p_action==='begin')return Response.json(claimed?{actor,operation:'Order import'}:null);
    if(u.pathname.endsWith('/marketplace116a_job')&&b.p_action==='finish'){finish=b.p_code;return Response.json(true);}
    if(u.pathname.endsWith('/marketplace116_server')){
     if(b.p_action==='connection')return Response.json({subject:seller.userId,expiresAt:'2028-01-01T00:00:00Z'});
     if(b.p_action==='overview')return Response.json(overview);
     if(b.p_action==='token')return Response.json('fixture-refresh');
     if(b.p_action==='locals')return Response.json([]);
    }
    if(u.pathname.endsWith('/marketplace116b_privacy_operator'))return Response.json({pending,testVerified:true});
    if(u.pathname.endsWith('/marketplace116a_autonomy_import')){commit++;proof=b.p_proof;assert.equal(b.p_subject,seller.userId);return Response.json({state:'imported'});}
    throw Error('Unexpected fixture RPC');
   }
   if(u.hostname==='api.ebay.com'&&u.pathname==='/identity/v1/oauth2/token')return Response.json({access_token:'fixture-token',expires_in:7200});
   if(u.hostname==='apiz.ebay.com'&&u.pathname==='/commerce/identity/v1/user')return Response.json(seller);
   if(u.hostname==='api.ebay.com'&&u.pathname==='/sell/fulfillment/v1/order'){reads++;return Response.json({orders:[u.searchParams.has('orderIds')?second:first]});}
   if(u.hostname==='api.ebay.com'&&u.pathname==='/ws/api.dll'){
    trade++;assert.equal(init.headers['X-EBAY-API-CALL-NAME'],'GetOrders');assert(init.body.includes('<OrderID>'+ref+'</OrderID>'));
    if(mode==='denied')return new Response(null,{status:403});
    const user=mode==='wrong-buyer'?'OtherUser':first.buyer.username;
    const who=mode==='wrong-seller'?'OtherSeller':seller.username;
    const token=mode==='missing-token'?'':'<EIASToken>FixtureEIAS</EIASToken>';
    return new Response('<GetOrdersResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Success</Ack><HasMoreOrders>false</HasMoreOrders><ReturnedOrderCountActual>1</ReturnedOrderCountActual><OrderArray><Order><OrderID>'+ref+'</OrderID><BuyerUserID>'+user+'</BuyerUserID><SellerUserID>'+who+'</SellerUserID>'+token+'</Order></OrderArray></GetOrdersResponse>',{headers:{'content-type':'text/xml'}});
   }
   throw Error('Network outside fixture');
  };
  const handler=createHandler(k=>cfg[k],fake,()=>clock,{scheduled:true});
  const denied=await handler(request({job}));assert.equal(denied.status,401);
  const response=await handler(request({job},{'x-marketplace-scheduler':secret}));
  assert.equal(response.status,204);
  return {reads,trade,commit,finish,proof};
 };
 const expected=buyerHashes(salt,{username:base.buyer.username,eiasToken:'FixtureEIAS'});
 const success=await run();assert.equal(success.commit,1);assert.equal(success.trade,1);assert.deepEqual(success.proof.keys,expected);assert.equal(success.proof.document.feesComplete,false);
 const direct={...base,buyer:{username:'FixtureUser',userId:'FixtureStableId'}};
 const d=await run({first:direct});assert.equal(d.trade,0);assert.equal(d.commit,1);assert.deepEqual(d.proof.keys,buyerHashes(salt,direct.buyer));
 for(const mode of ['denied','wrong-buyer','wrong-seller','missing-token']){const a=await run({mode});assert.equal(a.commit,0,mode);assert.equal(a.trade,1);assert.notEqual(a.finish,'OK');}
 const mismatch=await run({second:{...base,buyer:{username:'ChangedUser'}}});assert.equal(mismatch.trade,0);assert.equal(mismatch.commit,0);
 for(const pending of [1,null]){const held=await run({pending});assert.equal(held.commit,0);assert.equal(held.trade,0);assert.equal(held.reads,0);}
 const noLease=await run({claimed:false});assert.equal(noLease.commit,0);assert.equal(noLease.trade,0);
 const expired=await completeNewSaleIdentity({candidates:[{ref,proof:{order:{externalReference:ref},keys:buyerHashes(salt,base.buyer)},buyer:base.buyer}],readStable:async()=>({status:'retired',rows:[]}),salt,seller});assert.equal(expired.size,0);
 const explicitId=await completeNewSaleIdentity({candidates:[{ref,proof:{order:{externalReference:ref},keys:buyerHashes(salt,direct.buyer)},buyer:direct.buyer}],readStable:async()=>{throw Error('No retired API call permitted')},salt,seller});assert.equal(explicitId.size,1);
 console.log('Scheduled import integration: stable EIAS augmentation, direct immutable field, two-read mismatch, seller mismatch, missing token, permission denial, pending and unknown privacy holds, no lease and retired bridge deferral passed. No real provider or database request.');
}finally{await rm(dir,{recursive:true,force:true});}
