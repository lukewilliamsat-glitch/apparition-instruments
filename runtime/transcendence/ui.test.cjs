const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}});page.setDefaultTimeout(5000);
 await page.route('**/*',route=>{const path=new URL(route.request().url()).pathname;if(path.includes('admin-gate'))return route.fulfill({contentType:'application/javascript',body:''});const loc='static'+path;return fs.existsSync(loc)&&fs.statSync(loc).isFile()?route.fulfill({path:loc,contentType:path.endsWith('.mjs')?'application/javascript':undefined}):route.abort();});
 await page.goto('https://fixture.test/admin/ironclad/index.html?view=purchases');
 await page.evaluate(async()=>{
  document.body.classList.add('admin-authorized');const {mountArmoury}=await import('./app.mjs');
  const purchase={id:'order',reference:'T1',supplier:'Supplier',state:'partial',total_minor:249,ordered_qty:50,received_qty:1,charges:{freight:0}};
  window.writes=[];
  mountArmoury(document.querySelector('#armoury'),{
   read:async(name,p)=>name==='purchases'?[purchase]:name==='suppliers'?[{id:'supplier',name:'Supplier',active:true}]:name==='inventory'?[{component_id:'bleed-duncan',physical:200,revision:3}]:name==='batches'?[{id:'unknown',origin:'adjustment',quantity:199,remaining:199,cost_minor:null,measured:0,received_at:'2026-12-16'}]:name==='purchaseChoices'?[{component_id:'bleed-duncan',sku:'DUNCAN',name:'Duncan'}]:[],
   purchaseSummary:async()=>({order:{components:['Duncan'],componentCost:249}}),
   purchaseRead:async()=>({header:{currency:'GBP',charges:{freight:0},state:'partial',revision:4},lines:[{id:'line',name:'Duncan',component_id:'bleed-duncan',quantity:50,received:1,merchandise_minor:249,allocation_minor:0}],history:[]}),
   write:async(id,op,body)=>{writes.push({op,body});return {}}
  });
 });
 await page.getByRole('button',{name:'Record purchase & receive stock'}).click();
 await page.getByLabel('Supplier',{exact:true}).selectOption('supplier');
 await page.getByLabel('Search components').fill('Duncan');
 await page.waitForFunction(()=>document.querySelector('[aria-label="Purchased component"]').value==='bleed-duncan');
 await page.getByLabel('Quantity received',{exact:true}).fill('171.0');
 await page.getByLabel('Total component cost (£)',{exact:true}).fill('2.49');
 await page.getByRole('button',{name:'Record purchase & receive stock'}).click();
 await page.waitForFunction(()=>writes.length===1);
 assert.deepEqual(await page.evaluate(()=>[writes[0].op,writes[0].body.lines[0].quantity,writes[0].body.lines[0].gbpMinor]),['quickPurchase',171,249]);
 await page.getByRole('button',{name:'Review purchase'}).click();
 await page.getByText('Record purchase for stock already counted',{exact:true}).click();
 await page.getByLabel('Outstanding component').selectOption('line');
 await page.getByLabel('Stock already counted').selectOption('unknown');
 await page.getByLabel('Quantity already in stock').fill('49');
 await page.getByLabel('Original receipt date').fill('2026-08-23');
 await page.getByLabel('Invoice or receipt evidence').fill('Verified invoice ABC');
 page.once('dialog',dialog=>dialog.accept());
 await page.getByRole('button',{name:'Review and record cost evidence'}).click();
 await page.waitForFunction(()=>writes.length===2);
 assert.deepEqual(await page.evaluate(()=>[writes[1].op,writes[1].body.revision,writes[1].body.lines[0]]),['receiveCounted',4,{lineId:'line',quantity:49,batchId:'unknown',stockRevision:3,physical:200,lot:''}]);
 console.log('Counted stock workflow verifies original stock, explicit evidence and confirmation before a stock-neutral write.');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
