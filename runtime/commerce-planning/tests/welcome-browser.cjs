// WELCOME IV. Use shipped Supabase SDK, account, basket, checkout, quote and
// provider handoff logic. All requests are intercepted. Synthetic identity only.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve('static');
const site='https://apparitioninstruments.co.uk';
// Exact @import in style.css. Respond locally with empty CSS, so the
// browser uses fallback fonts and makes no further requests to Google.
const fontImport='https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Space+Grotesk:wght@400;500;600;700&display=swap';
function diagnostic(url){
 const path=url.pathname.split('/').map(segment=>/^(?:[a-z][a-z0-9_-]{0,20}(?:[.]\w{1,5})?)?$/i.test(segment)?segment:'[redacted]').join('/');
 return url.origin.slice(0,90)+path.slice(0,100);
}
const basket=JSON.stringify({version:1,items:[{id:'line-welcome',product:'component',sku:'synthetic',quantity:1}]});
const component={id:'synthetic',sku:'TEST-22',name:'Fixture capacitor',sale_price:399,category:'capacitors',
 individually:true,manufacturer:'Synthetic',stock:5,specs:{Capacitance:'22 nF'}};
const user={id:'10000000-0000-4000-8000-000000000031',email:'buyer@example.test',email_confirmed_at:'2026-12-01T00:00:00Z',
 role:'authenticated',aud:'authenticated',user_metadata:{},app_metadata:{}};
const token='synthetic-browser-session-fixture';
const pass='synthetic-only-password';
const qr='apparition.welcome.ref.v1',account='apparition.welcome.account.v2';
const overrides={
 // Keep site.mjs and the shipped header counter. The store state is
 // deterministic here, so do not poll announcement or availability feeds.
 '/operations/public.mjs':'export function bootOperations(){}',
 '/backend/public-config.mjs':"export const publicBackendConfig={url:'"+site+"/__fixture',publishableKey:'public-fixture'};",
 '/les-paul-kits/config.mjs':'export const specLabels={};',
 '/les-paul-kits/snapshot.mjs':"export const createKitSnapshot=()=>{throw Error('Unexpected kit')};export const validateKitSnapshot=createKitSnapshot;",
 '/wiring-generator/session.mjs':"export const generatorURL=()=>'/fixture';export const installationGuideURL=generatorURL;"
};
const login=async(page)=>{
 await page.locator('#signin-form input[name=email]').fill(user.email);
 await page.locator('#signin-form input[name=password]').fill(pass);
 await page.locator('#signin-form button[type=submit]').click();
};
async function snapshot(page,name){
 const counter=page.locator('[data-basket-count]');
 await counter.filter({hasText:/^1$/}).first().waitFor();
 assert.deepEqual(await counter.allTextContents(),['1'],name+' basket header');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' horizontal overflow');
 if(process.env.WELCOME_REVIEW_DIR){
  fs.mkdirSync(process.env.WELCOME_REVIEW_DIR,{recursive:true});
  // A fixed offscreen skip link is painted over a scrolled full-page capture.
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await page.screenshot({path:path.join(process.env.WELCOME_REVIEW_DIR,name+'.jpg'),type:'jpeg',quality:90,fullPage:true});
 }
}
async function preserved(page){
 assert.equal(await page.evaluate(()=>localStorage.getItem('apparition.basket.v1')),basket);
 assert(await page.evaluate(()=>[...Object.keys(localStorage),...Object.keys(sessionStorage)]
   .filter(k=>k.startsWith('apparition.welcome.')).every(k=>/^\d+$/.test(localStorage.getItem(k)||sessionStorage.getItem(k)||''))));
}
async function open(browser,width=390,seed=true){
 const ctx=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1,isMobile:width<700,
  hasTouch:width<700,locale:'en-GB',serviceWorkers:'block'});
 ctx.setDefaultTimeout(12000);
 const state={events:[],errors:[],quotes:[],payments:[],status:'unpaid',available:true,checks:[],active:true};
 ctx.on('page',p=>p.on('pageerror',error=>state.errors.push(error.message)));
 await ctx.addInitScript(({site,basket,seed})=>{
  if(location.origin!==site)return;
  if(seed&&!localStorage.getItem('fixture.seed')){
   localStorage.setItem('fixture.seed','1');localStorage.setItem('apparition.basket.v1',basket);
  }
  window.apparitionStoreState={state:'OPEN'};
 },{site,basket,seed});
 await ctx.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),file=url.pathname;
  const reply=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
  if(request.method()==='GET'&&request.resourceType()==='stylesheet'&&url.href===fontImport)
   return route.fulfill({status:200,contentType:'text/css',body:'/* Offline font fallback */'});
  if(request.method()==='GET'&&url.href==='https://checkout.stripe.com/c/pay/test-only')return route.fulfill({contentType:'text/html',body:'<h1>Isolated checkout</h1>'});
  if(url.origin!==site){state.errors.push('External request blocked '+diagnostic(url));return route.abort();}
  if(file.startsWith('/__fixture/')){
   const p=file.slice('/__fixture'.length),body=request.postData()?request.postDataJSON():{};
   const verified=request.headers().authorization==='Bearer '+token;
   if(p==='/rest/v1/rpc/welcome_offer_available'){
    const headers=request.headers();
    state.checks.push(state.available);
    if(request.method()!=='POST'||headers.apikey!=='public-fixture'||headers.authorization||headers.cookie||
       headers.referer||Object.keys(body).length)state.errors.push('Expected anonymous availability lookup with empty body');
    return state.available===null?reply({},503):reply(state.available);
   }
   if(p==='/auth/v1/signup'||p==='/auth/v1/resend'){
    state.events.push({p,redirect:url.searchParams.get('redirect_to'),challenge:!!body.code_challenge,kind:body.type});
    return reply(p.endsWith('signup')?{...user,email_confirmed_at:null,identities:[]}:{});
   }
   if(p==='/auth/v1/token'){
    state.events.push({p,grant:url.searchParams.get('grant_type'),verifiedInput:!!body.code_verifier&&body.auth_code==='mock-receipt'});
    return reply({user,access_token:token,refresh_token:'synthetic-only-refresh',expires_in:3600,token_type:'bearer'});
   }
   if(p==='/auth/v1/user')return verified?reply(user):reply({message:'Not verified'},401);
   if(p==='/rest/v1/catalogue_components')return reply([component]);
   if(p==='/rest/v1/catalogue_options')return reply([]);
   if(p==='/functions/v1/my-orders')return reply({orders:[]});
   if(p==='/functions/v1/checkout-status')return reply({reference:'AI-900001',paymentStatus:state.status});
   if(p==='/functions/v1/create-checkout'){
    if(body.action==='quote'){
     state.quotes.push({verified,code:body.code});
     if(body.code==='APPARITION10'&&!verified)return reply({message:'Please sign in.'},401);
     if(body.code&&(!state.active||body.code!=='APPARITION10'))return reply({message:'That code is unavailable for this basket.'},409);
     const discount=body.code?40:0,total=399-discount;
     return reply({quoteId:'a'.repeat(64),originalMinor:399,discountMinor:discount,subtotalMinor:total,
      lines:[{name:component.name,quantity:1,unitMinor:total,lineMinor:total}],
      delivery:[{id:'standard',price:199,name:'UK delivery',description:'Fixture delivery only'}]});
    }
    state.payments.push({verified,code:body.code,delivery:body.expectedDeliveryPence});
    return reply({url:'https://checkout.stripe.com/c/pay/test-only',reference:'AI-900001',totalPence:body.code?558:598});
   }
   state.errors.push('Unexpected fixture path '+diagnostic(url));return reply({},404);
  }
  if(overrides[file])return route.fulfill({contentType:'text/javascript',body:overrides[file]});
  const local=path.resolve(root,'.'+file+(file.endsWith('/')?'index.html':''));
  if(!local.startsWith(root+path.sep)||!fs.statSync(local,{throwIfNoEntry:false})?.isFile())return route.fulfill({status:404,body:'fixture unavailable'});
  if(local.endsWith('.html')){
   // Leave authentication, checkout and the deployed journey enhancement in place.
   const html=fs.readFileSync(local,'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,tag=>
    /\/site\.mjs|storefront\/entry\.mjs|account\/bootstrap\.mjs|commercial\/welcome-ref\.mjs|\/journey\.mjs|success\.mjs/.test(tag)?tag:'');
   return route.fulfill({contentType:'text/html',body:html});
  }
  if(local.endsWith('.mjs'))return route.fulfill({path:local,contentType:'text/javascript'});
  return route.fulfill({path:local});
 });
 const page=await ctx.newPage();
 async function start(){
  await page.goto(site+'/?ref=welcome');
  await page.locator('#mn-intro [role=status]').filter({hasText:'Save 10%'}).waitFor({state:'attached'});
  assert(await page.evaluate(key=>sessionStorage.getItem(key),qr));
  assert.equal(page.url(),site+'/');
  await page.goto(site+'/checkout/');
  await page.locator('.welcome-account-panel').waitFor();
 }
 async function signup(){
  await start();
  await snapshot(page,'welcome-sign-in-'+width);
  await page.locator('a[href="/account/?welcome=signup"]').click();
  for(const [name,value] of [['email',user.email],['password',pass],['confirm',pass]])await page.locator('#signup-form input[name="'+name+'"]').fill(value);
  await page.locator('#signup-form button[type=submit]').click();
  await page.locator('#account-confirmation').waitFor();
  assert.equal(state.events[0]?.redirect,site+'/account/');
  assert.equal(state.events[0]?.challenge,true);
  assert.equal(await page.locator('#resend-confirmation').isDisabled(),true);
  assert.equal(await page.locator('#welcome-confirm-help').isVisible(),true);
  await preserved(page);await snapshot(page,'welcome-confirm-'+width);
 }
 async function close(){
  const errors=state.errors.slice();await ctx.close();assert.deepEqual(errors,[]);
 }
 return {ctx,page,start,signup,state,close};
}
async function total(page,value){
 await page.locator('.basket-total').getByText(value,{exact:true}).waitFor();
 await page.locator('#checkout-submit').waitFor();
 assert.equal(await page.locator('#checkout-submit').isEnabled(),true);
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||process.env.CHROME_BIN,
  args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  {
   const {page,signup,state,ctx,close}=await open(browser);
   await signup();
   const callback=await ctx.newPage();
   await callback.goto(site+'/account/?code=mock-receipt',{waitUntil:'commit'});
   await callback.waitForURL(site+'/checkout/');await total(callback,'£5.58');
   assert(state.events.some(event=>event.grant==='pkce'&&event.verifiedInput));
   assert.deepEqual(state.quotes.at(-1),{verified:true,code:'APPARITION10'});
   await preserved(callback);
   assert.equal(state.payments.length,0);
   assert.equal(new URL(page.url()).pathname,'/account/');
   await snapshot(callback,'welcome-verified-390');
   await callback.locator('#checkout-submit').click();
   await callback.waitForURL('https://checkout.stripe.com/c/pay/test-only');
   assert.deepEqual(state.payments,[{verified:true,code:'APPARITION10',delivery:199}]);
   for(const [status,message] of [['unpaid','We’re confirming your payment.'],['paid','Thank you for your order.'],
    ['partially_refunded','Payment: Partially refunded.'],['refunded','Payment: Refunded.']]){
    state.status=status;
    await callback.goto(site+'/checkout/success/?session_id=cs_live_SyntheticOnly000');
    await callback.getByText(message,{exact:false}).first().waitFor();
    const marker=await callback.evaluate(key=>sessionStorage.getItem(key),qr);
    if(status==='unpaid')assert.match(marker,/^\d+$/,'Pending orders retain the welcome preference');
    else assert.equal(marker,null,'Confirmed payment or refund clears the welcome preference');
   }
   await close();console.log('PASS new-tab confirmation, provider handoff, pending, paid and both refund receipts');
  }
  {
   const {page,state,close}=await open(browser);
   state.available=false;
   await page.goto(site+'/?ref=welcome');
   await page.locator('#mn-intro [role=status]').filter({hasText:'welcome offer isn’t active'}).waitFor({state:'attached'});
   assert.equal(page.url(),site+'/');
   assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),qr),null);
   await page.goto(site+'/checkout/');await total(page,'£5.98');
   assert.equal(await page.locator('.welcome-account-panel').count(),0);
   assert.deepEqual(state.checks,[false]);
   assert.deepEqual(state.quotes.at(-1),{verified:false,code:null});
   await preserved(page);await close();
   console.log('PASS paused card link strips referral and keeps guest checkout available');
  }
  for(const available of [false,null]){
   const {page,state,close}=await open(browser);
   await page.goto(site+'/?ref=welcome');
   await page.locator('#mn-intro [role=status]').filter({hasText:'Save 10%'}).waitFor({state:'attached'});
   state.available=available;
   await page.goto(site+'/checkout/');
   await page.locator('#checkout-content [role=alert]').filter({hasText:available===false?
    'This welcome offer is not active':'We couldn’t check the welcome offer'}).waitFor();
   assert.deepEqual(state.checks,[true,available]);
   assert.equal(await page.locator('.welcome-account-panel,#checkout-submit').count(),0);
   assert.equal(state.events.length+state.quotes.length+state.payments.length,0);
   if(available===null){
    state.available=true;
    await page.getByRole('button',{name:'Check code again'}).click();
    await page.locator('.welcome-account-panel').waitFor();
    assert.deepEqual(state.checks,[true,null,true]);
   }
   await page.getByRole('button',{name:'Continue without discount'}).click();
   await total(page,'£5.98');await preserved(page);
   assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),qr),null);
   assert.deepEqual(state.quotes.at(-1),{verified:false,code:null});
   assert.equal(state.payments.length,0);
   await page.locator('#checkout-submit').click();
   await page.waitForURL('https://checkout.stripe.com/c/pay/test-only');
   assert.deepEqual(state.payments,[{verified:false,code:null,delivery:199}]);
   await close();console.log('PASS offer '+(available===false?'paused while shopping':'outage with retry')+', explicit guest without discount');
  }
  {
   const original=await open(browser,360);
   await original.signup();
   const other=await open(browser,390,false);
   await other.page.goto(site+'/account/?code=external-browser');
   await other.page.locator('#account-error').filter({hasText:'browser where you started'}).waitFor();
   assert.equal(other.page.url(),site+'/account/');
   assert.equal(other.state.events.length,0);assert.equal(other.state.payments.length,0);
   assert.equal(await other.page.evaluate(()=>localStorage.getItem('apparition.basket.v1')),null);
   await other.close();
   await original.page.locator('#account-confirmation [data-view="signin"]').click();
   await login(original.page);
   await original.page.waitForURL(site+'/checkout/');await total(original.page,'£5.58');
   await preserved(original.page);await original.close();
   console.log('PASS separate browser has no basket or verifier and returns to sign-in on the original device');
  }
  {
   const {page,start,state,close}=await open(browser,320);
   await start();
   await page.locator('a[href="/account/?welcome=signup"]').click();
   await page.locator('#signup-form').waitFor();
   await page.goto(site+'/account/#error=access_denied&error_code=otp_expired&error_description=DO_NOT_DISPLAY');
   await page.locator('#confirmation-link-form').waitFor();
   assert.equal(page.url(),site+'/account/');
   assert(!(await page.locator('body').innerText()).includes('DO_NOT_DISPLAY'));
   await snapshot(page,'welcome-expired-320');
   await page.locator('#confirmation-link-form input').fill(user.email);
   await page.locator('#confirmation-link-form button').click();
   await page.locator('#account-confirmation').waitFor();
   assert(state.events.some(e=>e.p==='/auth/v1/resend'&&e.kind==='signup'&&e.challenge));
   await page.locator('#welcome-guest').click();
   await total(page,'£5.98');await preserved(page);
   assert.equal(await page.evaluate(([a,q])=>localStorage.getItem(a)||sessionStorage.getItem(q),[account,qr]),null);
   assert.equal(state.payments.length,0);
   await close();console.log('PASS expired link, fresh confirmation request, guest escape and mobile layout');
  }
  {
   const {page,state,start,close}=await open(browser,1280);
   await page.goto(site+'/checkout/?welcome=verified');
   await total(page,'£5.98');
   assert.equal(await page.getByLabel('Promotional code').inputValue(),'');
   await page.getByLabel('Promotional code').fill('INVALID');
   await page.getByRole('button',{name:'Apply code'}).click();
   await page.locator('#checkout-content [role=alert]').waitFor();
   assert.equal(await page.locator('#checkout-submit').count(),0);
   await page.getByRole('button',{name:'Continue without discount'}).click();await total(page,'£5.98');
   // The availability endpoint says yes but the final authenticated quote refuses it.
   state.active=false;
   await start();await page.locator('a[href="/account/?welcome=signin"]').click();await login(page);
   await page.waitForURL(site+'/checkout/');
   await page.getByText('That code is unavailable for this basket.',{exact:true}).waitFor();
   await snapshot(page,'welcome-unavailable-1280');
   assert.equal(state.payments.length,0);
   await page.getByRole('button',{name:'Continue without discount'}).click();await total(page,'£5.98');
   await preserved(page);await close();
   console.log('PASS forged return, invalid and inactive codes, explicit full-price review');
  }
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
