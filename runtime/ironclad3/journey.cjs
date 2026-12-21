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
  await click('Edit purchase');
  await p.getByLabel('Correction reason').fill('Invoice checked');
  const mode=p.getByLabel('How is VAT shown?'),vat=p.getByLabel('VAT added separately (£)'),sum=p.locator('.cost-summary');
  assert(await vat.isHidden());
  const amounts=['16.92','5.20','5.48','18.10','1.65','19.20','11.10','2.04'];
  for(let i=0;i<amounts.length;i++){
    if(i)await click('Add purchase line');
    await p.getByLabel('Purchased component',{exact:true}).nth(i).selectOption('c');
    await p.getByLabel('Line total (£)').nth(i).fill(amounts[i]);
    await p.getByLabel('Quantity purchased').nth(i).fill(String([12,1,1,10,1,10,10,10][i]));
  }
  assert.match(await sum.innerText(),/Invoice total £79.69/);
  await mode.selectOption('extra');
  await vat.fill('15.94');
  assert.equal(await p.getByLabel('Split delivery, VAT and fees').inputValue(),'value');
  assert.match(await sum.innerText(),/Invoice total £95.63/);
  await p.getByLabel('Amount paid (£)').fill('95.63');
  await click('Preview correction');
  await p.getByText('VAT added £15.94',{exact:true}).waitFor();
  await click('Back');
  await mode.selectOption('included');
  assert(await vat.isHidden());
  assert.match(await sum.innerText(),/Difference £15.94/);
  await click('Preview correction');
  assert.equal(await p.locator('dialog').count(),0);
  await p.getByLabel('Amount paid (£)').fill('');
  for(let i=7;i>0;i--)await p.getByRole('button',{name:'Remove line'}).last().click();
  await p.getByLabel('Line total (£)').fill('95.63');
  assert.match(await sum.innerText(),/No extra VAT · Invoice total £95.63/);
  await p.getByLabel('Line total (£)').fill('1.00');
  await p.getByLabel('Purchased component',{exact:true}).selectOption('c');
  await p.getByLabel('Quantity purchased').fill('3');
  await click('Preview correction');
  await p.getByText(/Unlink 5 × Finished/).waitFor();
  await click('Back');
  await click('Preview void');
  await p.getByText(/Void TEST/).waitFor();
  assert.equal(await p.evaluate(()=>writes.length),0);
  await click('Back');
  await click('Preview correction');await click('Apply correction');
  await p.waitForFunction(()=>writes.length===1);
  const [[action,d]]=await p.evaluate(()=>writes);
  assert.equal(action,'purchaseCorrection');assert.equal(d.lines[0].componentId,'c');assert.equal(d.preview,'verified');assert.equal(d.stock,'keep');assert.equal(d.charges.nonRecoverableTax,0);
  assert.deepEqual(errors,[]);await p.close();console.log('PASS receipt correction and void review',width);
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
