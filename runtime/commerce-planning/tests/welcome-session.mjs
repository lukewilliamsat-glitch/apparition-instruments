// The shipped Edge checkout orchestrator, with all outbound calls injected.
// Simulated provider and database only. No network, orders, emails or payment.
import assert from 'node:assert/strict';
import {startCheckout} from '../../welcome-first-order/checkout/create-checkout/index.ts';
globalThis.fetch=()=>{throw Error('Network transport disabled');};
const customerId='10000000-0000-4000-8000-000000000001',id='20000000-0000-4000-8000-000000000001';
const reference='AI-900001',binding='b'.repeat(64),account='acct_1UJUR9I4E9fIeEmD';
const config={
 SUPABASE_URL:'https://acdxpxvksvdwfajntzfx.supabase.co',
 SUPABASE_SERVICE_ROLE_KEY:'fixture',SUPABASE_ANON_KEY:'synthetic',
 STRIPE_SECRET_KEY:'sk_live_'+'fixture',UNITY92_CHECKOUT:'enabled'
};
const env={get:key=>config[key]};
const input={requestId:id,quoteId:'a'.repeat(64),code:'APPARITION10',deliveryMethod:'standard',expectedDeliveryPence:199,
 items:[{product:'component',sku:'TEST-22',quantity:1}]};
const receipt={id,reference,totalPence:558,deliveryService:{id:'standard',price:199,name:'UK delivery'}};
const order={id,reference,subtotal_pence:359,delivery_pence:199,total_pence:558,payment_status:'unpaid',status:'pending',
 owner_user_id:customerId,items:[{name:'Fixture capacitor',unitPrice:359,quantity:1}]};
const providerId='cs_live_'+'TestOnly1234567';
const reply=(payload,status=200)=>new Response(JSON.stringify(payload),{status});
for(const [scenario,status,created,attached] of [
 ['prepared',200,1,1],['reused',200,0,1],['expired',502,0,0],['wrong owner',409,0,0],
 ['price mismatch',502,1,0],['attachment refused',502,1,1],['unverified',401,0,0],['claim denied',409,0,0]
]){
 let creates=0,attaches=0,deadline=0,reads=0;
 const calls=[];
 const transport=async(url,options)=>{
  const path=new URL(url).pathname;calls.push(path);
  if(path==='/auth/v1/user')return reply({id:customerId,email:'buyer@example.test',email_confirmed_at:scenario==='unverified'?null:'2026-01-01',aud:'authenticated',role:'authenticated'});
  if(path.endsWith('/assert_store_accepting_orders'))return reply({store:{state:'OPEN'}});
  if(path==='/v1/account')return reply({id:account});
  if(path.endsWith('/coronation122b_checkout')){
   const body=JSON.parse(options.body);
   assert.equal(body.p_owner,'account:'+customerId);
   assert.equal(body.p_request.code,'APPARITION10');
   assert.equal(body.p_request.expectedDeliveryPence,199);
   if(scenario==='claim denied')return reply({},409);
   deadline=body.p_expiration-(scenario==='expired'?3000:0);
   return reply({...receipt,plan:{orderId:id,account,binding,currency:'GBP',mode:'live',expectedMinor:558,
     idempotencyKey:'apparition79/'+binding,expiration:deadline,sessionId:scenario==='reused'?providerId:null}});
  }
  if(path.endsWith('/orders'))return reply([{...order,owner_user_id:scenario==='wrong owner'?null:customerId}]);
  if(path==='/v1/checkout/sessions'||path==='/v1/checkout/sessions/'+providerId){
   if(options.method==='POST'){
    creates++;
    assert.equal(options.headers['Idempotency-Key'],'apparition79/'+binding);
    assert.equal(options.body.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'),'199');
    assert.equal(options.body.get('line_items[0][price_data][unit_amount]'),'359');
    assert.equal(options.body.get('expires_at'),String(deadline));
    assert.equal(options.body.get('metadata[dominion_binding]'),binding);
   }else reads++;
   return reply({id:providerId,livemode:true,url:'https://checkout.stripe.com/c/pay/test-only',
    status:'open',expires_at:deadline,metadata:{dominion_binding:binding},client_reference_id:id,
    amount_total:scenario==='price mismatch'?559:558,currency:'gbp'});
  }
  if(path.endsWith('/convergence92_attach')){
   attaches++;assert.deepEqual(JSON.parse(options.body),{p_order:id,p_binding:binding,p_session:providerId});
   return reply(scenario!=='attachment refused');
  }
  assert.fail('Unexpected transport '+path);
 };
 const request=new Request('https://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer '+'fixture'.repeat(6)},body:JSON.stringify(input)});
 const result=await startCheckout(request,env,transport);
 assert.equal(result.status,status,scenario);
 assert.equal(creates,created,scenario);assert.equal(attaches,attached,scenario);
 assert.equal(reads,Number(scenario==='reused'),scenario);
 const body=await result.json();
 if(status===200)assert.deepEqual(body,{url:'https://checkout.stripe.com/c/pay/test-only',reference,totalPence:558});
 else assert.equal('url' in body,false);
 if(scenario==='unverified')assert.deepEqual(calls,['/auth/v1/user']);
}
console.log('PASS WELCOME III eight isolated Edge checkout and session cases');
