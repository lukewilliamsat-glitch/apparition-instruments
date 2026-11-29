import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright';
let rows=JSON.parse(fs.readFileSync(new URL('./seed.json',import.meta.url),'utf8')).map(s=>({...s,revision:1,updated_at:new Date().toISOString()}));
let saves=0,mail=[],stale=false;
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
 const context=await browser.newContext({viewport:{width:1400,height:1000}});
 await context.addInitScript(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture-admin-only',refresh_token:'fixture-refresh-only',expires_at:Math.floor(Date.now()/1000)+7200})));
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());if(url.hostname==='127.0.0.1')return route.continue();
  const headers={'access-control-allow-origin':'http://127.0.0.1:8795','access-control-allow-headers':'apikey,content-type,accept,authorization','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'};
  const reply=(body,status=200)=>route.fulfill({status,headers,body:JSON.stringify(body)});
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(url.pathname==='/auth/v1/user')return reply({id:'00000000-0000-4000-8000-000000000001'});
  if(url.pathname==='/rest/v1/admin_members')return reply([{user_id:'00000000-0000-4000-8000-000000000001'}]);
  if(url.pathname.endsWith('/workshop114a_catalogue'))return reply({schema:1,services:rows.filter(s=>s.status==='published').map(({status,revision,updated_at,...s})=>s)});
  if(url.pathname.endsWith('/workshop114a_admin_catalogue')){assert.equal(request.headers().authorization,'Bearer fixture-admin-only');return reply({schema:1,services:rows});}
  if(url.pathname.endsWith('/workshop114a_service_save')){
   assert.equal(request.method(),'POST');assert.equal(request.headers().authorization,'Bearer fixture-admin-only');
   const body=JSON.parse(request.postData()),existing=rows.find(s=>s.id===body.p_id);saves++;
   if(stale)return reply({code:'40001'},409);
   assert.equal(body.p_expected_revision,existing?.revision||0);assert.match(body.p_request_id,/^[a-f0-9-]{36}$/);
   const saved={...body.p_service,id:body.p_id,revision:(existing?.revision||0)+1,updated_at:new Date().toISOString()};rows=rows.filter(s=>s.id!==saved.id).concat(saved);return reply(saved);
  }
  if(url.pathname.endsWith('/contact-enquiry')){mail.push(JSON.parse(request.postData()));return reply({state:'sent'});}
  return route.abort();
 });
 const page=await context.newPage();
 await page.goto('http://127.0.0.1:8795/admin/workshop/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.body.classList.contains('admin-authorized'));
 assert.equal(await page.locator('[data-workspace=workshop]').count(),1);
 assert.equal(await page.locator('#service-list button').count(),16);
 await page.locator('.service-item').filter({has:page.getByText('Standard setup',{exact:true})}).click();
 await page.fill('[name=name]','Setup fixture updated');await page.selectOption('[name=pricing]','from');await page.fill('[name=price]','45.67');await page.fill('[name=description]','<img src=x onerror="alert(1)"> Fixture description');await page.fill('[name=display_order]','2');
 assert.equal(saves,0);assert.equal(rows.find(s=>s.id==='setup').name,'Standard setup');
 await page.locator('#service-editor [type=submit]').click();
 await page.waitForFunction(()=>document.querySelector('#workshop-status').textContent.startsWith('Saved.'));
 assert.equal(saves,1);assert.equal(rows.find(s=>s.id==='setup').price_pence,4567);
 const publicPage=await context.newPage();await publicPage.goto('http://127.0.0.1:8795/services/',{waitUntil:'domcontentloaded'});
 await publicPage.waitForSelector('[data-service=setup]');
 assert.equal(await publicPage.locator('[data-service=setup] h3').textContent(),'Setup fixture updated');assert.equal(await publicPage.locator('[data-service=setup] .service-price').textContent(),'From £45.67');assert.equal(await publicPage.locator('[data-service=setup] img').count(),0);
 await publicPage.locator('[data-service=setup] a').click();await publicPage.fill('[name=name]','Fixture customer');await publicPage.fill('[name=email]','fixture@example.invalid');await publicPage.fill('[name=guitar]','Fixture instrument');await publicPage.locator('#service-enquiry [type=submit]').click();await publicPage.waitForFunction(()=>!document.querySelector('#enquiry-success').hidden);assert(mail[0].message.includes('From £45.67'));
 await page.selectOption('[name=status]','hidden');await page.locator('#service-editor [type=submit]').click();await page.waitForFunction(()=>document.querySelector('#workshop-status').textContent.startsWith('Saved.'));
 await publicPage.reload({waitUntil:'domcontentloaded'});await publicPage.waitForSelector('[data-service]');assert.equal(await publicPage.locator('[data-service=setup]').count(),0);assert.equal(await publicPage.locator('option[value=setup]').count(),0);
 await page.selectOption('[name=status]','archived');await page.locator('#service-editor [type=submit]').click();await page.waitForFunction(()=>document.querySelector('#workshop-status').textContent.startsWith('Saved.'));assert.equal(rows.find(s=>s.id==='setup').status,'archived');
 await page.locator('#new-service').click();await page.fill('[name=name]','New fixture service');await page.fill('[name=description]','Fixture quotation');await page.selectOption('[name=category]','fretwork');await page.selectOption('[name=status]','published');await page.locator('#service-editor [type=submit]').click();await page.waitForFunction(()=>document.querySelector('#workshop-status').textContent.startsWith('Saved.'));assert.equal(rows.at(-1).pricing,'quote');
 stale=true;await page.fill('[name=name]','Stale fixture');await page.locator('#service-editor [type=submit]').click();await page.waitForFunction(()=>document.querySelector('#workshop-status').textContent.includes('changed elsewhere'));assert.equal(await page.locator('#service-editor').isVisible(),false);
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.evaluate(()=>document.dispatchEvent(new Event('admin:conceal')));assert.equal(await page.locator('#service-editor').isVisible(),false);
 console.log(JSON.stringify({fixture_only:true,admin_gate:true,explicit_save:true,decimal_gbp:true,public_updates_without_deploy:true,from_pricing:true,quotation_creation:true,hide_archive:true,stale_rejection:true,text_safe:true,live_enquiry_snapshot:true,mobile_width:true,session_lock:true}));
}finally{await browser.close();}
