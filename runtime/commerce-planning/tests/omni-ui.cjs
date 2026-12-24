const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve('static'),out=path.resolve('review/omni');
const origin='https://financials.test';
fs.mkdirSync(out,{recursive:true});

async function exercise(browser,size){
 const context=await browser.newContext({viewport:{width:size,height:size>800?1000:844},serviceWorkers:'block',locale:'en-GB'});
 const failures=[];
 try{
  await context.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url());
   if(request.method()!=='GET'||url.origin!==origin){
    failures.push('Unexpected page network request '+url.origin+url.pathname);
    return route.abort('blockedbyclient');
   }
   const file=path.resolve(root,'.'+decodeURIComponent(url.pathname)+(url.pathname.endsWith('/')?'index.html':''));
   if(!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile()){
    failures.push('Unknown asset '+url.pathname);return route.fulfill({status:404,body:''});
   }
   // Mount the real private workspace in an offline fixture with only synthetic data.
   if(file===path.join(root,'admin/omniscience/index.html')){
    const html=fs.readFileSync(file,'utf8').replace(/<script [^>]*data-admin-entry="([^"]+)"[^>]*><\/script>/,'<meta name="fixture" content="$1">');
    return route.fulfill({body:html,contentType:'text/html'});
   }
   return route.fulfill({path:file,contentType:file.endsWith('.mjs')?'text/javascript':undefined});
  });
  const page=await context.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>{const error=e.stack||e.message;failures.push(error);console.error('OMNISCIENCE page error at '+size+'px',error);});
  await page.goto(origin+'/admin/omniscience/?sku=AI-225P-S01&productId=cap-1&from=2026-11-01&to=2026-11-12');
  const fixture=(await import('./omni-fixture.mjs')).periodFixture({from:'2026-11-01',to:'2026-11-12'});
  await page.evaluate(async payload=>{
   const {mountAdminShell}=await import('/admin/application.mjs');
   const {mountAdminWorkspace}=await import(new URL(document.querySelector('meta[name=fixture]').content,location.href).href);
   const {financeRepository}=await import('/admin/omniscience/watchtower-repository.mjs?build=omni2');
   const signOut=document.createElement('button');signOut.textContent='Sign Out';signOut.className='admin-lock';
   mountAdminShell(document,signOut);document.body.classList.add('admin-authorized');
   const auth={accessToken:async()=>'synthetic'};
   window.requests=[];
   const repository=financeRepository({pricing:true,auth,config:{url:location.origin,publishableKey:'fixture'},request:async(url,options)=>{
    const name=new URL(url).pathname.split('/').at(-1);window.requests.push(name);
    if(name==='command63_financial_nexus')return Response.json(payload.orderData);
    if(name==='omniscience92-report')return Response.json(payload.summary);
    if(name==='omniscience74_outlays')return Response.json({rows:[]});
    throw Error('Unexpected fixture operation');
   }});
   window.workspace=mountAdminWorkspace({document,auth,repository});
  },fixture);
  const planner=page.locator('#channel-pricing');
  await planner.locator('form').waitFor();
  const input=key=>planner.locator('[name="'+key+'"]');
  assert.equal(await page.locator('#omniscience-workspace caption',{hasText:'Period by currency'}).count(),1);
  assert.equal(await input('cost').inputValue(),'0.86');
  assert.equal(await input('EBAY-price').inputValue(),'3.99');
  assert.equal(await input('WEBSITE-price').inputValue(),'');
  assert.match(await planner.innerText(),/No orders in the selected period/);
  assert((await planner.innerText()).includes('AI-225P-OLD'));
  assert(!(await planner.innerText()).includes('TEST'));
  const link=planner.getByRole('link',{name:/Open purchasing/});
  const purchaseParams=async()=>Object.fromEntries(new URL(await link.getAttribute('href'),origin).searchParams);
  assert.deepEqual(await purchaseParams(),{view:'planning',sku:'AI-225P-S01',productId:'cap-1'});
  await planner.locator('.oi-variants button').click();
  assert.deepEqual(await purchaseParams(),{view:'planning',sku:'AI-225P-OLD',productId:'cap-1'});
  assert.equal(await input('cost').inputValue(),'2.45');
  assert.equal(await input('EBAY-price').inputValue(),'3.19');
  await input('pricing-product').selectOption({label:'cap-2'});
  assert.deepEqual(await purchaseParams(),{view:'planning',productId:'cap-2'});
  assert.equal(await input('cost').inputValue(),'1.25');
  await input('pricing-product').selectOption({label:'AI-225P-S01'});
  assert.equal(await input('cost').inputValue(),'0.86');
  for(const [key,value] of Object.entries({packaging:'0.20',target:'1','EBAY-postage':'0.93','EBAY-buyerPostage':'1.55','EBAY-fee':'13','EBAY-ad':'3','EBAY-fixed':'0.30','WEBSITE-fee':'2','WEBSITE-fixed':'0.20'}))await input(key).fill(value);
  await planner.getByRole('button',{name:/Copy eBay/}).click();
  await planner.getByRole('button',{name:'Try APPARITION10'}).click();
  assert.equal(await input('WEBSITE-discount').inputValue(),'10.00');
  assert.match(await planner.locator('.oi-gap').innerText(),/Website yields £0.48 more per order/);
  const actual=await planner.locator('.oi-block').last().locator('.oi-total').allTextContents();
  assert.deepEqual(actual,['£2.84','£2.36']);
  const exportBtn=planner.getByRole('button',{name:'Export price comparison'});
  assert(await exportBtn.isVisible());
  await planner.locator('.oi-block').last().evaluate(el=>scrollTo({top:scrollY+el.getBoundingClientRect().top-90,behavior:'instant'}));
  await page.screenshot({path:path.join(out,'comparison-'+size+'.png')});
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  await page.screenshot({path:path.join(out,'omni-'+size+'.png'),fullPage:true});
  assert(await planner.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Pricing overflow at '+size);
  assert(await planner.evaluate(el=>[...el.querySelectorAll('input, select, button')].filter(x=>x.offsetWidth).every(x=>{
   const b=x.getBoundingClientRect();return b.left>=-1&&b.right<=innerWidth+1;
  })),'Pricing fields outside viewport at '+size);
  await input('WEBSITE-threshold').fill('3.59');
  assert.equal(await planner.locator('.oi-block').last().locator('.oi-total').first().innerText(),'£1.32');
  await input('WEBSITE-ad').fill('100');
  assert(!(await exportBtn.isVisible()));
  assert.equal(await input('WEBSITE-ad').getAttribute('aria-invalid'),'true');
  assert.deepEqual((await page.evaluate(()=>window.requests)).sort(),['command63_financial_nexus','omniscience74_outlays','omniscience92-report']);
  await page.evaluate(()=>window.workspace.lock());
  assert.equal(await planner.count(),0);
  assert.deepEqual(failures,[]);
  console.log('PASS OMNISCIENCE II '+size+'px, SKU history, no website sales, discount, delivery, validity, no extra requests, lock');
 }finally{await context.close();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-dev-shm-usage']});
 try{for(const size of [1440,390,320])await exercise(browser,size);}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
