const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
 try {
  const id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0'), actor=id(999);
  const automation=['Order retrieval','Order import','Financial retrieval','Financial reconciliation','Listing stock','Dispatch'].map(operation=>({operation,enabled:true,minutes:5,revision:1,canEnable:true,last_success:new Date().toISOString(),next_due:new Date(Date.now()+300000).toISOString()}));
  const all=Array.from({length:61},(_,i)=>({id:id(i+1),reference:'AI-FIX-'+String(i+1).padStart(3,'0'),external_reference:'EBAY-FIX-'+(i+1),order_date:i===0?'2026-12-01':'2026-12-02',sync_state:i===0?'attention':'current',synchronised_at:'2026-12-03T12:00:00Z'}));
  const overview={connected:true,signing:true,manualImportReady:true,seller:'Fixture UK Seller',automation,notifications:[],sync:{last_success:new Date().toISOString()},issueCount:1,issues:[{ref:'EBAY-FIX-1',kind:'local-order',issue_key:'local-order:'+all[0].id,detail:'Review historical order'}],catalogue:[{listing:'123456789',sku:'CAP',target:'cap',units:1}],mappings:[],mappingNames:{cap:{name:'Fixture Capacitor',sku:'CAP'}},activity:[{at:new Date().toISOString(),action:'fixture-retrieval',data:{count:1}}]};
  const settings={configured:true,connected:true,expiresAt:'2028-01-01',automation,privacyTestVerified:true,privacyRuntimeConfigured:true};
  const order={ref:'FRESH-FIXTURE',date:new Date().toISOString(),cost:499,fulfilment:'NOT_STARTED',lines:[{title:'Fixture Capacitor',qty:1,sku:'CAP',mapping:{sku:'CAP'}}],commercial:{mode:'new',issues:[],fingerprint:'a'.repeat(64)}};
  let active=null,serial=0,deny=false,financeDenied=false;const calls=[],errors=[],financeReads=[];
  const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(12000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture-token',refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600})));
  const filterRows=b=>all.filter(r=>(!b.q||[r.reference,r.external_reference].some(s=>s.toLowerCase().includes(b.q.toLowerCase())))&&(!b.from||r.order_date>=b.from)&&(!b.through||r.order_date<=b.through)&&(!b.status||b.status==='all'||r.sync_state===b.status));
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname;
   if(url.hostname.endsWith('.supabase.co')){
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    let data=[],status=200;
    if(p==='/auth/v1/user')data={id:actor};
    else if(p.endsWith('/admin_members'))data=deny?[]:[{user_id:actor}];
    else if(p.endsWith('/rpc/command63_financial_nexus')){
     assert.equal(req.headers().authorization,'Bearer fixture-token');const ids=req.postDataJSON().p_order_ids;financeReads.push(ids);
     if(financeDenied){status=403;data={message:'Fixture denial'};}
     else data={version:1,scopeRevision:'b'.repeat(64),records:ids.map(i=>({orderId:i,channel:'EBAY',reference:all.find(r=>r.id===i).reference,kind:'complete',policyVersion:'nexus-b1.1',evidenceVersion:'c'.repeat(64),orderBasisHash:'d'.repeat(64),calculation:{cogsMinor:123,contributionMinor:251,marginBps:5000,fulfilmentCosts:{packaging:20,shipping:100},partialMinor:null,provisional:[],unknown:[]}}))};
    }else if(p.endsWith('/functions/v1/marketplace116')){
     assert.equal(req.headers().authorization,'Bearer fixture-token');
     const b=req.postDataJSON();assert.equal(b.env,'production');calls.push(b);
     switch(b.action){
      case 'overview':data=overview;break;
      case 'settingsStatus':data=settings;break;
      case 'orders':data={rows:[order],dispatched:0};break;
      case 'importReceipts':data={results:[]};break;
      case 'syncList':{const r=filterRows(b);data={rows:r.slice(b.offset,b.offset+60),total:r.length,next:r.length>b.offset+60?b.offset+60:null};break;}
      case 'syncActive':data={active};break;
      case 'syncStart':{
       const picked=b.ids?all.filter(r=>b.ids.includes(r.id)):filterRows(b);assert(picked.length>0);
       active={run:id(700+ ++serial),orders:picked.length,checked:0,done:false};data={run:active.run};break;}
      case 'syncBackground':assert.equal(b.run,active.run);data={background:true,done:false};break;
      case 'syncProgress':assert.equal(b.run,active.run);data={...active,done:true,checked:active.orders,matched:active.orders,updated:0,unchanged:active.orders};active=null;break;
      case 'syncHistory':data={rows:[{finished_at:'2026-12-03T12:30:00Z',outcome:{state:'current',changes:[],fieldStatus:{payment:'Up to date'},issues:[]},provider:{ref:'EBAY-FIX-1',payment:'PAID',fulfilment:'FULFILLED',tracking:[]}}]};break;
      case 'products':data={rows:[{id:'cap',name:'Fixture Capacitor',sku:'CAP'}]};break;
      case 'finances':data={transactions:[{id:'FIX-TRANSACTION',ref:'EBAY-FIX-1',type:'SALE',amount:499,direction:'CREDIT'}],payouts:[{id:'FIX-PAYOUT',at:'2026-12-03',amount:499,status:'SUCCEEDED'}]};break;
      case 'privacyCases':data={rows:[],triage:null};break;
      default:throw Error('Unexpected fixture operation '+b.action);
     }
    }
    return route.fulfill({headers,status,contentType:'application/json',body:JSON.stringify(data)});
   }
   if(url.hostname!=='fixture.test')return route.abort();
   let file='static'+p;if(p.endsWith('/'))file+='index.html';
   return fs.existsSync(file)&&fs.statSync(file).isFile()?route.fulfill({path:file,contentType:p.endsWith('.mjs')?'application/javascript':undefined}):route.abort();
  });
  const root=page.locator('[data-marketplace]'),tabs=root.locator('.market-tabs'),status=root.locator('.market-status'),body=root.locator('.market-layout > section');
  const btn=(name)=>body.getByRole('button',{name,exact:true});
  const ready=()=>page.waitForFunction(()=>{const s=document.querySelector('[data-marketplace] .market-status');return !!s&&s.textContent!=='Working…'&&!!document.querySelector('body.admin-authorized')});
  const go=async name=>{await tabs.getByRole('button',{name,exact:true}).click();await ready();assert.equal(await body.locator('h2').first().textContent(),name);assert(!/not defined|could not be completed/i.test(await status.textContent()));};
  await page.goto('https://fixture.test/admin/marketplace/#sync-existing-orders');
  await page.locator('body.admin-authorized').waitFor();await ready();
  await body.getByRole('link',{name:all[0].reference,exact:true}).waitFor();
  assert.equal(await body.getByText('£2.51 contribution',{exact:false}).count(),60);
  assert.equal(financeReads.at(-1).length,60);
  await btn('Next page').click();await ready();assert.equal(await body.getByRole('link',{name:all[60].reference,exact:true}).count(),1);assert.deepEqual(financeReads.at(-1),[all[60].id]);
  await btn('Previous page').click();await ready();
  await body.getByRole('searchbox',{name:'Search orders'}).fill('AI-FIX-001');
  await body.getByLabel('From',{exact:true}).fill('2026-12-01');
  await body.getByLabel('Through',{exact:true}).fill('2026-12-01');
  await body.getByRole('combobox',{name:'Synchronisation status'}).selectOption('attention');
  await btn('Apply filters').click();await ready();
  assert.equal(await body.getByRole('link',{name:all[0].reference,exact:true}).count(),1);assert.deepEqual(financeReads.at(-1),[all[0].id]);
  assert.equal(calls.filter(x=>x.action==='syncList').at(-1).q,'AI-FIX-001');
  const audit=body.locator('details').first();await audit.locator('summary').first().click();await audit.getByText('Payment · Up to date').waitFor({state:'attached'});
  await body.getByRole('checkbox',{name:'Select '+all[0].reference}).check();
  await btn('Synchronise selected orders').click();await ready();assert.equal(await status.textContent(),'Synchronisation finished.');
  assert.deepEqual(calls.filter(x=>x.action==='syncStart').at(-1).ids,[all[0].id]);
  await btn('Synchronise all orders').click();await ready();assert.equal(await status.textContent(),'Synchronisation finished.');
  const bulk=calls.filter(x=>x.action==='syncStart').at(-1);assert.equal(bulk.q,'AI-FIX-001');assert.equal(bulk.from,'2026-12-01');assert.equal(bulk.through,'2026-12-01');assert.equal(bulk.status,'attention');assert(!Object.hasOwn(bulk,'ids'));
  active={run:id(800),orders:1,checked:0,done:false};
  await page.reload();await ready();await btn('Resume synchronisation').waitFor();const starts=calls.filter(x=>x.action==='syncStart').length;
  await btn('Resume synchronisation').click();await ready();assert.equal(calls.filter(x=>x.action==='syncStart').length,starts);
  assert.equal(calls.filter(x=>x.action==='syncProgress').at(-1).run,id(800));
  financeDenied=true;await btn('Apply filters').click();await ready();assert.equal(await body.getByText('Unavailable · reload').count(),60);financeDenied=false;
  console.log('Direct authenticated sync route, 60-row finance scope, pagination, search/date/status filters, audit, selected/bulk/resume and denied finance read passed.');
  await go('Overview');await body.getByText('Fixture UK Seller').waitFor();
  await go('Add new orders');await body.getByText('FRESH-FIXTURE',{exact:true}).waitFor();
  await go('Sync existing orders');await body.getByRole('link',{name:all[0].reference,exact:true}).waitFor();
  await go('Product mappings');await body.getByText('Fixture Capacitor',{exact:true}).waitFor();await body.getByText('Create mapping',{exact:true}).click();await body.getByRole('button',{name:'Search catalogue'}).click();await body.getByRole('combobox',{name:'Apparition catalogue product'}).locator('option[value="cap"]').waitFor({state:'attached'});
  await go('Requires attention');await body.getByText('Review historical order',{exact:true}).waitFor();
  await go('Dispatch');await btn('Dispatch notifications').click();await root.getByRole('dialog').waitFor();await root.getByRole('button',{name:'Close',exact:true}).click();
  await go('Finances');await btn('Read signed transactions and payouts').click();await ready();await body.getByText('FIX-TRANSACTION',{exact:true}).waitFor();
  await go('Activity');await body.getByText('fixture-retrieval',{exact:true}).waitFor();
  await go('Privacy');await btn('Refresh privacy cases').click();await ready();await body.getByText('No signed cases received.').waitFor();
  await go('Settings');assert.equal(await body.locator('.market-automation input[type=checkbox]:checked').count(),6);
  assert.equal(await body.locator('.market-automation select').evaluateAll(s=>s.every(x=>x.value==='5')),true);
  assert.deepEqual(errors,[]);
  console.log('All ten Marketplace tabs exercised through actual Admin gate and repository transport; no uncaught runtime errors.');
  deny=true;const total=calls.length;await page.reload();await page.getByText('This account is not authorised for Admin access.').waitFor();assert.equal(calls.length,total);assert(!await root.isVisible());
  console.log('Non-admin membership refused; no Marketplace operations invoked. No actual provider or commercial mutations.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
