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
const idFrom=url=>{
 const u=new URL(url);assert(['checkout.stripe.com','checkout.stripe.dev'].includes(u.hostname));
 const id=u.pathname.split('/').at(-1);assert.match(id,/^cs_test_[a-zA-Z0-9]+$/);return id;
};
const pay=await call(request(quote.result.quoteId));assertReply(pay,'Settlement fixture checkout');
assert.equal(pay.result.totalPence,970+rate.price);
const paidSession=idFrom(pay.result.url);
const receipt={session:paidSession,subtotal:970,discount:242,shipping:rate.price,total:pay.result.totalPence};
const persist=()=>writeFile('provider-receipt.json',JSON.stringify(receipt));
await persist();
const browser=await chromium.launch();
try{
 const page=await browser.newPage({locale:'en-GB'});
 await page.goto(pay.result.url,{waitUntil:'domcontentloaded'});
 const secure=page.locator('iframe[title="Secure embedded form frame"]');
 const form=await Promise.race([
  secure.waitFor({state:'attached',timeout:20000}).then(()=>page.frameLocator('iframe[title="Secure embedded form frame"]')),
  page.getByRole('textbox',{name:'Email',exact:true}).first().waitFor({timeout:20000}).then(()=>page)
 ].map(p=>p.catch(()=>new Promise(()=>{}))).concat(delay(22000).then(()=>{throw Error('Hosted form was not accessible');})));
 assert.equal(await page.locator('iframe[title="Secure currency selector"]').count(),0,'Sandbox checkout must remain in GBP');
 const fill=async(label,value,required=true)=>{
  const box=form.getByLabel(label).filter({visible:true}).first();
  if(required||await box.isVisible())await box.fill(value,{timeout:10000});
 };
 await fill(/^Email(?: address)?$/i,'coronation122b@example.com');
 for(const name of await form.getByRole('textbox',{name:/^(Full name|Name|Shipping name|Billing name)$/i}).filter({visible:true}).all())await name.fill('Sandbox Fixture');
 const manual=form.getByText('Enter address manually',{exact:false}).first();
 if(await manual.isVisible())await manual.click();
 const address=form.locator('input[name="addressLine1"],input[autocomplete*="address-line1"]').or(form.getByRole('combobox',{name:/address/i})).or(form.getByLabel(/^(Address|Address line 1|Street address)$/i)).filter({visible:true}).first();
 await address.fill('10 Fixture Road',{timeout:9000});
 await address.press('Tab');
 await fill(/^(Town or city|City|Town\/city)$/i,'Nottingham',false);
 for(const zip of await form.getByRole('textbox',{name:/^(Postal code|Postcode|ZIP code)$/i}).filter({visible:true}).all())await zip.fill('NG1 1AA');
 const card=form.getByRole('button',{name:'Card',exact:true}).or(form.getByRole('radio',{name:'Card',exact:true})).first();
 if(await card.isVisible())await card.click();
 await fill(/^Card number$/i,'4242424242424242');
 await fill(/^(Expiry|Expiration|MM \/ YY)/i,'12 / 30');
 await fill(/^(Security code|CVC)$/i,'123');
 await fill(/^Cardholder name$/i,'Sandbox Fixture',false);
 await form.getByRole('button',{name:'Pay',exact:true}).click({timeout:15000});

 for(let i=0;i<15;i++){
  const r=await fetch('https://prwmowexhonguvtiywsy.supabase.co/functions/v1/checkout-status?session_id='+paidSession,{
   headers:{apikey:key,Authorization:'Bearer '+key},signal:AbortSignal.timeout(8000)});
  const status=await r.json();
  if(r.ok&&status.paymentStatus==='paid'){receipt.reference=status.reference;receipt.status='paid';break;}
  await delay(3000);
 }
 await persist();
 if(receipt.status!=='paid'){
  const messages=await form.getByRole('alert').allTextContents().catch(()=>[]);
  console.log('Stripe validation alerts:',messages.map(v=>v.replace(/[A-Z0-9_.+-]+@[A-Z0-9.-]+/ig,'[fixture email]').replace(/\d{5,}/g,'[fixture digits]').slice(0,160)));
  const fields=await form.getByRole('textbox').evaluateAll(boxes=>boxes.filter(e=>e.offsetWidth).map(e=>({name:e.name,filled:!!e.value,invalid:e.getAttribute('aria-invalid')==='true'}))).catch(()=>[]);
  console.log('Hosted form status:',JSON.stringify(fields));
 }
 assert.equal(receipt.status,'paid','Signed provider settlement must reach the application');
 console.log('Stripe Sandbox and the stored application order both confirmed the GBP payment.');
}finally{await browser.close();}
