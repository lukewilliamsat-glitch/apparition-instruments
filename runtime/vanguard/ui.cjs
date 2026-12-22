const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
 try{for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:900}});let errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.hostname!=='fixture.test')return r.abort();
   if(u.pathname.endsWith('/'))return r.fulfill({contentType:'text/html',body:'<!doctype html><html><head></head><body><main class="admin-main"><h1>Workspace fixture</h1><div id="queue"></div></main><script type="module">import {mountAdminShell,uiNode} from "/admin/application.mjs?build=vanguard1";import {mountWorklist} from "/admin/orders/reconciliation-worklist.mjs?build=vanguard1";document.body.classList.add("admin-authorized");mountAdminShell(document,uiNode(document,"button","Sign out"));window.queue=mountWorklist({root:document.querySelector("#queue"),el:(tag,t,c)=>uiNode(document,tag,t,c),path:x=>x});</script></body></html>'});
   const file=path.resolve('static'+u.pathname);if(!file.startsWith(path.resolve('static')+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.abort();
   return r.fulfill({path:file,contentType:u.pathname.endsWith('.mjs')?'application/javascript':undefined});
  });
  for(const [href,tab,parent,n] of [['overview','Overview','overview',3],['omniscience','Financials','overview',3],['dominion','Stock & packing','overview',3],['email-templates','Templates','templates',2],['email-preview','Preview','templates',2]]){
   await page.goto('https://fixture.test/admin/'+href+'/');
   await page.locator('.command-subtabs').waitFor();
   assert.equal(await page.locator('.command-subtabs a').count(),n);
   assert.equal(await page.locator('.command-subtabs a[aria-current="page"]').textContent(),tab);
   assert.equal(await page.locator('#admin-sidebar [aria-current="page"]').getAttribute('data-workspace'),parent);
   const groups=await page.locator('#admin-sidebar h2').allTextContents();
   assert.deepEqual(groups.slice(0,4),['Workspace','Sales','Stock & purchasing','Catalogue']);
   assert.equal(await page.locator('#admin-sidebar [data-workspace=omniscience],#admin-sidebar [data-workspace=dominion],#admin-sidebar [data-workspace=email]').count(),0);
   assert.equal(await page.locator('#admin-sidebar [data-workspace=templates]').count(),1);
  }
  await page.evaluate(()=>{
   window.queue.update([{order:{id:'a',reference:'A'},tags:['unchecked']},{order:{id:'b',reference:'B'},tags:['advertising']},{order:{id:'c',reference:'C'},tags:['ready']}]);
  });
  await page.locator('.nexus-queue-head').click();
  assert.match(await page.locator('.nexus-queue-status').textContent(),/1 identified for review.*1 pending/);
  assert.deepEqual(await page.locator('.nexus-queue-table tbody tr td:first-child').allTextContents(),['B']);
  await page.locator('#nexus-queue-filter').selectOption('unchecked');
  assert.deepEqual(await page.locator('.nexus-queue-table tbody tr td:first-child').allTextContents(),['A']);
  assert.deepEqual(errors,[]);await page.close();
  console.log('PASS navigation tabs, sidebar order, pending vs review at '+width+'px');
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
