const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
try {
 const page=await browser.newPage({viewport:{width:1280,height:900}});page.setDefaultTimeout(10000);
 const actor='00000000-0000-4000-8000-000000000001';
 const fixtureRows=[{component_id:'cde-022',name:'CDE 225P',sku:'CAP',stock_unit:'unit',category:'capacitors',physical:101,available:101,known_units:94},{component_id:'bleed-premium',name:'Treble bleed',sku:'BLEED',stock_unit:'unit',category:'treble-bleeds',physical:2,available:2,known_units:2}];
 const reads=[],writes=[],errors=[];let deny=false;
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture-token',refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600})));
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname;
  if(url.hostname.endsWith('.supabase.co')){
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   let data=[];
   if(p==='/auth/v1/user')data={id:actor};
   else if(p.endsWith('/admin_members'))data=deny?[]:[{user_id:actor}];
   else if(p.endsWith('/rpc/ironclad69_read')){
    assert.equal(req.headers().authorization,'Bearer fixture-token');const b=req.postDataJSON();reads.push(b);
    if(b.p_view==='inventory')data=fixtureRows.filter(r=>!b.p_filter.category||r.category===b.p_filter.category);
   }else if(p.endsWith('/rpc/ironclad69_weighted'))data={};
   else if(p.endsWith('/rpc/ironclad69_write')){assert.equal(req.headers().authorization,'Bearer fixture-token');writes.push(req.postDataJSON());data={id:'fixture-stocktake'};}
   return route.fulfill({headers,contentType:'application/json',body:JSON.stringify(data)});
  }
  if(url.hostname!=='fixture.test')return route.abort();let file='static'+p;if(p.endsWith('/'))file+='index.html';
  return fs.existsSync(file)&&fs.statSync(file).isFile()?route.fulfill({path:file,contentType:p.endsWith('.mjs')?'application/javascript':undefined}):route.abort();
 });
 await page.goto('https://fixture.test/admin/ironclad/');
 await page.locator('body.admin-authorized').waitFor();
 const root=page.locator('#armoury');
 const cat=root.getByRole('combobox',{name:'Category',exact:true});
 await cat.waitFor();assert.equal(await cat.inputValue(),'');
 assert.deepEqual(await cat.locator('option').evaluateAll(xs=>xs.map(x=>x.value)),['','potentiometers','capacitors','resistors','treble-bleeds','switches','jacks','other']);
 await cat.selectOption('capacitors');await root.getByRole('button',{name:'Apply filters'}).click();
 await root.getByText('CDE 225P · CAP · unit').waitFor();await root.getByText('Treble bleed · BLEED · unit').waitFor({state:'detached'});
 assert.equal(await cat.inputValue(),'capacitors');assert.equal(reads.filter(r=>r.p_view==='inventory').at(-1).p_filter.category,'capacitors');
 await cat.selectOption('');await root.getByRole('button',{name:'Apply filters'}).click();await root.getByText('Treble bleed · BLEED · unit').waitFor();
 await root.getByRole('button',{name:'Stocktake',exact:true}).click();const scope=root.getByRole('combobox',{name:'Or category',exact:true});
 await scope.selectOption('treble-bleeds');await root.getByLabel('Stocktake reason').fill('Fixture category scope');await root.getByRole('button',{name:'Capture expected quantities'}).click();
 await page.waitForFunction(()=>document.querySelector('#armoury [role=status]').textContent.includes('Stocktake opened.'));
 assert.deepEqual(writes.map(w=>[w.p_action,w.p_body]),[['stocktakeOpen',{componentIds:['bleed-premium'],reason:'Fixture category scope'}]]);
 assert(reads.some(r=>r.p_view==='inventory'&&r.p_filter.category==='treble-bleeds'&&r.p_filter.limit===51));assert.deepEqual(errors,[]);
 deny=true;await page.reload();await page.getByText('This account is not authorised for Admin access.').waitFor();assert.equal(writes.length,1);
 console.log('Authenticated inventory category dropdown, filter reset, stocktake scope, and non-admin protection passed. Fixture only; no live stock writes.');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
