const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[],seen=[];
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>errors.push(e.message));
  const actor='00000000-0000-4000-8000-000000000001';
  let missing=false,deny=false;
  await page.addInitScript(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture.eyJpc3MiOiJodHRwczovL2FjZHhweHZrc3Zkd2Zham50emZ4LnN1cGFiYXNlLmNvL2F1dGgvdjEifQ==.fixture',refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600})));
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname;
   if(url.hostname.endsWith('.supabase.co')){
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    let data=[];
    if(p==='/auth/v1/user')data={id:actor};
    else if(p.endsWith('/admin_members'))data=deny?[]:[{user_id:actor}];
    else if(p.endsWith('/rpc/nexus_exceptions')){
     seen.push('checks');
     data=missing?{}:{jobs:['Listing stock','Dispatch','Order import','Financial reconciliation','Order retrieval','Financial retrieval'].map((operation,i)=>({operation,state:i?'current':'retry',pending:i?0:1})),pools:{balance:3,cost:4}};
    }else if(p.endsWith('/rpc/command63_financial_nexus')){
     seen.push('sales');
     const q=req.postDataJSON();
     const rows=['one','two','archived','test','three'].map((id,i)=>({id,day:q.p_from,channel:'EBAY',currency:'GBP',items:[],reference:'AI-'+id,total:500,refund:0}));
     data={version:1,groups:[],scopeRevision:'a'.repeat(64),page:{rows,next:null},records:rows.map((r,i)=>({orderId:r.id,day:r.day,channel:r.channel,refund:0,reference:r.reference,total:500,currency:'GBP',classifiedTest:i===3,archived:i===2,kind:i===0?'estimated':i===1?'partial':'complete'}))};
    }
    return route.fulfill({headers,contentType:'application/json',body:JSON.stringify(data)});
   }
   if(url.hostname!=='fixture.test')return route.abort();
   let file='static'+p;if(p.endsWith('/'))file+='index.html';
   return fs.existsSync(file)&&fs.statSync(file).isFile()?route.fulfill({path:file,contentType:p.endsWith('.mjs')?'application/javascript':undefined}):route.abort();
  });
  await page.goto('https://fixture.test/admin/overview/');
  const root=page.locator('#overview-content');
  try{
   await root.getByText('Review orders').waitFor();
   await root.getByText('Marketplace jobs · 5 of 6 current').waitFor();
   assert.match(await root.innerText(),/Listing stock · retry · 1 awaiting confirmation/);
   assert.match(await root.innerText(),/Incomplete acquisition costs · 4/);
   assert.match(await root.innerText(),/1 estimated separately/);
   assert.equal(await root.locator('section').filter({has:page.getByText('Paid orders',{exact:true})}).locator('strong').innerText(),'3');
   await root.getByText('Review orders').click();
   assert.equal(await root.locator('details a').count(),1);
   assert.equal(await root.locator('details a').getAttribute('href'),'/admin/orders/?id=two');
   await page.getByLabel('Reporting period').selectOption('7');
   await root.getByText('Review orders').waitFor();
   await page.waitForFunction(()=>document.querySelector('#overview-content').innerText.includes('GBP'));
   missing=true;
   await page.reload();await root.getByText('Operational checks unavailable').waitFor();
   deny=true;seen.length=0;
   await page.reload();await page.waitForTimeout(400);
   assert.deepEqual(seen,[]);assert.equal(await root.locator('details').count(),0);
   assert.deepEqual(errors,[]);
   console.log('COMMAND Admin checks, active real sales, provisional separation, review links, degraded evidence and non-admin denial passed.');
  }catch(err){console.log(errors,seen,(await page.locator('body').innerText()).slice(-1200));throw err;}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
