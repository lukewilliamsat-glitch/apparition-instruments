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
   else if(p.endsWith('/rpc/nexus_bundle_components'))data=[{id:'pot',name:'Alpha',sku:'POT',available:19,price:200,unitMicro:1000000},{id:'cap',name:'CDE',sku:'CAP',available:51,price:100},{id:'tb',name:'Bleed',sku:'TB',available:1,price:300}];
   else if(p.endsWith('/rpc/coronation122b_save_rule')){
    assert.equal(req.headers().authorization,'Bearer fixture-token');
    const b=req.postDataJSON();writes.push(b);data={...b.p_rule,id:b.p_id||'00000000-0000-4000-8000-000000000002',revision:b.p_expected+1};
   }
   return route.fulfill({headers,contentType:'application/json',body:JSON.stringify(data)});
  }
  if(url.hostname!=='fixture.test')return route.abort();let file='static'+p;if(p.endsWith('/'))file+='index.html';
  return fs.existsSync(file)&&fs.statSync(file).isFile()?route.fulfill({path:file,contentType:p.endsWith('.mjs')?'application/javascript':undefined}):route.abort();
 });

 page.on('dialog',d=>d.accept());
 await page.goto('https://fixture.test/admin/bundles/');
 await page.locator('body.admin-authorized').waitFor();
 await page.fill('#editor #name','Rewire');await page.fill('#editor #sku','rewire');
 const add=async(name,n)=>{await page.fill('#search',name);await page.locator('#results button').first().click();await page.getByLabel('Units of '+name).fill(String(n))};
 await add('Alpha',4);await add('CDE',2);
 await page.selectOption('#mode','percent');await page.fill('#amount','10');
 assert.deepEqual(await page.locator('#metrics b').allTextContents(),['4','£9.00','Unknown','Unknown']);
 await page.click('#save');await page.locator('#activate').waitFor();
 assert.equal(writes[0].p_rule.data.sku,'REWIRE');assert.equal(writes[0].p_rule.state,'draft');
 await page.click('#activate');await page.locator('#activate',{hasText:'Disable'}).waitFor();
 assert.equal(writes[1].p_expected,1);assert.equal(writes[1].p_rule.state,'active');
 await page.click('#variant');await add('Bleed',1);
 assert.equal(await page.locator('#metrics b').first().textContent(),'1');
 await page.fill('#sku','REWIRE-TB');await page.click('#save');await page.locator('#activate').waitFor();
 assert.equal(writes[2].p_rule.data.upgradeOf,writes[1].p_id);assert.equal(writes[2].p_rule.data.parts.length,3);
 assert.equal(writes[1].p_rule.data.parts.length,2);assert.deepEqual(errors,[]);
 console.log('Bundles, stock, pricing, activation, separate upgrade and Admin authentication passed');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
