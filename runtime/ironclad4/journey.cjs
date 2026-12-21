// Private, deterministic browser fixtures. No production network routes.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
 try{for(const width of [1366,390,320]){
  const p=await browser.newPage({viewport:{width,height:930},isMobile:width<700,hasTouch:width<700});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url()),f=path.resolve('static'+u.pathname);
   if(u.hostname!=='fixture.test'||!f.startsWith(path.resolve('static')+'/'))return r.abort();
   if(f.endsWith('admin-gate.mjs'))return r.fulfill({body:'',contentType:'application/javascript'});
   return fs.existsSync(f)?r.fulfill({path:f}):r.abort();
  });
  await p.goto('https://fixture.test/admin/ironclad/index.html?view=purchases');
  await p.evaluate(async()=>{
   document.body.classList.add('admin-authorized');
   const {mountArmoury}=await import('./app.mjs');
   const header={id:'p',supplier_id:'s',supplier:'Parts',reference:'TEST',state:'partial',revision:2,charges:{freight:0},purchase_date:'2026-01-01',currency:'GBP',method:'quantity',ordered_qty:10,received_qty:5,total_minor:100};
   const lines=[{id:'l',component_id:'t',name:'Finished',quantity:10,received:5,merchandise_minor:100,allocation_minor:0}];
   window.writes=[];
   mountArmoury(document.querySelector('#armoury'),{
    read:async v=>({purchases:[header],suppliers:[{id:'s',name:'Parts',active:true}],purchaseChoices:[...lines,{component_id:'c',name:'Capacitor'}]})[v]||[],
    purchaseRead:async()=>({header,lines,history:[]}),purchaseSummary:async()=>({}),
    purchasePreview:async d=>({stock:'keep',preview:'verified',voided:d.operation==='void',released:[{from:'Finished',units:5,to:d.operation?null:'Capacitor'}],previousTotalMinor:100,totalMinor:d.operation?0:100,remainingDeltaMinor:-30,consumedDeltaMinor:-20,consumedUnits:2}),
    write:async(id,action,d)=>{window.writes.push([action,d]);return {}}
   });
  });
  const click=name=>p.getByRole('button',{name,exact:true}).click();
  const input=name=>p.getByLabel(name,{exact:true}),part=input('Purchased component'),amount=input('Line total (£)'),qty=input('Quantity purchased'),mode=input('How is VAT shown?'),vat=input('VAT added separately (£)'),paid=input('Amount paid (£)'),why=input('Why is the payment different?'),delivery=input('Delivery (£)'),split=input('Split delivery');
  const choose=async i=>{
   await part.nth(i).fill('Cap');
   await p.getByRole('option',{name:'Capacitor',exact:true}).click();
  };
  const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await click('Edit purchase');
  await input('Correction reason').fill('Invoice checked');
  assert(await why.isHidden()&&await vat.isHidden()&&await split.isHidden());
  assert(await input('Unlink all receipts for this line').isHidden());
  await p.getByText(/Receipt corrections ·/).click();
  assert((await input('Unlink all receipts for this line').boundingBox()).width<24);
  await p.getByText(/Receipt corrections ·/).click();
  await p.getByText('Advanced corrections',{exact:true}).click();await click('Preview void');
  await p.getByText('Void TEST?').waitFor();await click('Back');
  await choose(0);await amount.fill('16.92');await qty.fill('12');
  await click('Add purchase line');await choose(1);await amount.last().fill('21.24');await qty.last().fill('10');
  await mode.selectOption('extra');await vat.fill('7.63');
  assert.equal(await paid.inputValue(),'45.79');await fit();
  await delivery.fill('2.20');
  const checkVAT=async()=>{
   assert.match(await p.locator('.line-total').first().innerText(),/VAT £3.38/);
   assert.match(await p.locator('.line-total').last().innerText(),/VAT £4.25/);
  };
  await checkVAT();
  assert.match(await p.locator('.line-total').first().innerText(),/Delivery £1.20/);
  await split.selectOption('value');await checkVAT();
  assert.match(await p.locator('.line-total').first().innerText(),/Delivery £0.97/);
  await split.selectOption('quantity');
  await paid.fill('48.01');assert(await why.isVisible());await fit();
  await click('Preview correction');assert.equal(await p.locator('dialog').count(),0);
  await click('Use invoice total');assert(await why.isHidden());assert.equal(await paid.inputValue(),'47.99');
  if(process.env.REVIEW)await p.screenshot({path:'qa/iv-'+width+'.png',fullPage:true});
  await click('Preview correction');await click('Apply correction');await click('Create purchase order');
  const [[action,d]]=await p.evaluate(()=>writes);
  assert.equal(action,'purchaseCorrection');assert.equal(d.method,'manual');assert.deepEqual(d.lines.map(x=>x.allocationMinor),[458,525]);
  assert.equal(d.preview,'verified');assert(!d.payment);assert.equal(d.lines[0].componentId,'c');
  await input('Supplier').selectOption('s');await input('Purchase reference').fill('Test');
  const amounts=['16.92','5.20','5.48','18.10','1.65','19.20','11.10','2.04'];
  for(let i=0;i<amounts.length;i++){
   if(i)await click('Add purchase line');
   await part.nth(i).focus();await p.getByRole('option',{name:'Capacitor',exact:true}).waitFor();
   await part.nth(i).press('ArrowUp');await part.nth(i).press('Enter');
   await amount.nth(i).fill(amounts[i]);await qty.nth(i).fill(String([12,1,1,10,1,10,10,10][i]));
  }
  await mode.selectOption('extra');await vat.fill('15.94');assert.equal(await paid.inputValue(),'95.63');
  await mode.selectOption('included');assert.equal(await paid.inputValue(),'79.69');
  await mode.selectOption('extra');await click('Save purchase draft');
  const data=await p.evaluate(()=>writes[1]);assert.equal(data[1].charges.nonRecoverableTax,1594);
  assert.equal(data[1].lines.reduce((n,x)=>n+x.allocationMinor,0),1594);
  assert.deepEqual(errors,[]);await p.close();console.log('PASS VAT, independent delivery, payment visibility, picker, void and correction',width);
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
