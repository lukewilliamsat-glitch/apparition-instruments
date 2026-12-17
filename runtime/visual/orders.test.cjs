const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const actor='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000004',date='2026-11-30T12:00:00Z';
const order={id,reference:'AI-TEST-04',createdAt:date,paidAt:date,orderDate:date.slice(0,10),customer:{name:'Example customer',email:''},delivery:{},channel:'EBAY',paymentStatus:'paid',fulfilmentStatus:'ready_to_dispatch',externalReference:'Test reference',pricing:{subtotal:718,delivery:0,total:718},refundedPence:0,statusHistory:[{at:date,status:'pending',source:'admin'}],items:[{productId:'test',name:'CDE 225P · 0.022µF',type:'component',quantity:2,unitPrice:359,lineTotal:718,snapshot:{manufacturer:'CDE'}}]};
const hash='f'.repeat(64);
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
 fs.mkdirSync('review',{recursive:true});
 let errors=[];
 try{
 const {financeDraft}=await import('../../static/admin/orders/finance-ui.mjs');
 const doc=financeDraft(order);
 doc.costs.shipping={minor:91,state:'confirmed',source:'Recorded postage evidence'};doc.costs.packaging={minor:10,state:'estimated',source:'QUARTERMASTER historical packaging fixture'};doc.lines[0].costState='estimated';doc.lines[0].unitCostMicro=400000;
 const calc={partialMinor:403,provisional:['Estimated acquisition'],unknown:['Missing advertising charge coverage'],conflicts:[],fulfilmentCosts:{shipping:91,packaging:10},netRevenueMinor:718,cogsMinor:80,transactionMinor:134,productRevenueMinor:718,refundMinor:0,discountDisplayMinor:0};
 for(const size of [1440,1280,390]){
 const p=await b.newPage({viewport:{width:size,height:size===1280?800:940}}),out='review/after-order-'+size;
 p.setDefaultTimeout(4000);
 p.on('console',m=>{if(m.text().includes('Admin startup failed'))errors.push(m.text())});
 p.on('pageerror',e=>errors.push(e.stack));
 await p.addInitScript(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture.eyJpc3MiOiJodHRwczovL2FjZHhweHZrc3Zkd2Zham50emZ4LnN1cGFiYXNlLmNvL2F1dGgvdjEifQ==.fixture',refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600})));
 await p.route('**/*',async r=>{
  const u=new URL(r.request().url()),path=u.pathname;
  if(u.hostname!=='fixture.test'){
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
   if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
   let json=[];
   if(path==='/auth/v1/user')json={id:actor};
   if(path.endsWith('/admin_members'))json=[{user_id:actor}];
   if(path.endsWith('/command63_financial_read'))json={version:1,orderId:id,orderBasisHash:hash,revision:0,document:null,orderBasisMatches:true};
   if(path.endsWith('/command63_financial_nexus'))json={version:1,scopeRevision:hash,records:[{orderId:id,orderBasisHash:hash,policyVersion:'nexus-b1.1',evidenceVersion:hash,savedFinanceRevision:0,document:doc,calculation:calc,kind:'partial'}]};
   if(path.endsWith('/command63_financial_save'))errors.push('unexpected save');
   return r.fulfill({json,headers});
  }
  let f='static'+path+(path.endsWith('/')?'index.html':'');
  if(/^\/admin\/(assembly|component)-repository.mjs$/.test(path))return r.fulfill({body:fs.readFileSync(f,'utf8').replace("typeof window==='undefined'","true").replace('if(browserRepository)return browserRepository;',''),contentType:'application/javascript'});

  if(path==='/backend/order-data.mjs')return r.fulfill({contentType:'application/javascript',body:fs.readFileSync(f,'utf8').replace('function currentAdminOrderRepository(){','function currentAdminOrderRepository(){return {list:async()=>['+JSON.stringify(order)+'],aftercare:async()=>[]};')});
  return fs.existsSync(f)?r.fulfill({path:f,contentType:f.endsWith('mjs')?'application/javascript':undefined}):r.fulfill({status:404,body:''})
 });
 try{
  await p.goto('https://fixture.test/admin/orders/?id='+id);
  await p.waitForFunction(()=>document.querySelector('.vc-metrics')?.textContent.includes('£4.03'),null,{timeout:12000});
  await p.evaluate(()=>document.fonts.ready);
  const tab=name=>p.locator('#vc-tab-'+name);
  await p.screenshot({path:out+'.jpg',quality:85,fullPage:true});
  fs.writeFileSync(out+'.html',await p.content());
  await tab('Overview').waitFor();
  assert.match(await p.locator('.vc-metrics').innerText(),/Partial contribution/i);
  assert.match(await p.locator('.vc-metrics').innerText(),/£4.03/);
  assert.match(await p.locator('.vc-attention').innerText(),/Missing advertising/);
  for(const name of ['Items','Financials','Fulfilment','Aftercare','History','Overview']){
   await tab(name).click();
   const panel=p.locator('#vc-panel-'+name);
   assert(await panel.isVisible());assert.equal(await p.locator('.vc-order-panel:visible').count(),1);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),size,name);
   if(name==='Financials'){
    await p.screenshot({path:out.replace('order','financial')+'.jpg',quality:86,fullPage:true});
    await p.locator('.vc-evidence summary').first().click();
    assert(await p.locator('.vc-evidence[open]').isVisible());
    assert.match(await panel.innerText(),/Advertising fees/i);
   }
   if(name==='Fulfilment'){
    assert(await p.locator('#order-status-form').isVisible());
    assert(await p.locator('.dispatch-details').isVisible());
   }
  }
  await p.locator('.vc-edit').click();
  assert(await p.locator('.external-order-edit').isVisible());
  await p.locator('.external-order-edit').getByRole('button',{name:'Cancel',exact:true}).click();
  await tab('Overview').press('ArrowRight');assert(await p.locator('#vc-panel-Items').isVisible());
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await p.waitForTimeout(350);
  assert.equal(await p.locator('#order-status-form').count(),1);assert(await p.locator('#vc-panel-Items').isVisible());
  await p.goto('https://fixture.test/admin/orders/?id='+id+'&financeAudit=1');
  await p.locator('#vc-panel-Financials').waitFor();
  await p.evaluate(()=>document.dispatchEvent(new Event('admin:conceal')));
  assert.equal(await p.locator('.vc-metrics').count(),0);
 }catch(e){errors.push(out+' '+e.stack+' '+(await p.locator('body').innerText()).slice(-540))}
 await p.close();
 }
 }finally{await b.close()}
 fs.writeFileSync('review/orders-errors.txt',errors.join('\n'));
 if(errors.length){console.error(errors);process.exitCode=1}
})()
