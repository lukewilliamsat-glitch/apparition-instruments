import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const endpoint='https://prwmowexhonguvtiywsy.supabase.co/functions/v1/coronation122b-sandbox';
const key=(await readFile(new URL('./stage-anon.public',import.meta.url),'utf-8')).trim();
const call=async body=>{
 const response=await fetch(endpoint,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
  body:JSON.stringify(body),signal:AbortSignal.timeout(22000)});
 const result=await response.json();
 return {status:response.status,result};
};
const fixture=[{product:'component',sku:'AI-CORONATION-FIXTURE-S01',quantity:4}];
const code='CORONATION122BTEST';
const delay=ms=>new Promise(done=>setTimeout(done,ms));
const assertReply=(reply,label)=>assert.equal(reply.status,200,label+' HTTP '+reply.status+' '+(reply.result.code||reply.result.message||''));
const ready=await call({action:'readiness'});assertReply(ready,'Provider readiness');
assert.equal(ready.result.live,false);assert.equal(ready.result.account,'acct_1UJURLIeVWpsCl5X');
const quote=await call({action:'quote',items:fixture,code});assertReply(quote,'Discount quote');
assert.equal(quote.result.subtotalMinor,970);assert.equal(quote.result.discountMinor,242);
const rate=quote.result.delivery[0];
const request=quoteId=>({requestId:'122b0000-'+crypto.randomUUID().slice(9),quoteId,code,items:fixture,
 deliveryMethod:rate.id,expectedDeliveryPence:rate.price});
const checkout=await call(request(quote.result.quoteId));assertReply(checkout,'Expiry fixture checkout');
assert.equal(checkout.result.totalPence,970+rate.price);
const idFrom=url=>{
 const u=new URL(url);assert(['checkout.stripe.com','checkout.stripe.dev'].includes(u.hostname));
 const id=u.pathname.split('/').at(-1);assert.match(id,/^cs_test_[a-zA-Z0-9]+$/);return id;
};
const expiredSession=idFrom(checkout.result.url);
const orderLookup=await fetch('https://prwmowexhonguvtiywsy.supabase.co/functions/v1/checkout-status?session_id='+expiredSession,{
 headers:{apikey:key,Authorization:'Bearer '+key},signal:AbortSignal.timeout(8000)});
console.log('Signed staging session created at expected net total',checkout.result.totalPence,'pence; status route',orderLookup.status);
const expired=await call({action:'expire-session',session:expiredSession});assertReply(expired,'Expire open Sandbox session');
assert.equal(expired.result.status,'expired');
let secondQuote;
for(let i=0;i<15;i++){
 secondQuote=await call({action:'quote',items:fixture,code});
 if(secondQuote.status===200)break;
 await delay(3000);
}
assertReply(secondQuote,'Quote after provider expiry');
const pay=await call(request(secondQuote.result.quoteId));assertReply(pay,'Settlement fixture checkout');
assert.equal(pay.result.totalPence,970+rate.price);
const paidSession=idFrom(pay.result.url);
await writeFile('provider-receipt.json',JSON.stringify({expiredSession,paidSession,subtotal:970,shipping:rate.price,total:pay.result.totalPence}));
const browser=await chromium.launch();
try{
 const page=await browser.newPage({locale:'en-GB'});
 await page.goto(pay.result.url,{waitUntil:'domcontentloaded'});
 async function field(name,value,optional=false){
  const box=page.locator(name).filter({visible:true}).first();
  if(optional&&!await box.isVisible())return;
  await box.fill(value,{timeout:12000});
 }
 await field('input[name="email"], #email','coronation122b@example.invalid');
 const card=page.getByRole('button',{name:'Card',exact:true});
 if(await card.first().isVisible())await card.first().click();
 await field('input[name="cardNumber"],#cardNumber','4242424242424242');
 await field('input[name="cardExpiry"],#cardExpiry','1230');
 await field('input[name="cardCvc"],#cardCvc','123');
 await field('input[name="billingName"],#billingName','Sandbox Fixture',true);
 await field('input[name="shippingName"],#shippingName','Sandbox Fixture',true);
 const manual=page.getByText('Enter address manually',{exact:false});
 if(await manual.first().isVisible())await manual.first().click();
 await field('input[name="shippingAddressLine1"],#shippingAddressLine1','10 Fixture Road',true);
 await field('input[name="shippingLocality"],#shippingLocality','Nottingham',true);
 await field('input[name="shippingPostalCode"],#shippingPostalCode','NG1 1AA',true);
 await field('input[name="billingPostalCode"],#billingPostalCode','NG1 1AA',true);
 await page.getByRole('button',{name:/^Pay/}).last().click({timeout:15000});
 await page.waitForURL(u=>u.hostname==='convergence92.apparition-phoenix-preview.pages.dev',{timeout:40000});
 console.log('Stripe Sandbox browser accepted the £'+(pay.result.totalPence/100).toFixed(2)+' payment handoff.');
}finally{await browser.close();}
