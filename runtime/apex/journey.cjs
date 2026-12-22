const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
 try{for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:950},isMobile:width<700,hasTouch:width<700});page.setDefaultTimeout(9000);
  const actor='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000004',webId='00000000-0000-4000-8000-000000000005',at='2026-11-30T12:00:00Z';
  const raw={id,reference:'AI-010100',customer:{name:'Example customer',email:''},delivery:{line1:'Fixture address',city:'Fixture town',country:'GB',postcode:'AA1 1AA'},items:[{productId:'fixture-cap',sku:'CAP',name:'Fixture capacitor',type:'component',quantity:2,unitPrice:359,lineTotal:718,snapshot:{manufacturer:'Fixture'}}],status:'ready_to_dispatch',payment_status:'paid',sales_channel:'EBAY',external_reference:'Fixture only',created_at:at,updated_at:at,paid_at:at,order_date:'2026-11-30',fulfillment_applied_at:at,subtotal_pence:718,delivery_pence:0,total_pence:718,refunded_pence:0,status_history:[],dispatch_details:{}};
  const orders=[raw,{...raw,id:webId,reference:'AI-010101',sales_channel:'WEBSITE',external_reference:null,customer:{name:'Invoice fixture',email:''},stripe_checkout_session_id:'cs_fixture'}];
  let calls=[],errors=[],fail=false,unlocked=false;
  const diagnostics=[];page.on('pageerror',e=>{errors.push(e.message);diagnostics.push(e.stack)});page.on('console',m=>{if(m.type()==='error')diagnostics.push(m.text());});
  await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;
   if(u.hostname.endsWith('.supabase.co')){
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const name=p.split('/').at(-1),b=req.postDataJSON()||{};
    calls.push({name,query:u.search,body:b});
    if(!unlocked){errors.push('API accessed before authentication');return route.abort();}
    let json=[];
    if(p==='/auth/v1/user')json={id:actor};
    else if(name==='admin_members')json=[{user_id:actor}];
    else if(name==='orders'){
     assert.equal(req.method(),'GET');
     if(fail){fail=false;return route.fulfill({status:503,headers,json:{message:'Fixture connection interrupted'}});}
     const filter=u.searchParams.get('id');json=filter?.startsWith('eq.')?orders.filter(r=>r.id===filter.slice(3)):orders;
     const select=u.searchParams.get('select');
     if(select!=='*')json=json.map(row=>Object.fromEntries(select.split(',').map(k=>[k,row[k]??null])));
    }else if(name==='marketplace116c_order_retention'||name==='watchtower_b_test_orders'){assert.equal(b.p_action,'list');}
    else if(name==='command63_financial_read')json={version:1,orderId:b.p_order_id,revision:0,orderBasisHash:'a'.repeat(64),document:null};
    else if(name==='command63_financial_nexus')return route.fulfill({status:503,headers,json:{message:'Fixture financial evidence unavailable'}});
    else if(name==='command63_financial_batch')json={version:1,records:[],requested:b.p_order_ids.length,returned:0,complete:true,truncated:false};
    else if(name==='get_customer_aftercare'||name==='order_email_deliveries'||name==='partial_refund_reviews'||['components','inventory','assemblies','assembly_bom'].includes(name)){}
    else if(req.method()!=='GET'&&!/^(get_|read_|public_|overseer_.*_read$|command63_financial_library_read$)/.test(name)){errors.push('Unexpected non-read API '+name);return route.abort();}
    return route.fulfill({headers,json});
   }
   if(u.hostname!=='fixture.test')return route.abort();
   const file=path.resolve('static'+p+(p.endsWith('/')?'index.html':''));
   if(!file.startsWith(path.resolve('static')+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
   return route.fulfill({path:file,contentType:p.endsWith('.mjs')?'application/javascript':undefined});
  });
  const go=async suffix=>{calls=[];if(page.url()==='https://fixture.test/admin/orders/'+suffix)await page.reload();else await page.goto('https://fixture.test/admin/orders/'+suffix);try{await page.locator('body.admin-authorized').waitFor();}catch(e){
    console.error('Gate diagnostic',suffix,JSON.stringify(calls.map(c=>c.name)),JSON.stringify(diagnostics),await page.locator('.admin-access-gate').textContent(),await page.evaluate(async()=>{try{await import(document.querySelector('script[data-admin-entry]').dataset.adminEntry);return 'Module imported';}catch(e){return e.stack;}}));throw e;
   }};
  const reads=name=>calls.filter(c=>c.name===name);
  const wait=ms=>page.waitForTimeout(ms);
  const focus=()=>page.evaluate(()=>{document.dispatchEvent(new Event('visibilitychange'));document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));});
  const status=page.locator('#order-load-status'),refresh=page.getByRole('button',{name:'Refresh order',exact:true});
  await page.goto('https://fixture.test/admin/orders/?id='+id);await page.locator('.admin-access-gate').waitFor();assert.equal(reads('orders').length,0);
  unlocked=true;
  await page.evaluate(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture.'+btoa(JSON.stringify({iss:'https://acdxpxvksvdwfajntzfx.supabase.co/auth/v1'}))+'.fixture',refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600})));
  await go('?id='+id);
  await page.getByRole('tab',{name:'Overview',exact:true}).waitFor();assert.equal(await page.locator('#detail-title').textContent(),raw.reference);
  assert.equal(reads('orders').length,1);assert.equal(new URLSearchParams(reads('orders')[0].query).get('id'),'eq.'+id);assert.equal(reads('components').length,0);assert.equal(reads('kit_definitions').length,0);
  assert.equal(new URLSearchParams(reads('order_email_deliveries')[0].query).get('order_id'),'eq.'+id);
  await page.getByRole('tab',{name:'Fulfilment',exact:true}).click();const carrier=page.locator('.dispatch-details input[name=carrier]');await carrier.fill('Unsaved fixture carrier');
  await wait(1350);await focus();await wait(300);assert.equal(reads('orders').length,1);assert.equal(await carrier.inputValue(),'Unsaved fixture carrier');
  await refresh.click();assert.match(await status.textContent(),/Finish the current edit/);assert.equal(await carrier.inputValue(),'Unsaved fixture carrier');
  await carrier.fill('');await refresh.click();await status.waitFor({state:'hidden'});assert.equal(reads('orders').length,2);
  assert.equal(await page.getByRole('tab',{name:'Fulfilment',exact:true}).getAttribute('aria-selected'),'true');
  await wait(1350);await focus();await page.waitForFunction(()=>document.querySelector('#order-load-status').hidden);await wait(250);assert.equal(reads('orders').length,3);
  fail=true;await refresh.click();await page.waitForFunction(()=>document.querySelector('#order-load-status').textContent.includes('may be out of date'));assert.equal(await page.locator('#detail-title').textContent(),raw.reference);
  await refresh.click();await status.waitFor({state:'hidden'});assert.equal(reads('orders').length,5);
  await go('?view=aftercare');await page.locator('#aftercare-queue').waitFor({state:'visible'});await status.waitFor({state:'hidden'});assert.equal(reads('get_customer_aftercare').length,1);assert.equal(reads('orders').length,0);assert.equal(reads('marketplace116c_order_retention').length,0);
  await go('?new=external');await page.locator('#order-editor').waitFor({state:'visible'});await page.waitForFunction(()=>document.querySelector('#create-order-error').textContent.includes('No eligible'));assert.equal(reads('orders').length,0);assert.equal(reads('get_customer_aftercare').length,0);assert.equal(reads('components').length,1);
  await go('');await page.getByRole('link',{name:raw.reference,exact:true}).waitFor();assert.equal(reads('orders').length,1);assert.notEqual(new URLSearchParams(reads('orders')[0].query).get('select'),'*');assert.equal(reads('get_customer_aftercare').length,0);assert.equal(new URLSearchParams(reads('order_email_deliveries')[0].query).get('state'),'in.(pending,claimed)');
  const report=page.locator('[data-finance-report]');await report.locator('summary').first().click();await report.locator('[data-finance-report-load]').click();await page.waitForFunction(()=>document.querySelector('[data-finance-report] .finance-notice').textContent.includes('of 1 matching orders'));assert.deepEqual(reads('command63_financial_batch').at(-1).body.p_order_ids,[id]);
  await go('invoice/?id='+webId);await page.locator('#invoice #reference').waitFor({state:'visible'});assert.equal(await page.locator('#invoice #reference').textContent(),'AI-010101');assert.equal(reads('orders').length,1);assert.equal(new URLSearchParams(reads('orders')[0].query).get('id'),'eq.'+webId);assert.equal(reads('get_customer_aftercare').length,0);
  assert.deepEqual(errors,[]);await page.close();console.log('APEX browser: authorised scoped reads, retained dispatch draft, coalesced focus, failure recovery, isolated routes, historical finance and invoice at '+width+'px');
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
