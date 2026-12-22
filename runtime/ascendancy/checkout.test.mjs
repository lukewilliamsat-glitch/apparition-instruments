import assert from 'node:assert/strict';
import {startCheckout} from './checkout/create-checkout/index.ts';
const base='https://acdxpxvksvdwfajntzfx.supabase.co',account='acct_1UJUR9I4E9fIeEmD';
const id='00000000-0000-4000-8000-000000000001',binding='a'.repeat(64),expiration=Math.floor(Date.now()/1000)+2600;
const env={get:k=>({STRIPE_SECRET_KEY:'sk_live_fixture',SUPABASE_URL:base,SUPABASE_ANON_KEY:'fixture',SUPABASE_SERVICE_ROLE_KEY:'fixture',UNITY92_CHECKOUT:'enabled'})[k]};
const service={id:'locker',name:'Locker delivery',price:299,description:'Locker address'};
const plan={orderId:id,account,currency:'GBP',expectedMinor:399,mode:'live',binding,idempotencyKey:'apparition79/'+binding,expiration,sessionId:null};
const order={id,reference:'AI-12345',subtotal_pence:100,delivery_pence:299,total_pence:399,owner_user_id:null,payment_status:'unpaid',status:'pending',items:[{name:'Fixture',unitPrice:100,quantity:1}]};
for(const mode of ['locker','legacy','wrong-id','wrong-price','paused','retry']){
 let sent=0,attached=0;
 const receipt={id,reference:order.reference,totalPence:399,plan:{...plan,...(mode==='retry'?{sessionId:'cs_live_fixture123'}:{})},...(mode==='legacy'?{}:{deliveryService:{...service,...(mode==='wrong-id'?{id:'standard'}:mode==='wrong-price'?{price:10}:{})}})};
 const ok=data=>new Response(JSON.stringify(data),{status:200});
 const request=async(url,options={})=>{
  const p=new URL(url).pathname;
  if(p.endsWith('/assert_store_accepting_orders'))return ok({store:{state:mode==='paused'?'PAUSED':'OPEN'}});
  if(p==='/v1/account')return ok({id:account});
  if(p.endsWith('/coronation122b_checkout')){assert.equal(JSON.parse(options.body).p_request.deliveryMethod,'locker');return ok(receipt);}
  if(p==='/rest/v1/orders')return ok([order]);
  if(p.startsWith('/v1/checkout/sessions')){
   if(mode==='retry'){assert.equal(options.method,undefined);assert.equal(p,'/v1/checkout/sessions/cs_live_fixture123');}
   else{sent++;assert.equal(options.body.get('shipping_options[0][shipping_rate_data][display_name]'),mode==='legacy'?'UK Delivery':'Locker delivery');assert.equal(options.body.get('shipping_options[0][shipping_rate_data][fixed_amount][amount]'),'299');assert.equal(options.body.get('shipping_address_collection[allowed_countries][0]'),'GB');assert.equal(options.body.get('adaptive_pricing[enabled]'),'false');}
   return ok({id:'cs_live_fixture123',url:'https://checkout.stripe.com/fixture',livemode:true,amount_total:399,currency:'gbp',client_reference_id:id,metadata:{dominion_binding:binding},expires_at:expiration,status:'open'});
  }
  if(p.endsWith('/convergence92_attach')){attached++;return ok(true);}
  throw Error('Unexpected fixture request: '+p);
 };
 const result=await startCheckout(new Request('https://fixture.invalid',{method:'POST',body:JSON.stringify({requestId:id,items:[{product:'component'}],deliveryMethod:'locker',expectedDeliveryPence:299,quoteId:binding})}),env,request);
 const accepted=['locker','legacy','retry'].includes(mode);
 assert.equal(result.status,accepted?200:mode==='paused'?503:502,mode);
 assert.equal(attached,accepted?1:0);
 assert.equal(sent,['locker','legacy'].includes(mode)?1:0);
}
console.log('Six isolated checkout/Stripe transport journeys passed; no external traffic.');
