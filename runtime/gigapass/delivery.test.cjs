const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const width of [375,1280]){
 const page=await browser.newPage({viewport:{width,height:880}});
 page.on('pageerror',e=>console.error(e));page.setDefaultTimeout(2800);
 await page.route('**/*',route=>{
 const path=new URL(route.request().url()).pathname;
 if(path.includes('admin-gate'))return route.fulfill({contentType:'application/javascript',body:''});
 const loc='static'+path;
 return fs.existsSync(loc)&&fs.statSync(loc).isFile()?route.fulfill({path:loc,contentType:path.endsWith('.mjs')?'application/javascript':undefined}):route.abort();
 });
 await page.goto('https://fixture.test/admin/delivery/index.html');
 await page.evaluate(async()=>{
 document.body.classList.add('admin-authorized');
 document.body.setAttribute('data-overseer-fixture','');
 const {bootDelivery}=await import('./delivery.mjs');
 const base={id:'standard',name:'UK Delivery',description:'Standard UK delivery',price:399,minUnits:0,minOrder:0,deliveryDays:2,dispatchDays:1};
 const active={methods:[base,{...base,id:'method-2',deliveryDays:1,name:'Next Day+',price:499}],freeEnabled:true,freeThreshold:5000,overrides:[],promo:null};
 window.db={active,draft:active,revision:5};window.calls=[];
 await bootDelivery({repo:{deliveryRead:async()=>structuredClone(db),deliveryCostIntelligence:async()=>({orders:5,postageMinor:800,shippingMinor:399,shippingOrders:3,packagingOrders:2,contributionMinor:null}),deliveryPreview:async(c,sub)=>c.methods.map((x,i)=>({...x,price:i===0&&c.freeEnabled&&sub>=c.freeThreshold?0:x.price})),deliveryWrite:async(r,a,c)=>{
 if(r!==db.revision||window.conflict&&a==='activate')throw Error();
 calls.push(a);db.revision++;if(a==='draft')db.draft=c;else db.active=db.draft;return structuredClone(db);
 }}}).ready;
 });
 assert(await page.locator('#delivery-save').isDisabled());
 await page.locator('#preview-options .preview-option').first().waitFor();
 assert.equal(await page.locator('#preview-total').textContent(),'£38.99');
 await page.locator('#preview-subtotal').fill('50.00');
 await page.waitForFunction(()=>document.getElementById('preview-total').textContent==='£50.00');
 await page.locator('#preview-options input').last().check();assert.equal(await page.locator('#preview-total').textContent(),'£54.99');
 assert.equal(await page.locator('#contribution').textContent(),'Unavailable');
 const overflow=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,elements:[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).map(e=>[e.tagName,e.id,e.className,e.getBoundingClientRect().right]).slice(0,12)}));assert(overflow.scroll<=overflow.width,JSON.stringify(overflow));
 await page.locator('[name=price]').first().fill('2.45');
 await page.locator('#delivery-add').click();
 await page.locator('[name=methodName]').last().fill('Tracked');
 await page.locator('[name=price]').last().fill('5.95');
 await page.locator('#delivery-save').click();
 await page.waitForFunction(()=>window.calls.length===2&&document.getElementById('delivery-save').disabled);
 assert.deepEqual(await page.evaluate(()=>[calls,db.active.methods.length,db.active.methods[0].price,db.active.methods[1].deliveryDays,db.active.freeThreshold]),[['draft','activate'],3,245,1,5000]);
 await page.locator('.delivery-entry button').last().click();
 await page.locator('[name=free]').uncheck();
 await page.evaluate(()=>window.conflict=true);
 await page.locator('#delivery-save').click();
 await page.locator('#retry').waitFor();assert(await page.locator('#retry').isVisible());assert.equal(await page.evaluate(()=>db.active.freeEnabled),true);
 await page.locator('#retry').click();await page.locator('#delivery-form').waitFor();assert(await page.locator('[name=free]').isChecked());
 await page.locator('[name=price]').first().fill('2.456');assert(await page.locator('#delivery-save').isDisabled());
 await page.close();console.log('Delivery passed',width);
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
