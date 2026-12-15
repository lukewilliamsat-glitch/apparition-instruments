import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chooseNew,makeProof,reviewNew} from './autonomy-import-plan.mjs';
import {createHandler} from './handler.mjs';
const now=Date.parse('2026-12-15T12:04:00Z'),cutover=now-3*86400000,job='11111111-1111-4111-8111-111111111111',actor='22222222-2222-4222-8222-222222222222',secret='a'.repeat(64);
const gbp=value=>({currency:'GBP',value});
const overview={catalogue:[{listing:'123456789',sku:'FIXTURE-CAP',target:'fixture-cap',units:1}],mappings:[]};
const raw={orderId:'12-12345-12345',legacyOrderId:'legacy-fixture',creationDate:new Date(now-3600000).toISOString(),orderPaymentStatus:'PAID',orderFulfillmentStatus:'NOT_STARTED',cancelStatus:{cancelState:'NONE_REQUESTED'},pricingSummary:{total:gbp('3.99'),deliveryCost:gbp('0.00'),priceSubtotal:gbp('3.99'),priceDiscount:gbp('0.00'),tax:gbp('0.00')},paymentSummary:{refunds:[],payments:[{paymentStatus:'PAID',paymentDate:new Date(now-3500000).toISOString()}]},buyer:{username:'fixture-buyer'},lineItems:[{lineItemId:'fixture-line',legacyItemId:'123456789',sku:'FIXTURE-CAP',title:'Fixture cap',quantity:1,lineItemCost:gbp('3.99'),lineItemFulfillmentStatus:'NOT_STARTED'}],fulfillmentStartInstructions:[{shippingStep:{shipTo:{fullName:'Fixture buyer',contactAddress:{addressLine1:'Fixture address',postalCode:'AA1 1AA',countryCode:'GB'}}}}]};
const selected=chooseNew([raw],[],overview,cutover,now);assert.equal(selected.length,1);
const proof=makeProof(selected[0],raw,overview,cutover,now,job,secret);assert.equal(proof.mode,'new');assert.equal(proof.document.feesComplete,false);assert.equal(proof.document.fees[0].state,'unknown');assert.equal(proof.document.fees[0].actualMinor,null);assert.equal(proof.order.items[0].productId,'fixture-cap');assert.equal(proof.keys.length,1);
assert.equal(makeProof(selected[0],{...raw,orderPaymentStatus:'PENDING'},overview,cutover,now,job,secret),null);
assert.equal(makeProof(selected[0],raw,overview,cutover,now,job,''),null);
assert.equal(chooseNew([raw],[{external_reference:'LEGACY-FIXTURE'}],overview,cutover,now).length,0);
assert.equal(chooseNew([raw,raw],[],overview,cutover,now).length,0);
assert.equal(reviewNew({...raw,creationDate:new Date(cutover-1).toISOString()},overview,cutover,now),null);
assert.equal(reviewNew({...raw,orderFulfillmentStatus:'FULFILLED'},overview,cutover,now),null);
assert.equal(reviewNew({...raw,cancelStatus:{cancelState:'CANCEL_REQUESTED'}},overview,cutover,now),null);
assert.equal(reviewNew({...raw,lineItems:[{...raw.lineItems[0],sku:'OTHER'}]},overview,cutover,now),null);
assert.equal(chooseNew(Array.from({length:8},(_,i)=>({...raw,orderId:'sale-'+i,legacyOrderId:'legacy-'+i})),[],overview,cutover,now).length,5);
const config={SUPABASE_SERVICE_ROLE_KEY:'fixture-backend',EBAY116_CLIENT_ID:'fixture',EBAY116_CLIENT_SECRET:'fixture',EBAY116_RUNAME:'fixture',EBAY116_SELLER:'fixture-seller',EBAY116_DELETION_ENABLED:'true',EBAY116_DELETION_SALT:secret,EBAY116_DELETION_VERIFICATION_TOKEN:'b'.repeat(32),EBAY116_ACTIVATION_APPROVED:'true',EBAY116_CUTOVER:new Date(cutover).toISOString()};
let commits=[],finishes=[],provider=[],local=[],changed=false,identity='fixture-seller',claim=true;
const handler=createHandler(k=>config[k],async(url,options)=>{
 const u=new URL(url);
 if(u.hostname==='acdxpxvksvdwfajntzfx.supabase.co'){
  const b=JSON.parse(options.body);
  if(u.pathname.endsWith('/marketplace116b_operational')&&b.p_action==='scheduler-hash')return Response.json(createHash('sha256').update(secret).digest('hex'));
  if(u.pathname.endsWith('/marketplace116a_job')){if(b.p_action==='begin')return Response.json(claim?{actor,operation:'Order import'}:null);if(b.p_action==='finish'){finishes.push(b.p_code);return Response.json(true);}}
  if(u.pathname.endsWith('/marketplace116b_privacy_operator')&&b.p_action==='status')return Response.json({testVerified:true,pending:0});
  if(u.pathname.endsWith('/marketplace116_server')){
   if(b.p_action==='connection')return Response.json({subject:'fixture-seller',expiresAt:new Date(now+86400000).toISOString()});
   if(b.p_action==='token')return Response.json('fixture-refresh');
   if(b.p_action==='overview')return Response.json(overview);
   if(b.p_action==='locals')return Response.json(local);
  }
  if(u.pathname.endsWith('/marketplace116a_autonomy_import')){assert.equal(b.p_job,job);assert.equal(b.p_subject,'fixture-seller');assert.deepEqual(b.p_proof,proof);commits.push(b);return Response.json({state:'imported'});}
  throw Error('Unexpected fixture RPC '+u.pathname+' '+b.p_action);
 }
 if(u.hostname==='api.ebay.com'&&u.pathname==='/identity/v1/oauth2/token')return Response.json({access_token:'fixture-access',expires_in:3600});
 assert.equal(options.method,'GET');provider.push(u.pathname);
 if(u.hostname==='apiz.ebay.com'&&u.pathname==='/commerce/identity/v1/user')return Response.json({userId:identity,username:'fixture-seller',registrationMarketplaceId:'EBAY_GB'});
 if(u.hostname==='api.ebay.com'&&u.pathname==='/sell/fulfillment/v1/order')return Response.json({orders:[u.searchParams.has('orderIds')&&changed?{...raw,orderPaymentStatus:'PENDING'}:raw]});
 throw Error('Unexpected provider path');
},()=>now,{scheduled:true});
const trigger=key=>handler(new Request('https://scheduler.invalid',{method:'POST',headers:{'x-marketplace-scheduler':key},body:JSON.stringify({job})}));
assert.equal((await trigger('b'.repeat(64))).status,401);assert.equal(provider.length,0);
claim=false;assert.equal((await trigger(secret)).status,204);assert.equal(provider.length,0);claim=true;
assert.equal((await trigger(secret)).status,204);assert.equal(commits.length,1);assert.equal(finishes.at(-1),'OK');
local=[{external_reference:raw.orderId}];assert.equal((await trigger(secret)).status,204);assert.equal(commits.length,1);local=[];
changed=true;assert.equal((await trigger(secret)).status,204);assert.equal(commits.length,1);assert.notEqual(finishes.at(-1),'OK');changed=false;
identity='wrong';assert.equal((await trigger(secret)).status,204);assert.equal(commits.length,1);assert.notEqual(finishes.at(-1),'OK');
console.log('AUTONOMY import worker: exact current review, bounded new paid order selection, duplicates, seller, fresh reread, missing fee and no external writes passed.');
