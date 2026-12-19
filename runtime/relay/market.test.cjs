const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--no-sandbox']});
 fs.mkdirSync('review',{recursive:true});
 try{
  for(const width of [1366,390,320]){
   const operations=['Order retrieval','Order import','Financial retrieval','Financial reconciliation','Listing stock','Dispatch'];
   const actor='00000000-0000-4000-8000-000000000990',calls=[],errors=[];
   let mode='ok';
   const at=new Date().toISOString(),ref='00-00000-00001',other='00-00000-00002';
   const issue={kind:'fulfilment',issue_key:'fulfilment:'+ref,ref,detail:'Review the pending order before packing.'};
   const base={cost:499,postage:0,fulfilment:'FULFILLED',payment:'PAID',cancellation:'NONE_REQUESTED',date:at,
    commercial:{issues:[],mode:'historical',fingerprint:'fixture'},lines:[{qty:2,title:'Matched pair',sku:'PAIR',mapping:{sku:'CAP',units:2}}]};
   const shipped={...base,ref,local:{id:actor,external_reference:ref,status:'pending',payment_status:'paid',refunded_pence:0,total_pence:499,delivery_pence:0}};
   const missing={...base,ref:other};
   const activity=[
    {at,action:'fulfilment-check',data:{checked:2,updated:1,held:1}},
    {at,action:'nexus-outbound',data:{operation:'Listing stock',aligned:1,confirmed:0,examined:2,held:1,reasons:{unimported:1},readings:[
     {key:'100000000001:CAP-S01',expected:25,available:25},{key:'100000000001:CAP-M02',expected:12,available:11}]}},
    {at,action:'autonomy-finance-reconciliation',data:{examined:2,applied:2,deferred:0,review:0,stopped:false}}];
   const p=await b.newPage({viewport:{width,height:880},isMobile:width<700,hasTouch:width<700});p.setDefaultTimeout(7500);
   p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture-token',refresh_token:'fixture-refresh',expires_at:Date.now()/1000+3600,token_type:'bearer'})));
   await p.route('**/*',route=>{
    const request=route.request(),url=new URL(request.url()),path=url.pathname;
    if(url.hostname.endsWith('.supabase.co')){
     const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
     if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
     let data=[];
     if(path==='/auth/v1/user')data={id:actor};
     else if(path.endsWith('/admin_members'))data=[{user_id:actor}];
     else if(path.endsWith('/functions/v1/marketplace116')){
      const body=request.postDataJSON(),{action}=body;calls.push(action);
      if(action==='overview')data={connected:true,manualImportReady:true,issueCount:2,issues:[issue,{kind:'provider',detail:'Other issue'}],activity,
        notifications:[],automation:operations.map(operation=>({operation,enabled:true,minutes:5,failures:0,last_success:at,next_due:at})),sync:{last_success:at}};
      else if(action==='orders')data={rows:mode==='ok'?[shipped,missing]:[missing,missing]};
      else if(action==='importReceipts')data={results:[]};
      else if(action==='syncList'){assert.equal(body.q,ref);data={rows:[],total:0,next:null};}
      else if(action==='syncActive')data={active:null};
      else {errors.push('Unexpected write or action '+action);return route.abort();}
     }
     return route.fulfill({headers,json:data});
    }
    if(url.hostname!=='fixture.test')return route.abort();
    const file='static'+path+(path.endsWith('/')?'index.html':'');
    return fs.existsSync(file)?route.fulfill({path:file,contentType:path.endsWith('.mjs')?'application/javascript':undefined}):route.abort();
   });
   const size=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'page overflow '+width);
   const card=operation=>p.locator('.sentinel-jobs [data-operation="'+operation+'"]');
   const tab=name=>p.locator('.market-tabs').getByRole('button',{name,exact:true}).click();
   await p.goto('https://fixture.test/admin/marketplace/');
   const btn=name=>p.getByRole('button',{name,exact:true});
   const txt=text=>p.getByText(text,{exact:true}).first();
   await txt('1 of 2 offers match').waitFor();await size();
   assert.deepEqual(calls,['overview']);
   await txt('Compare listing quantities').click();await txt('Difference').waitFor();await size();
   await p.locator('.relay-panel').screenshot({path:'review/relay-'+width+'.jpg',quality:85});
   await btn('Review fulfilment (1)').click();
   await txt('1 shown · 2 loaded · 2 open').waitFor();
   assert.equal(await btn('Dismiss with reason').count(),0);await size();
   await btn('Compare eBay order').click();await txt('Fulfilled on eBay · do not dispatch again').waitFor();
   const select=id=>p.getByRole('checkbox',{name:'Select '+id,exact:true});
   assert(await select(ref).isDisabled());assert.equal(await select(other).count(),0);
   await btn('Review local record').click();await txt('No existing eBay orders match these filters.').waitFor();
   await btn('Synchronise selected orders').waitFor();assert(await btn('Synchronise selected orders').isDisabled());
   await tab('Overview');await btn('Compare eBay order').click();
   await txt('Fulfilled on eBay · do not dispatch again').waitFor();await p.waitForFunction(()=>!document.querySelector('.market-tabs button').disabled);
   await p.getByLabel('Search orders').fill('');await select(other).check();
   await btn('Import selected orders').click();await txt('4 × CAP (2 × 2)').waitFor();
   await btn('Confirm import').click();
   await txt('Choose a stock treatment for every historical sale before importing.').waitFor();
   await btn('Cancel').click();await size();
   mode='duplicate';await btn('Retrieve orders').click();
   await txt('Incomplete or duplicate order results. Retrieve the orders again.').waitFor();
   assert.equal(await select(other).count(),0);assert(await btn('Import selected orders').isDisabled());
   assert(!calls.includes('syncStart')&&!calls.includes('importCommercial'));assert.deepEqual(errors,[]);
   await p.close();console.log('PASS stock evidence, fulfilment triage, exact review, blocked historical import, duplicate response',width);
  }
 }finally{await b.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
