import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const load=n=>import('./'+n);
 const {createHandler}=await load('handler.mjs'),{buyerHashes}=await load('deletion.mjs'),{completeNewSaleIdentity}=await load('new-sale-identity.mjs');
 const actor='00000000-0000-4000-8000-000000000001',job='00000000-0000-4000-8000-000000000002',secret='a'.repeat(64),salt='fixture_salt_not_a_real_secret_000001',ref='01-12345-12345';
 const now=Date.parse('2026-12-16T10:00:00Z'),seller={registrationMarketplaceId:'EBAY_GB',username:'FixtureSeller',userId:'FixtureSellerId'};
 const gb=value=>({currency:'GBP',value:String(value)});
 const base={orderId:ref,creationDate:new Date(now-3600000).toISOString(),buyer:{username:'FixtureUser'},orderPaymentStatus:'PAID',orderFulfillmentStatus:'NOT_STARTED',cancelStatus:{cancelState:'NONE_REQUESTED'},lineItems:[{lineItemId:'FixtureLine1',legacyItemId:'123456789012',title:'Synthetic component',sku:'FIXTURE-CAP',quantity:1,lineItemFulfillmentStatus:'NOT_STARTED',lineItemCost:gb('7.49')}],pricingSummary:{total:gb('8.49'),priceSubtotal:gb('7.49'),deliveryCost:gb('1.00'),priceDiscount:gb('0.00'),tax:gb('0.00')},paymentSummary:{refunds:[],payments:[{paymentStatus:'PAID',paymentDate:new Date(now-3600000).toISOString()}]},fulfillmentStartInstructions:[{shippingStep:{shipTo:{fullName:'Fixture Recipient',contactAddress:{addressLine1:'Synthetic Road',city:'Fixture City',postalCode:'ZZ1 1ZZ',countryCode:'GB'}}}}]};
 const overview={catalogue:[{listing:'123456789012',sku:'FIXTURE-CAP',target:'fixture-component',units:1}],mappings:[]};
 const cfg={SUPABASE_ANON_KEY:'fixture-anon',SUPABASE_SERVICE_ROLE_KEY:'fixture-service',EBAY116_CLIENT_ID:'fixture-client',EBAY116_CLIENT_SECRET:'fixture-secret',EBAY116_RUNAME:'fixture-runame',EBAY116_SELLER:seller.username,EBAY116_CUTOVER:new Date(now-86400000).toISOString(),EBAY116_DELETION_ENABLED:'true',EBAY116_DELETION_SALT:salt,EBAY116_DELETION_VERIFICATION_TOKEN:'b'.repeat(32)};
 const request=(body,headers={})=>new Request('https://fixture.invalid',{method:'POST',headers,body:JSON.stringify(body)});
 const run=async({pending=0,scopeReady=true,heldByPrivacy=false,mode='stable',op='Order import',revisit=false,first=base,second=first,claimed=true,clock=now}={})=>{
  let reads=0,trade=0,commit=0,finish=null,proof=null;const cleared=[],flagged=[];
  const fake=async(url,init={})=>{
   const u=new URL(url);
   if(u.hostname==='acdxpxvksvdwfajntzfx.supabase.co'){
    const b=JSON.parse(init.body);
    if(u.pathname.endsWith('/marketplace116b_operational')&&b.p_action==='scheduler-hash')return Response.json(createHash('sha256').update(secret).digest('hex'));
    if(u.pathname.endsWith('/marketplace116a_job')&&b.p_action==='begin')return Response.json(claimed?{actor,operation:op}:null);
    if(u.pathname.endsWith('/marketplace116a_job')&&b.p_action==='finish'){finish=b.p_code;return Response.json(true);}
    if(u.pathname.endsWith('/marketplace116a_admin')){
     if(b.p_action==='overview')return Response.json({issues:revisit?[{ref,kind:'order-review',issue_key:'order:'+ref,detail:'Cancellation requires review'}]:[]});
     if(b.p_action==='issueResolve'){cleared.push(...(b.p_data.keys??[]));return Response.json(true);}
     if(b.p_action==='issueUpsert'){flagged.push(...b.p_data.rows);return Response.json(true);}
    }
    if(u.pathname.endsWith('/marketplace116_server')){
     if(['syncStart','syncEnd'].includes(b.p_action))return Response.json(true);
     if(b.p_action==='connection')return Response.json({subject:seller.userId,expiresAt:'2028-01-01T00:00:00Z'});
     if(b.p_action==='overview')return Response.json(overview);
     if(b.p_action==='locals'&&op==='Listing stock')return Response.json([{external_reference:ref}]);
     if(b.p_action==='token')return Response.json('fixture-refresh');
     if(b.p_action==='locals')return Response.json([]);
    }
    if(u.pathname.endsWith('/marketplace116b_privacy_operator'))return Response.json({pending,testVerified:true,scopeReady});
    if(u.pathname.endsWith('/marketplace116a_autonomy_import')){commit++;proof=b.p_proof;assert.equal(b.p_subject,seller.userId);return Response.json({state:heldByPrivacy?'privacy-held':'imported'});}
    if(u.pathname.endsWith('/nexus_outbound')){
     assert.equal(b.p_job,job);assert.equal(b.p_subject,seller.userId);
     if(b.p_action==='read')return Response.json(op==='Dispatch'?[]:[{key:'fixture',listing:'123456789012',sku:'FIXTURE-CAP',units:1,quantity:10,target:'fixture-component'}]);
     if(b.p_action==='report'&&b.p_data.held===0)return Response.json(true);
    }
    throw Error('Unexpected fixture RPC');
   }
   if(u.hostname==='api.ebay.com'&&u.pathname==='/identity/v1/oauth2/token')return Response.json({access_token:'fixture-token',expires_in:7200});
   if(u.hostname==='apiz.ebay.com'&&u.pathname==='/commerce/identity/v1/user')return Response.json(seller);
   if(u.hostname==='api.ebay.com'&&u.pathname==='/sell/fulfillment/v1/order'){reads++; return Response.json({orders:u.searchParams.has('orderIds')?(second?[second]:[]):(revisit?[]:[first])});}
   if(u.hostname==='api.ebay.com'&&u.pathname==='/ws/api.dll'){
    if(init.headers['X-EBAY-API-CALL-NAME']==='GetItem')return new Response('<GetItemResponse xmlns="urn:ebay:apis:eBLBaseComponents"><Ack>Success</Ack><Item><ItemID>123456789012</ItemID><Seller><UserID>FixtureSeller</UserID></Seller><Site>UK</Site><ListingType>FixedPriceItem</ListingType><SKU>FIXTURE-CAP</SKU><Quantity>12</Quantity><SellingStatus><QuantitySold>2</QuantitySold><ListingStatus>Active</ListingStatus></SellingStatus></Item></GetItemResponse>');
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
  return {reads,trade,commit,finish,proof,flagged,cleared};
 };
 const expected=buyerHashes(salt,{username:base.buyer.username,eiasToken:'FixtureEIAS'});
 const success=await run();assert.equal(success.commit,1);assert.equal(success.trade,1);assert.deepEqual(success.proof.keys,expected);assert.equal(success.proof.document.feesComplete,false);
 const direct={...base,buyer:{username:'FixtureUser',userId:'FixtureStableId'}};
 const d=await run({first:direct});assert.equal(d.trade,0);assert.equal(d.commit,1);assert.deepEqual(d.proof.keys,buyerHashes(salt,direct.buyer));
 for(const mode of ['denied','wrong-buyer','wrong-seller','missing-token']){const a=await run({mode});assert.equal(a.commit,0,mode);assert.equal(a.trade,1);assert.notEqual(a.finish,'OK');}
 const mismatch=await run({second:{...base,buyer:{username:'ChangedUser'}}});assert.equal(mismatch.trade,0);assert.equal(mismatch.commit,0);
 for(const pending of [1,null]){const held=await run({pending,scopeReady:false});assert.equal(held.commit,0);assert.equal(held.trade,0);assert.equal(held.reads,0);}
 const unrelated=await run({pending:15829});assert.equal(unrelated.commit,1);assert.equal(unrelated.finish,'OK');
 const matching=await run({pending:15829,heldByPrivacy:true});assert.equal(matching.commit,1);assert.equal(matching.finish,'OK');
 const noLease=await run({claimed:false});assert.equal(noLease.commit,0);assert.equal(noLease.trade,0);
 const expired=await completeNewSaleIdentity({candidates:[{ref,proof:{order:{externalReference:ref},keys:buyerHashes(salt,base.buyer)},buyer:base.buyer}],readStable:async()=>({status:'retired',rows:[]}),salt,seller});assert.equal(expired.size,0);
 const explicitId=await completeNewSaleIdentity({candidates:[{ref,proof:{order:{externalReference:ref},keys:buyerHashes(salt,direct.buyer)},buyer:direct.buyer}],readStable:async()=>{throw Error('No retired API call permitted')},salt,seller});assert.equal(explicitId.size,1);
 console.log('Scheduled import integration: stable EIAS augmentation, direct immutable field, two-read mismatch, seller mismatch, missing token, permission denial, pending and unknown privacy holds, no lease and retired bridge deferral passed. No real provider or database request.');

 const reader={op:'Order retrieval',pending:1};
 const normal=await run(reader);
 assert.equal(normal.finish,'OK');assert.equal(normal.commit,0);assert.equal(normal.reads,1);assert.equal(normal.flagged.length,0);assert.deepEqual(normal.cleared,['order:'+ref]);
 for(const state of ['CANCEL_REQUESTED','CANCELED',null,'NONE']){
  const input={...base,cancelStatus:{cancelState:state}};
  const held=await run({...reader,first:input});
  assert.equal(held.finish,'OK');assert.equal(held.cleared.length,0);assert.equal(held.flagged.length,1);
  const previous=await run({...reader,revisit:true,second:input});
  assert.equal(previous.reads,2);assert.deepEqual(previous.cleared,[]);
 }
 const rechecked=await run({...reader,revisit:true});
 assert.deepEqual(rechecked.cleared,['order:'+ref]);assert.equal(rechecked.reads,2);assert.equal(rechecked.commit,0);
 for(const second of [null,{...base,orderId:'01-12345-54321'},{...base,orderPaymentStatus:'UNPAID'},
    {...base,cancelStatus:{cancelState:'NONE_REQUESTED',cancelRequests:[{}]}}]){
   const unresolved=await run({...reader,revisit:true,second});
   assert.equal(unresolved.finish,'OK');assert.equal(unresolved.reads,2);assert.deepEqual(unresolved.cleared,[]);
 }
 console.log('Scheduled retrieval and bounded cancellation review passed. No provider or commercial mutation.');
 const inconsistent={...base,cancelStatus:{cancelState:'NONE_REQUESTED',cancelRequests:[{}]}};
 assert.equal((await run({...reader,first:inconsistent})).flagged.length,1);
 assert.equal((await run({first:inconsistent})).commit,0);
 assert.equal((await run({second:inconsistent})).commit,0);

const pair={listing:'128216323533',sku:'AI-CAP-CDE-225P-473J-M02',target:'cde-047',units:2,issue:'Requires an eligible measured matched set'};
overview.catalogue.push(pair);
for(const quantity of [1,2,3]){
 const total=(quantity*749/100).toFixed(2);
 const order={...direct,lineItems:[{...base.lineItems[0],legacyItemId:pair.listing,sku:pair.sku,quantity,lineItemCost:gb(total)}],
 pricingSummary:{...base.pricingSummary,priceSubtotal:gb(total),total:gb((Number(total)+1).toFixed(2))}};
 const result=await run({first:order});
 assert.equal(result.commit,1);assert.equal(result.proof.lines[0].qty,quantity);
 assert.equal(result.proof.order.items[0].quantity,2*quantity);
 assert.equal(result.proof.document.lines[0].quantity,2*quantity);
 assert.equal(result.proof.order.items[0].lineTotal,quantity*749);
 assert.equal(result.proof.total,quantity*749+100);
}
console.log('One, two and three eBay pairs import as two, four and six physical units with exact totals.');
for(const op of ['Dispatch','Listing stock']){
 const r=await run({op,first:direct});
 assert.equal(r.finish,'OK');assert.equal(r.commit,0);
}
console.log('Authenticated scheduler routed both outbound operations to their service-only job reports.');
