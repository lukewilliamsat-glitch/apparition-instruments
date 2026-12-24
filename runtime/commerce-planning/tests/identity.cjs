// Real store client + embedded Supabase library + isolated GoTrue and SMTP.
// Only the product example, fulfilment rate and offer amounts are test doubles.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const {randomBytes}=require('node:crypto');
const origin='https://apparitioninstruments.co.uk', root=path.resolve('static');
const auth='http://127.0.0.1:9999', base=origin+'/__local';
const basket=JSON.stringify({version:1,items:[{id:'line-1',product:'component',sku:'fixture',quantity:1}]});
const mocks={
 '/components/catalogue.mjs':"export const productById=id=>id==='fixture'?{id,sku:'FIXTURE',stock:99,price:399,name:'Workshop capacitor',specs:{}}:null;export const money=n=>'£'+(n/100).toFixed(2);",
 '/les-paul-kits/snapshot.mjs':"export const createKitSnapshot=()=>{throw Error('No kit in test')};export const validateKitSnapshot=createKitSnapshot;",
 '/les-paul-kits/config.mjs':"export const specLabels={};",
 '/wiring-generator/session.mjs':"export const generatorURL=()=>'/fixture';export const installationGuideURL=generatorURL;",
 '/backend/public-config.mjs':"export const publicBackendConfig={url:'"+base+"',publishableKey:'public-test-key'};"
};
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const sql=stmt=>execFileSync('sudo',['-u','postgres','psql','-X','-qAt','-v','ON_ERROR_STOP=1','-d','welcome_qa'],{input:stmt,encoding:'utf8'}).trim();
async function flow(browser,otherBrowser){
 const {startCheckout}=await import('../../welcome-first-order/checkout/create-checkout/index.ts');
 const username=otherBrowser?'other':'new',email=username+'@example.test',pass=randomBytes(16).toString('hex')+'aA4!';
 let verified=0,signup=0,session=0,eligible=0,err=false,id=null;
 const env={get:k=>({STRIPE_SECRET_KEY:'sk_live_fixture',SUPABASE_URL:base,SUPABASE_ANON_KEY:'public-test-key',SUPABASE_SERVICE_ROLE_KEY:'unused'})[k]};
 const gateway=async(url,opt)=>{
  if(url===base+'/auth/v1/user')return fetch(auth+'/user',{headers:{authorization:opt.headers.Authorization},redirect:'error'});
  if(url===base+'/rest/v1/rpc/welcome_first_order_eligible'){
   const owner=JSON.parse(opt.body).p_owner;
   assert.equal(owner,id);assert.match(owner,/^[a-f0-9-]{36}$/);
   const ok=sql("select public.welcome_first_order_eligible('"+owner+"');")==='t';
   if(ok)eligible++;
   return Response.json(ok);
  }
  assert.equal(url,base+'/rest/v1/rpc/coronation122b_quote');
  const code=JSON.parse(opt.body).p_code;
  const discount=code==='APPARITION10'?40:0,amount=399-discount;
  return Response.json({quoteId:'a'.repeat(64),originalMinor:399,discountMinor:discount,subtotalMinor:amount,lines:[{name:'Workshop capacitor',quantity:1,unitMinor:amount,lineMinor:amount}],delivery:[{id:'standard',name:'Standard',price:199,description:'Fixture rate'}]});
 };
 const contexts=[];
 async function context(seed){
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  contexts.push(ctx);ctx.setDefaultTimeout(12000);
  await ctx.addInitScript(({basket,seed})=>{
   if(seed&&!localStorage.getItem('fixture-seeded')){localStorage.setItem('fixture-seeded','1');localStorage.setItem('apparition.basket.v1',basket);}
   window.apparitionStoreState={state:'OPEN'};
  },{basket,seed});
  await ctx.route('**/*',async route=>{
   try{
    const req=route.request(),u=new URL(req.url()),p=u.pathname;
    if(u.origin!==origin)return route.abort();
    if(p.startsWith('/__local/auth/v1/')){
     const endpoint=p.slice('/__local/auth/v1'.length);
     assert(['/signup','/user','/token','/.well-known/jwks.json'].includes(endpoint));
     const headers={'Content-Type':'application/json','X-Supabase-Api-Version':'2024-01-01'};
     if(req.headers().authorization)headers.Authorization=req.headers().authorization;
     const r=await fetch(auth+endpoint+u.search,{method:req.method(),headers,body:req.postData()||undefined,redirect:'error'});
     const data=await r.json();
     console.log('Auth',endpoint,r.status,data.error_code||'');
     if(r.ok&&endpoint==='/signup'){assert(!data.access_token);signup++;}
     if(r.ok&&endpoint==='/token'){session++;}
     if(r.ok&&endpoint==='/user'&&data.email_confirmed_at){
      assert.equal(data.email,email);assert.match(data.id,/^[a-f0-9-]{36}$/);
      id=data.id;verified++;
      sql("insert into auth.users (id,email,email_confirmed_at) values ('"+id+"','"+email+"',now()) on conflict do nothing;");
     }
     return route.fulfill({status:r.status,json:data});
    }
    if(p==='/__local/rest/v1/rpc/welcome_offer_available')return route.fulfill({json:true});
    if(p==='/__local/functions/v1/create-checkout'){
     assert.equal(req.postDataJSON().action,'quote');
     const r=await startCheckout(new Request(req.url(),{method:'POST',headers:req.headers(),body:req.postData()}),env,gateway);
     console.log('Local checkout quote',r.status);
     return route.fulfill({status:r.status,json:await r.json()});
    }
    if(p==='/__local/functions/v1/my-orders')return route.fulfill({json:{orders:[]}});
    if(mocks[p])return route.fulfill({contentType:'text/javascript',body:mocks[p]});
    const f=path.resolve(root,'.'+p+(p.endsWith('/')?'index.html':''));
    if(!f.startsWith(root+path.sep)||!fs.statSync(f,{throwIfNoEntry:false})?.isFile())return route.abort();
    if(f.endsWith('.html')){
     const body=fs.readFileSync(f,'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,tag=>/storefront\/entry\.mjs|account\/bootstrap\.mjs|commercial\/welcome-ref\.mjs/.test(tag)?tag:'');
     return route.fulfill({contentType:'text/html',body});
    }
    return route.fulfill({path:f,contentType:f.endsWith('.mjs')?'text/javascript':undefined});
   }catch(e){err=true;console.log('Local route error',e.name,e.stack?.split('\n').find(x=>x.includes('identity.cjs')));await route.abort().catch(()=>{});}
  });
  return ctx;
 }
 try{
  const ctx=await context(true),page=await ctx.newPage();
  await page.goto(origin+'/?ref=welcome');
  await page.waitForFunction(()=>sessionStorage.getItem('apparition.welcome.ref.v1'));
  await page.goto(origin+'/checkout/');
  await page.getByRole('link',{name:'Create account',exact:true}).click();
  await page.locator('#signup-form input[name=email]').fill(email);
  for(const name of ['password','confirm'])await page.locator('#signup-form input[name='+name+']').fill(pass);
  await page.locator('#signup-form button[type=submit]').click();
  await page.locator('#account-confirmation').waitFor({state:'visible'});
  assert.equal(signup,1);assert.equal(session,0);
  const inbox=path.join(process.env.MAILBOX,username);
  for(let i=0;i<50&&!fs.existsSync(inbox);i++)await pause(100);
  const url=new URL(fs.readFileSync(inbox,'utf8'));
  assert(url.origin===auth&&url.pathname==='/verify');
  const confirmation=await fetch(url,{redirect:'manual',headers:{accept:'text/html'}});
  assert([302,303].includes(confirmation.status));
  const callback=new URL(confirmation.headers.get('location'));
  assert(callback.origin===origin&&callback.pathname==='/account/'&&callback.searchParams.has('code'),'Unexpected verification callback');
  const next=otherBrowser?await context(false):ctx;
  const tab=await next.newPage();
  await tab.goto(callback.href,{waitUntil:'commit'}).catch(()=>{});
  if(otherBrowser){
   await tab.waitForTimeout(850);
   assert.equal(session,0);assert.equal(await tab.evaluate(()=>localStorage.getItem('apparition.basket.v1')),null);
   await page.goto(origin+'/account/?welcome=signin');
   await page.locator('#signin-form input[name=email]').fill(email);
   await page.locator('#signin-form input[name=password]').fill(pass);
   await page.locator('#signin-form button[type=submit]').click();
  }
  for(let i=0;i<90&&!eligible;i++)await pause(120);
  assert(verified>0&&session>0&&eligible>0&&!err,'Confirmed account must reach an eligible checkout');
  const checkout=ctx.pages().find(p=>new URL(p.url()).pathname==='/checkout/');
  assert(checkout);
  await checkout.locator('.basket-total').getByText('£5.58',{exact:true}).waitFor();
  assert.equal(await checkout.getByLabel('Promotional code').inputValue(),'APPARITION10');
  assert.equal(await checkout.evaluate(()=>localStorage.getItem('apparition.basket.v1')),basket);
  console.log('PASS real local signup, SMTP confirmation, authenticated customer, guarded quote, basket and £5.58 fixture',otherBrowser?'other browser then sign-in':'same browser');
 }finally{for(const ctx of contexts)await ctx.close();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
 try{await flow(browser,false);await flow(browser,true);}finally{await browser.close();}
})().catch(e=>{console.error('Confirmation test failed:',e.name,e.stack?.split('\n').find(x=>x.includes('identity.cjs')),e.message?.replace(/https?:\S+/g,'[URL]').slice(0,180));process.exitCode=1;});
