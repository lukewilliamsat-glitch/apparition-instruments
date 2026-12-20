const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
 fs.mkdirSync('review',{recursive:true});
 try{for(const width of [1366,390,320]){
  const page=await browser.newPage({viewport:{width,height:880},isMobile:width<700,hasTouch:width<700});
  page.setDefaultTimeout(7500);
  const errors=[],writes=[],views=[],actor='00000000-0000-4000-8000-000000000001';
  const stock=(id,name,n,k,incoming)=>({component_id:id,name,sku:'REF-'+id,physical:n,covered:n,revision:3,known_units:k,available:n,incoming,reconciliation:false,
   pool:{componentId:id,reservationIntegrity:'consistent',units:n,onHand:n,costedUnits:k,balanceDelta:0,available:n}});
  const rows=[...Array.from({length:50},(_,i)=>stock('full'+i,'Resistor',1,1,0)),
   stock('cap','Capacitor-only kit',30,4,10),stock('kit','Parallel kit',12,4,7),{component_id:'old',physical:4,revision:null,name:'Spare part',sku:'OLD',incoming:0}];
  const batch=(id,n,remaining)=>({component_id:id,id:'source-'+id,origin:'opening',quantity:n,remaining,cost_minor:null,measured:0,received_at:'2026-08-12'});
  const order={id:'order',supplier:'Local workshop',purchase_date:'2026-08-12',total_minor:250,charges:{freight:0},currency:'GBP',
    revision:4,ordered_qty:21,received_qty:4,reference:'PO-100',state:'partial'};
  const lines=rows.slice(50,52).map((r,i)=>({id:'line-'+i,name:r.name,component_id:r.component_id,quantity:i?9:12,received:2,merchandise_minor:119,allocation_minor:3}));
  let stale=false,held=true;
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture-token',refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600})));
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname;
   if(url.hostname.endsWith('.supabase.co')){
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    let data=[];
    if(p==='/auth/v1/user')data={id:actor};
    else if(p.endsWith('/admin_members'))data=[{user_id:actor}];
    else if(p.endsWith('/rpc/ironclad69_read')){
     const {p_view:v,p_filter:f}=req.postDataJSON();views.push(v);
     if(v==='inventory')data=f.componentId?rows.filter(r=>r.component_id===f.componentId):rows.slice(f.offset,f.offset+f.limit);
     else if(v==='batches'){
      const id=f.componentId;
      data=[id==='cap'?batch(id,26,26):batch(id,10,8),{...batch(id,4,4),cost_minor:51,id:'paid'}];
     }else if(v==='purchases')data=f.status==='partial'?[order]:[];
     else if(v==='purchaseLines')data=lines;
     else errors.push(v);
    }else if(p.endsWith('/rpc/ironclad116a_purchase_read'))data={header:{...order,revision:stale?5:4},lines,history:[]};
    else if(p.endsWith('/functions/v1/marketplace116')&&req.postDataJSON().action==='overview'){
     const at=new Date().toISOString();
     data={connected:true,automation:[{operation:'Dispatch',enabled:true,minutes:5,last_success:at,failures:0}],
      activity:[{at,action:'nexus-outbound',data:{operation:'Dispatch',examined:held?1:0,held:held?1:0,confirmed:0}}]};
    }else if(p.endsWith('/rpc/ironclad69_write')){writes.push(req.postDataJSON());data={};}
    else {errors.push(p);return route.abort();}
    return route.fulfill({headers,json:data});
   }
   if(url.hostname!=='fixture.test')return route.abort();
   const file='static'+p+(p.endsWith('/')?'index.html':'');
   return fs.existsSync(file)?route.fulfill({path:file,contentType:p.endsWith('.mjs')?'application/javascript':undefined}):route.abort();
  });
  const btn=name=>page.getByRole('button',{name,exact:true}),txt=t=>page.getByText(t,{exact:false}).first();
  const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Overflow at '+width);
  await page.goto('https://fixture.test/admin/ironclad/?view=review');
  await txt('53 inventory records checked').waitFor();await fit();
  assert.deepEqual(views,['inventory','inventory']);
  await page.getByLabel('Review category').selectOption('incoming');
  await txt('2 of 3 components').waitFor();
  const card=id=>page.locator('.ledger article').filter({hasText:id});
  await card('Parallel kit').getByText('Inspect evidence').click();await txt('Partly used').waitFor();
  assert.equal(await btn('Review counted stock').count(),0);
  await card('Capacitor-only kit').getByText('Inspect evidence').click();
  await txt('Up to 10 units').waitFor();await fit();
  await page.screenshot({path:'review/ledger-'+width+'.jpg',quality:83,fullPage:true});
  stale=true;await btn('Review counted stock').click();await txt('Purchase changed').waitFor();
  assert.equal(await page.locator('[data-purchase-detail]').count(),0);
  stale=false;await btn('Review counted stock').click();
  const source=page.getByLabel('Stock already counted',{exact:true});
  await source.selectOption('source-cap');
  assert.equal(await btn('Receive selected quantities').count(),0);
  assert.equal(await page.getByLabel('Outstanding component').inputValue(),'line-0');
  await page.getByLabel('Quantity already in stock').fill('10');
  await txt('Cost linked £1.02').waitFor();await fit();
  await page.getByLabel('Original receipt date').fill('2026-08-12');
  await page.getByLabel('Invoice or receipt evidence').fill('Verified invoice 100');
  page.once('dialog',d=>d.dismiss());await btn('Review and record cost evidence').click();
  assert.equal(writes.length,0);
  page.once('dialog',d=>d.accept());await btn('Review and record cost evidence').click();
  await page.waitForFunction(()=>!document.querySelector('[data-purchase-detail]'));
  assert.equal(writes.length,1);assert.equal(writes[0].p_action,'receiveCounted');
  assert.deepEqual(writes[0].p_body.lines,[{lineId:'line-0',batchId:'source-cap',physical:30,quantity:10,stockRevision:3,lot:''}]);
  await page.goto('https://fixture.test/admin/marketplace/#dispatch');
  await txt('Check before retrying').waitFor();await fit();
  held=false;await btn('Refresh receipts').click();await txt('No shipment examined').waitFor();
  await txt('Recent dispatch checks').click();await fit();
  assert.deepEqual(errors,[]);assert.equal(writes.length,1);await page.close();
  console.log('PASS two-page coverage, consumed stock, stale purchase, counted evidence and dispatch checks',width);
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
