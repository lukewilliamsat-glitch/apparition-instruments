const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
 fs.mkdirSync('review',{recursive:true});
 try{for(const width of [1366,390,320]){
  const page=await browser.newPage({viewport:{width,height:950},isMobile:width<700,hasTouch:width<700,acceptDownloads:true});
  page.setDefaultTimeout(8500);
  const errors=[],writes=[],actor='00000000-0000-4000-8000-000000000001';
  const day=(n)=>new Date(Date.now()-n*86400000).toISOString().slice(0,10);
  const states={traffic:{revision:1,body:{kind:'traffic',range:{from:day(90),to:day(1)},provider:'Fixture traffic',rows:[{date:day(2),source:'Search',path:'/components/',visits:78,views:110}]}}};
  let stale=false,unavailable=false,authorized=false;
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',dialog=>dialog.accept());
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname;
   if(url.hostname.endsWith('.supabase.co')){
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    assert(authorized);let data=[];
    if(p==='/auth/v1/user')data={id:actor};
    else if(p.endsWith('/admin_members'))data=[{user_id:actor}];
    else if(p.endsWith('/rpc/masterwork_promotions'))data=[{day:day(2),impressions:90123,clicks:61,fees_minor:102,attributed_minor:1010,sales:2}];
    else if(p.endsWith('/rpc/herald_workspace')){
     const {p_key:k,p_revision:rev,p_document:body}=req.postDataJSON();
     if(body){
      writes.push(k);if(stale||rev!==(states[k]?.revision??0))return route.fulfill({status:409,json:{},headers});
      states[k]={body,revision:rev+1};
     }
     data=states[k]||{body:null,revision:0};
    }else if(p.endsWith('/rpc/command63_financial_nexus')){
     if(unavailable)return route.fulfill({status:503,json:{},headers});
     const {p_to:end}=req.postDataJSON();
     data={version:1,scopeRevision:'1'.repeat(64),records:Array.from({length:14},(_,i)=>({orderId:'PRIVATE-ID-'+i,day:new Date(Date.parse(end)-(i%7)*86400000).toISOString().slice(0,10),reference:'HIDDEN-REF',
      classifiedTest:false,archived:false,currency:'GBP',channel:i%4?'EBAY':'WEBSITE',total:499+(i%4)*120,refund:0,kind:i%4?'complete':'review',adMinor:35,linkedAdMinor:35,contribution:280,
      advertisingEvidence:{observedPair:true,status:'linked-amount'},items:[{sku:'UNIT',quantity:1,lineTotal:499}]}))};
    }else if(p.endsWith('/catalogue_delivery_v2'))data=[{id:'bleed-duncan',sku:'UNIT',name:'Duncan circuit',sale_price:499,stock:17,individually:true},{id:'cde-022',sku:'CAP',name:'Orange Drop',sale_price:399,stock:22,individually:true}];
    else errors.push(p);
    return route.fulfill({json:data,headers});
   }
   if(url.hostname!=='fixture.test'){errors.push(url.hostname);return route.abort()}
   const file='static'+p+(p.endsWith('/')?'index.html':'');
   return fs.existsSync(file)?route.fulfill({path:file,contentType:p.endsWith('.mjs')?'application/javascript':undefined}):route.abort();
  });
  const btn=name=>page.getByRole('button',{name,exact:true}),txt=t=>page.getByText(t,{exact:false}).first();
  const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Overflow '+width+' '+page.url());
  await page.goto('https://fixture.test/admin/herald/');await page.locator('.admin-access-gate').waitFor();assert(!await page.locator('#herald h1').count());
  authorized=true;
  await page.evaluate(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture-token',refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600})));
  await page.reload();await txt('eBay advertising').waitFor();await txt('90,123').waitFor();await fit();assert.equal(await page.locator('a[data-workspace="herald"][aria-current="page"]').count(),1);
  await page.screenshot({path:'review/herald-'+width+'.jpg',quality:88});
  const file=page.waitForEvent('download');await btn('Export report').click();const report=fs.readFileSync(await (await file).path(),'utf8');assert(!/PRIVATE-ID|HIDDEN-REF/.test(report));assert.equal(JSON.parse(report).current.n,14);
  await btn('Traffic & search').click();await txt('Fixture traffic').waitFor();await fit();
  await txt('Import search CSV').click();await page.locator('input[type=file]').last().setInputFiles({name:'report.csv',mimeType:'text/csv',buffer:Buffer.from('date,query,clicks,impressions\n'+day(2)+',guitar tone,0,80')});
  await btn('Check file').click();await txt('guitar tone').waitFor();
  await btn('Research').click();await txt('Glued to Music').waitFor();await fit();
  await btn('Record a price').click();await page.getByLabel('Retailer').fill('Workshop');await page.getByLabel('Public HTTPS link').fill('https://example.org/part');await page.getByLabel('Price per pack £').fill('4.65');await page.getByLabel('Specification and differences').fill('One circuit');await btn('Save').click();await txt('One circuit').waitFor();
  await btn('Draft').first().click();await page.getByLabel('Campaign title').fill('Tone guide');await btn('Save').click();await txt('utm_campaign=tone-guide').waitFor();await fit();await page.reload();await txt('Tone guide').waitFor();
  stale=true;await btn('Edit campaign').click();await btn('Save').click();await txt('Another session saved first').waitFor();await btn('Cancel').click();
  assert.deepEqual(writes,['search','planner','planner','planner']);assert.equal(states.planner.revision,2);
  unavailable=true;await btn('Overview').click();await page.getByLabel('Complete days').selectOption('7');await txt('Sales unavailable').waitFor();
  assert(await btn('Export report').isDisabled());assert.deepEqual(errors,[]);await page.close();
  console.log('PASS sign-in boundary, overview, export, traffic, CSV, comparison, campaign persistence, conflict and outage',width);
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
