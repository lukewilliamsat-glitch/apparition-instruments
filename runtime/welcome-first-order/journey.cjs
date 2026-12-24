// Actual sealed/candidate page markup and checkout/account application modules.
// Replace only transport/catalogue and unused kit internals; all URLs intercepted.
// No network, credentials, real orders or real email delivery.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const root=path.resolve(process.argv[2]);
const origin='https://apparitioninstruments.co.uk';
const product={id:'fixture-cap',sku:'FIXTURE-CAP',name:'Fixture capacitor',price:399,stock:12,specs:{Capacitance:'22 nF'}};
const basket=JSON.stringify({version:1,items:[{id:'fixture-line',product:'component',sku:product.id,quantity:1}]});
const token='fixture-verified-session';
const identity={email:'fixture@example.test',email_confirmed_at:'2026-12-23T00:00:00Z'};
const moduleOverrides={
 '/components/catalogue.mjs':`const product=${JSON.stringify(product)};export const productById=id=>id===product.id?product:null;export const money=p=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(p/100);`,
 '/les-paul-kits/snapshot.mjs':"export const createKitSnapshot=()=>{throw Error('Kit not part of component fixture')};export const validateKitSnapshot=createKitSnapshot;",
 '/les-paul-kits/config.mjs':"export const specLabels={};",
 '/wiring-generator/session.mjs':"export const generatorURL=()=>'/fixture';export const installationGuideURL=generatorURL;",
 '/backend/public-config.mjs':`export const publicBackendConfig={url:'${origin}/__fixture',publishableKey:'fixture-public'};`,
 '/account/client.mjs':`
 const mode=()=>localStorage.getItem('fixture.account');
 const session=()=>['new','returning'].includes(mode())?{access_token:'${token}'}:null;
 export const customerAuth={
  async getSession(){return {data:{session:session()},error:null}},
  async getUser(){return {data:{user:session()?${JSON.stringify(identity)}:null},error:null}},
  onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},
  async signUp({email,password,options}){if(options.emailRedirectTo!=='${origin}/account/')throw Error('Unexpected callback');localStorage.setItem('fixture.signup',email);return {data:{session:null},error:null}},
  async signInWithPassword({email,password}){if(email==='unconfirmed@example.test')return {data:{session:null},error:{code:'email_not_confirmed'}};localStorage.setItem('fixture.account',email==='returning@example.test'?'returning':'new');return {data:{session:session()},error:null}},
  async resend(){return {error:null}},async resetPasswordForEmail(){return {error:null}},async signInWithOAuth(){throw Error('Not exercised')},async signOut(){localStorage.removeItem('fixture.account');return {error:null}}
 };`
};
const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp'};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,headless:true,args:['--no-sandbox','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{
  async function journey(name,viewport,fn){
   const ctx=await browser.newContext({viewport});const quotes=[],payments=[],pageErrors=[];
   await ctx.addInitScript(({basket})=>{
    if(location.origin==='https://apparitioninstruments.co.uk'){
     if(localStorage.getItem('fixture.seeded')!=='1'){localStorage.setItem('fixture.seeded','1');localStorage.setItem('apparition.basket.v1',basket)}
     window.apparitionStoreState={state:'OPEN'};
    }
   },{basket});
   await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());const respond=(json,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(json)});
    if(u.hostname==='checkout.stripe.com'){return route.fulfill({contentType:'text/html',body:'<h1>Fixture Stripe handoff (no payment)</h1>'});}
    if(u.origin!==origin)return route.abort();
    if(u.pathname==='/__fixture/rest/v1/rpc/welcome_offer_available')return respond(true);
    if(u.pathname==='/__fixture/functions/v1/create-checkout'){
     const data=req.postDataJSON(),auth=req.headers().authorization||null;
     if(data.action==='quote'){
      const mode=await req.frame().evaluate(()=>localStorage.getItem('fixture.account'));quotes.push({data,auth,mode});
      if(data.code==='APPARITION10'&&auth!=='Bearer '+token)return respond({message:'Sign in to a verified Apparition account to use the first-order offer.'},401);
      if(data.code==='APPARITION10'&&mode==='returning')return respond({message:'This first-order offer is not available for your account.'},409);
      const discount=data.code==='APPARITION10'?40:0,subtotal=399-discount;
      return respond({quoteId:'a'.repeat(64),originalMinor:399,discountMinor:discount,subtotalMinor:subtotal,lines:[{name:product.name,quantity:1,unitMinor:subtotal,lineMinor:subtotal}],delivery:[{id:'standard',name:'Standard delivery',description:'Fixture rate',price:199}]});
     }
     payments.push({data,auth});return respond({url:'https://checkout.stripe.com/c/pay/cs_test_fixture',reference:'AI-10001',totalPence:data.code==='APPARITION10'?558:598});
    }
    if(u.pathname==='/__fixture/functions/v1/my-orders')return respond({orders:[]});
    if(moduleOverrides[u.pathname])return route.fulfill({contentType:'text/javascript',body:moduleOverrides[u.pathname]});
    let file=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:'not in fixture'});
    const ext=path.extname(file);
    if(ext==='.html'){
     // Isolate the account/checkout/welcome entry points from unrelated live widgets.
     let html=fs.readFileSync(file,'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,tag=>/storefront\/entry\.mjs|account\/bootstrap\.mjs|commercial\/welcome-ref\.mjs/.test(tag)?tag:'');
     return route.fulfill({contentType:'text/html',body:html});
    }
    if(['.png','.webp','.jpg','.jpeg','.glb','.mp4','.svg'].includes(ext))return route.abort();
    return route.fulfill({contentType:mime[ext]||'application/octet-stream',path:file});
   });
   const page=await ctx.newPage();page.on('pageerror',e=>pageErrors.push(e.message));
   const helpers={
    async checkout(){await page.goto(origin+'/checkout/');await page.getByLabel('Promotional code').waitFor();},
    async apply(){await page.getByLabel('Promotional code').fill('APPARITION10');await page.getByRole('button',{name:'Apply code',exact:true}).click();await page.getByRole('link',{name:'Create account',exact:true}).waitFor();},
    async total(amount,p=page){await p.getByText('Payable total',{exact:true}).waitFor();await p.locator('.basket-total').getByText(amount,{exact:true}).waitFor();},
    async preserved(p=page){assert.equal(await p.evaluate(()=>localStorage.getItem('apparition.basket.v1')),basket);},
    async signin(email){await page.locator('#signin-form input[name=email]').fill(email);await page.locator('#signin-form input[name=password]').fill('fixture-only-password');await page.locator('#signin-form button[type=submit]').click();},
   };
   try{await fn({ctx,page,quotes,payments,...helpers});assert.deepEqual(pageErrors,[],name+' page errors');console.log(name+' passed');}
   finally{await ctx.close();}
  }
  await journey('Guest checkout has no account requirement (desktop)',{width:1440,height:900},async({page,checkout,total,preserved,payments})=>{
   await checkout();await total('£5.98');await preserved();assert.equal(await page.getByRole('link',{name:'Create account',exact:true}).count(),0);
   await page.locator('#checkout-submit').click();await page.waitForURL('https://checkout.stripe.com/**');assert.equal(payments[0].auth,null);assert.equal(payments[0].data.code,null);
  });
  await journey('QR → signup → confirmation → discounted checkout (mobile)',{width:390,height:844},async({ctx,page,quotes,payments,checkout,total,preserved})=>{
   await page.goto(origin+'/?ref=welcome');await page.waitForFunction(()=>sessionStorage.getItem('apparition.welcome.ref.v1'));await checkout();
   await page.getByRole('link',{name:'Create account',exact:true}).click();await page.waitForURL('**/account/?welcome=signup');await page.locator('#account-signup').waitFor({state:'visible'});
   await page.locator('#signup-form input[name=email]').fill('fixture@example.test');await page.locator('#signup-form input[name=password]').fill('fixture-only-password');await page.locator('#signup-form input[name=confirm]').fill('fixture-only-password');await page.locator('#signup-form button[type=submit]').click();await page.locator('#account-confirmation').waitFor({state:'visible'});await preserved();assert.equal(payments.length,0);
   // Simulate the existing provider-confirmed account callback in a new tab.
   await page.evaluate(()=>localStorage.setItem('fixture.account','new'));
   const returned=await ctx.newPage();await returned.goto(origin+'/account/?code=fixture');await returned.waitForURL('**/checkout/');await total('£5.58',returned);await preserved(returned);
   assert.equal(await returned.getByLabel('Promotional code').inputValue(),'APPARITION10');
   assert.equal(quotes.at(-1).auth,'Bearer '+token);
   await returned.reload();await total('£5.58',returned);await preserved(returned);
   await returned.locator('#checkout-submit').click();await returned.waitForURL('https://checkout.stripe.com/**');assert.equal(payments.at(-1).data.code,'APPARITION10');assert.equal(payments.at(-1).data.expectedDeliveryPence,199);assert.equal(payments.at(-1).auth,'Bearer '+token);
  });
  await journey('Existing customer rejected, full-price purchase remains available',{width:1024,height:768},async({page,checkout,apply,signin,total,preserved,quotes})=>{
   await checkout();await apply();await page.getByRole('link',{name:'Sign in',exact:true}).click();await page.waitForURL('**/account/?welcome=signin');await page.locator('#account-signin').waitFor({state:'visible'});await signin('returning@example.test');
   await page.waitForURL('**/checkout/');await page.getByText('This first-order offer is not available for your account.',{exact:true}).waitFor();assert.equal(quotes.at(-1).mode,'returning');
   await page.getByRole('button',{name:'Remove code'}).click();await total('£5.98');await preserved();
  });
  await journey('Unconfirmed email cannot return as verified',{width:390,height:844},async({page,checkout,apply,signin,payments})=>{
   await checkout();await apply();await page.getByRole('link',{name:'Sign in',exact:true}).click();await page.locator('#account-signin').waitFor({state:'visible'});await signin('unconfirmed@example.test');await page.getByText('Please confirm your email using the link we sent before signing in.',{exact:true}).waitFor();assert.ok(page.url().includes('/account/'));assert.equal(payments.length,0);
  });
  await journey('Continue without discount clears intent and keeps basket',{width:390,height:844},async({page,checkout,apply,total,preserved})=>{
   await checkout();await apply();await page.getByRole('button',{name:'Continue without discount',exact:true}).click();await total('£5.98');await preserved();assert.equal(await page.getByLabel('Promotional code').inputValue(),'');await page.reload();await total('£5.98');
  });
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
