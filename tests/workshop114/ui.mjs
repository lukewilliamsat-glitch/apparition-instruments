import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 let outcome='sent',sent=[];
 await context.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url());
   if(url.hostname==='127.0.0.1')return route.continue();
   if(url.pathname.endsWith('/contact-enquiry')){
     if(request.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'http://127.0.0.1:8794','access-control-allow-headers':'apikey,content-type,accept','access-control-allow-methods':'POST,OPTIONS'}});
     sent.push(JSON.parse(request.postData()));
     return route.fulfill({status:outcome==='sent'?200:outcome==='rate_limited'?429:202,headers:{'access-control-allow-origin':'http://127.0.0.1:8794','content-type':'application/json'},body:JSON.stringify({state:outcome})});
   }
   return route.abort();
 });
 const page=await context.newPage();
 await page.goto('http://127.0.0.1:8794/services/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>!document.querySelector('#service-enquiry button[type=submit]').disabled);
 assert.equal(await page.locator('.site-header a[href="/services/"]').count(),1);
 await page.locator('[data-service-request=setup-rewire]').click();
 assert.equal(await page.locator('[name=service]').inputValue(),'setup-rewire');
 await page.fill('[name=name]','Fixture service enquiry');
 await page.fill('[name=email]','workshop-fixture@example.invalid');
 await page.fill('[name=guitar]','Fixture guitar');
 await page.fill('[name=issues]','Scratchy control');
 await page.fill('[name=electronics]','Pickup installation request');
 await page.fill('[name=additional]','Discuss fret polish');
 await page.fill('[name=timescale]','Flexible');
 await page.locator('#service-enquiry button[type=submit]').click();
 await page.waitForFunction(()=>!document.querySelector('#enquiry-success').hidden);
 assert.equal(sent.length,1);assert.equal(sent[0].category,'other');assert.equal(sent[0].website,'');
 assert.deepEqual(Object.keys(sent[0]).sort(),['category','email','message','name','orderReference','submissionId','website']);
 for(const text of ['£100','Fixture guitar','Scratchy control','Pickup installation request','Discuss fret polish','Flexible'])assert(sent[0].message.includes(text));
 await page.reload({waitUntil:'domcontentloaded'});
 outcome='uncertain';
 await page.setViewportSize({width:390,height:844});
 await page.waitForFunction(()=>!document.querySelector('#service-enquiry button[type=submit]').disabled);
 await page.locator('.menu-button').click();
 assert.equal(await page.locator('#mobile-nav a[href="/services/"]').isVisible(),true);
 await page.locator('.menu-button').click();
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.fill('[name=name]','Fixture retained details');
 await page.fill('[name=email]','workshop-fixture@example.invalid');
 await page.fill('[name=guitar]','Fixture guitar');
 await page.selectOption('[name=service]','harness-installation');
 await page.locator('#service-enquiry button[type=submit]').click();
 await page.waitForFunction(()=>document.querySelector('#enquiry-status').dataset.state==='uncertain');
 assert.equal(await page.locator('#service-enquiry').isVisible(),true);
 assert.equal(await page.locator('[name=guitar]').inputValue(),'Fixture guitar');
 assert.equal(await page.locator('#enquiry-success').isVisible(),false);
 console.log(JSON.stringify({fixture_only:true,structured_request:true,shared_contact_contract:true,sent_confirmation:true,uncertain_retains_details:true,desktop_navigation:true,mobile_navigation:true,mobile_width:true}));
}finally{await browser.close();}
