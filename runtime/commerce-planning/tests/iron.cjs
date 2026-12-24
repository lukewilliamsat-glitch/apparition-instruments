const {chromium}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const site=path.resolve('static'),origin='https://ironclad.test';
const id='00000000-0000-4000-8000-000000000001',user='00000000-0000-4000-8000-000000000002';
const inventory=[['cap','AI-CAP-CDE-225P-473J-S01','Cornell Dubilier 225P Orange Drop 0.047 µF',5],['pot','AI-POT-500K-S01','CTS 500 kΩ potentiometer',111]].map(([component_id,sku,name,n])=>({
 component_id,sku,name,physical:n,available:n,revision:1,reconciliation:false,known_units:n,incoming:0,covered:n,
 pool:{reservationIntegrity:'consistent',balanceDelta:0,units:n,costedUnits:n,onHand:n,available:n,knownValueMinor:n*59}}));
const supplier={id:'vendor',name:'Workshop supplier',active:true};
async function journey(browser,width){
 const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',locale:'en-GB',reducedMotion:'reduce'});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(14000);
 // Everything is local. Any unknown read or write fails this test.
 await context.route('**/*',async route=>{
  const r=route.request(),u=new URL(r.url());
  if(u.origin===origin&&r.method()==='GET'){
   const file=path.resolve(site,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));
   if(file.startsWith(site+path.sep)&&fs.existsSync(file))return route.fulfill({path:file,contentType:file.endsWith('.mjs')?'text/javascript':undefined});
  }else if(u.origin==='https://acdxpxvksvdwfajntzfx.supabase.co'){
   const reply=json=>route.fulfill({json,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'apikey,authorization,content-type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}});
   if(r.method()==='OPTIONS')return reply({});
   if(r.method()==='GET'){
    if(u.pathname==='/auth/v1/user')return reply({id:user});
    if(u.pathname==='/rest/v1/admin_members')return reply([{user_id:user}]);
    if(u.pathname==='/rest/v1/orders'&&u.searchParams.get('id')==='in.('+id+')')return reply([{id,order_date:'2026-12-22',sales_channel:'EBAY',total_pence:3000,payment_status:'paid',refunded_pence:0,status:'dispatched',items:[
     {type:'component',productId:'cap',sku:'old',quantity:6,snapshot:{componentId:'cap'}},
     {type:'kit',quantity:3,snapshot:{stockRequirements:[{componentId:'cap',quantity:2},{componentId:'pot',quantity:4}]}}]}]);
   }
   if(r.method()==='POST'){
    const body=r.postDataJSON();
    if(u.pathname==='/rest/v1/rpc/ironclad69_checks')return reply({inactive:[]});
    if(u.pathname==='/rest/v1/rpc/ironclad69_read'){
     switch(body.p_view){
      case 'inventory':return reply(inventory);
      case 'suppliers':return reply([supplier]);
      case 'purchaseChoices':return reply(inventory);
     }
    }
    if(u.pathname==='/rest/v1/rpc/command63_financial_nexus'){
     const records=body.p_from<='2026-12-22'&&body.p_to>='2026-12-22'?[{orderId:id,day:'2026-12-22',total:3000,refund:0,currency:'GBP',channel:'EBAY',classifiedTest:false,archived:false,kind:'unknown'}]:[];
     return reply({version:1,records,groups:[],scopeRevision:'a'.repeat(64),page:{rows:[]}});
    }
   }
  }
  errors.push(r.method()+' '+u.pathname);return route.abort();
 });
 await context.addInitScript(()=>{
  localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'test-only',refresh_token:'test-only',expires_at:Date.now()/1000+7200}));
 });
 await page.clock.setFixedTime(new Date('2026-12-24T12:10:00Z'));
 const click=name=>page.getByRole('button',{name,exact:true}).first().click();
 const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Planner exceeds '+width);
 const capture=async name=>{
  await fits();
  if(process.env.IRON_SHOTS){
   fs.mkdirSync(process.env.IRON_SHOTS,{recursive:true});
   await page.evaluate(async()=>{
    window.scrollTo({top:0,behavior:'instant'});
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
   });
   await page.screenshot({path:path.join(process.env.IRON_SHOTS,'iron-'+name+'-'+width+'.png'),fullPage:true});
  }
 };
 try{
  await page.goto(origin+'/admin/ironclad/?view=planning');
  await page.locator('.ip-velocity').waitFor();
  assert.match(await page.locator('.ip').innerText(),/1 paid orders?/);
  assert.match(await page.locator('.ip-metrics').first().innerText(),/1 item · 0 unpriced/);
  await capture('demand');
  await click('Plan '+inventory[0].sku);
  assert.equal(await page.getByLabel('Units to price').inputValue(),'16');
  const field=name=>page.getByLabel(name,{exact:true});
  await field('Supplier').selectOption(supplier.id);
  await field('Units to price').fill('50');
  await field('Basket delivery £').fill('4.00');
  await field('Price breaks · quantity @ £ each').fill('1 @ 0.61\n100 @ 0.53');
  await click('Compare quantities');
  await page.locator('.ip-summary table').waitFor();
  await capture('quote');
  await click('Add to basket');
  assert.match(await page.locator('.ip-basket').innerText(),/£34\.50/);
  await click('Edit');
  await field('Units to price').fill('100');
  await click('Compare quantities');await click('Replace line');
  assert.match(await page.locator('.ip-basket').innerText(),/£57\.00/);
  await capture('basket');
  await click('Review in Procurement');
  await page.getByText('New purchase order',{exact:true}).waitFor();
  assert.equal(await field('Supplier').inputValue(),supplier.id);
  assert.equal(await field('Line total (£)').inputValue(),'53.00');
  assert.equal(await field('Quantity purchased').inputValue(),'100');
  assert.equal(await field('Amount paid (£)').inputValue(),'57.00');
  // A reused historical SKU must never outrank the exact component ID.
  if(width===390){
   const base=origin+'/admin/ironclad/?view=planning&productId=';
   await page.goto(base+'cap&sku='+inventory[1].sku);
   await page.locator('.ip-review h3').first().waitFor();
   assert.equal(await field('Search component or SKU').inputValue(),inventory[0].sku);
   assert.equal(await page.locator('.ip-review h3').first().innerText(),inventory[0].name);
   assert.match(await page.locator('.ip').innerText(),/recorded SKU differs/);
   await page.goto(base+'retired&sku='+inventory[1].sku);
   await page.locator('.ip-velocity').waitFor();
   assert.match(await page.locator('.ip').innerText(),/No component was selected/);
   assert.equal(await page.locator('.ip-review').isVisible(),false);
   assert.equal(await field('Search component or SKU').inputValue(),'');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS IRONCLAD VII',width,'authenticated shell fixture, sales, quantity breaks, basket changes and unsaved purchase preview');
 }catch(e){console.log('IRONCLAD fixture',errors,(await page.locator('body').innerText()).slice(-950));throw e;}
 finally{await context.close();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--disable-dev-shm-usage']});
 try{for(const width of [1440,390,320])await journey(browser,width);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

