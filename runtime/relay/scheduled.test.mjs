import {createHandler} from './handler.mjs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const now=Date.now(),job='00000000-0000-4000-8000-000000000088',key='a'.repeat(64);
const ref='00-00000-00001',seller='fixture',amount=value=>({currency:'GBP',value});
const raw={orderId:ref,orderPaymentStatus:'PAID',orderFulfillmentStatus:'FULFILLED',
 creationDate:new Date(now-3600000).toISOString(),buyer:{username:'must-not-leak'},cancelStatus:{cancelState:'NONE_REQUESTED'},
 pricingSummary:{total:amount('4.99'),deliveryCost:amount('0.00')},
 lineItems:[{lineItemId:'id',sku:'SKU',legacyItemId:'999999',lineItemFulfillmentStatus:'FULFILLED',quantity:1,lineItemCost:amount('4.99')}]};
const env={EBAY116_CLIENT_ID:'fixture',EBAY116_CLIENT_SECRET:'fixture',EBAY116_RUNAME:'fixture',EBAY116_SELLER:seller,
 EBAY116_DELETION_ENABLED:'true',EBAY116_DELETION_SALT:'s'.repeat(40),EBAY116_DELETION_VERIFICATION_TOKEN:'t'.repeat(40),
 EBAY116_CUTOVER:new Date(now-259200000).toISOString(),SUPABASE_SERVICE_ROLE_KEY:'fixture'};
for(const mode of ['verified','missing','changed','provider-failure','database-failure','seller','privacy','denied']){
 const calls=[],unexpected=[],proofs=[],outcomes=[],issues=[];
 const fake=async(url,options)=>{
  const u=new URL(url),op=u.pathname.split('/').at(-1);
  if(u.pathname.startsWith('/rest/v1/rpc/')){
   const v=JSON.parse(options.body);
   calls.push(op+' '+(v.p_action||''));
   if(op==='marketplace116b_operational'&&v.p_action==='scheduler-hash')return Response.json(createHash('sha256').update(key).digest('hex'));
   if(op==='marketplace116a_job'){
    if(v.p_action==='begin')return Response.json({operation:'Order import',actor:job});
    outcomes.push(v.p_code);return Response.json(true);
   }
   if(op==='marketplace116b_privacy_operator')return Response.json({scopeReady:mode!=='privacy',testVerified:true});
   if(op==='marketplace116_server'){
    if(v.p_action==='connection')return Response.json({subject:seller,expiresAt:new Date(now+86400000).toISOString()});
    if(v.p_action==='overview')return Response.json({catalogue:[],mappings:[]});
    if(v.p_action==='token')return Response.json('fixture');
    if(v.p_action==='locals')return Response.json(mode==='missing'?[]:[{id:job,status:'pending',external_reference:ref,total_pence:499,delivery_pence:0,payment_status:'paid',refunded_pence:0}]);
   }
   if(op==='marketplace116a_fulfilment_watch'){
    proofs.push(v);
    if(mode==='database-failure')return new Response(null,{status:409});
    return Response.json({checked:v.p_rows.length});
   }
   if(op==='marketplace116a_admin'&&v.p_action==='issueUpsert'){issues.push(v);return Response.json(true);}
  }
  if(op==='token'&&options.method==='POST')return Response.json({access_token:'fixture',expires_in:7000});
  if(op==='user'&&options.method==='GET')return Response.json({userId:mode==='seller'?'another':seller,username:seller,registrationMarketplaceId:'EBAY_GB'});
  if(op==='order'&&options.method==='GET'){
   const exact=u.searchParams.get('orderIds');
   calls.push(exact?'exact':'page');
   if(exact&&exact!==ref)unexpected.push('wrong reference');
   if(exact&&mode==='provider-failure')return new Response(null,{status:503});
   return Response.json({orders:[exact&&mode==='changed'?{...raw,orderPaymentStatus:'FULLY_REFUNDED'}:raw]});
  }
  unexpected.push(op);throw Error('Unapproved operation');
 };
 const handler=createHandler(k=>env[k],fake,()=>now,{scheduled:true});
 const response=await handler(new Request('https://fixture.test',{method:'POST',body:JSON.stringify({job}),headers:mode==='denied'?{}:{'x-marketplace-scheduler':key}}));
 assert.deepEqual(unexpected,[]);assert.equal(response.status,mode==='denied'?401:204);
 if(mode==='denied'){assert.equal(calls.length,0);continue;}
 if(['privacy','seller'].includes(mode)){assert(!calls.includes('page'));assert.notEqual(outcomes[0],'OK');continue;}
 assert.deepEqual(outcomes,['OK'],calls.join(','));
 assert.equal(calls.filter(x=>x==='exact').length,mode==='missing'?0:1);
 assert.equal(issues.length,mode.includes('failure')?1:0);
 if(mode!=='provider-failure'){
  assert.equal(proofs.length,1);assert.equal(proofs[0].p_subject,seller);assert.equal(proofs[0].p_job,job);
  assert.equal(proofs[0].p_rows[0].reason,mode==='missing'?'missing':mode==='changed'?'conflict':'verified');
 }else assert.equal(proofs.length,0);
 assert(!JSON.stringify([proofs,issues]).includes('must-not-leak'));
}
console.log('PASS scheduled handler with verified, missing, conflicting, unavailable, denied and wrong-seller responses');
