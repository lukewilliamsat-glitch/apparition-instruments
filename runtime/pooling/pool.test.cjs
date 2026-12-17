const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:1280,height:900}});page.setDefaultTimeout(10000);
 const actor='00000000-0000-4000-8000-000000000001';
 const fixtureRows=[{component_id:'cde-022',name:'CDE 225P',sku:'CAP',stock_unit:'unit',category:'capacitors',physical:101,available:101,known_units:94},{component_id:'bleed-premium',name:'Treble bleed',sku:'BLEED',stock_unit:'unit',category:'treble-bleeds',physical:2,available:2,known_units:2}];
 const reads=[],writes=[],errors=[];let deny=false;
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture.eyJpc3MiOiJodHRwczovL2FjZHhweHZrc3Zkd2Zham50emZ4LnN1cGFiYXNlLmNvL2F1dGgvdjEifQ==.fixture',refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600})));
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname;
  if(url.hostname.endsWith('.supabase.co')){
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   let data=[];
   if(p==='/auth/v1/user')data={id:actor};
   else if(p.endsWith('/admin_members'))data=deny?[]:[{user_id:actor}];
   else if(p.endsWith('/rpc/quartermaster116b_history')){
     const {p_action:op,p_data:b}=req.postDataJSON();
     if(op==='route')data={route:'historical',reference:'TEST'};
     else if(op==='catalogue')data={materials:[{sku:'ENV',title:'Small envelope',available:134}]};
     else if(op==='preview'){writes.push(b);data={orders:[{reference:'TEST'}],skipped:[],materials:[],stock:'adjust',packagingMinor:8,costState:'estimated'}}
   }
   return route.fulfill({headers,contentType:'application/json',body:JSON.stringify(data)});
  }
  if(url.hostname!=='fixture.test')return route.abort();let file='static'+p;if(p.endsWith('/'))file+='index.html';
  return fs.existsSync(file)&&fs.statSync(file).isFile()?route.fulfill({path:file,contentType:p.endsWith('.mjs')?'application/javascript':undefined}):route.abort();
 });


 await page.goto('https://fixture.test/admin/quartermaster/?order='+actor);
 await page.locator('body.admin-authorized').waitFor();
 const form=page.locator('.qm-history-form');
 await form.getByLabel('Packaging material').selectOption('ENV');
 assert.match(await form.innerText(),/134 available/);
 assert.equal(await form.locator('select').count(),2);
 await form.getByLabel('Stock treatment').selectOption('adjust');
 await form.locator('textarea').fill('Existing order evidence');
 await form.getByRole('button',{name:'Preview assignment'}).click();
 await page.getByText(/per order · £0.08/).waitFor();
 assert.deepEqual(writes[0].materials,[{sku:'ENV',quantity:1}]);
 assert.deepEqual(errors,[]);
 console.log('Historical pooled packing preview and quantity passed without receipt selection');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
