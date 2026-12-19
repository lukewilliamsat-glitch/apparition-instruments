const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--no-sandbox']});
 fs.mkdirSync('review',{recursive:true});
 try{
  for(const width of [1366,390,320]){
   const operations=['Order retrieval','Order import','Financial retrieval','Financial reconciliation','Listing stock','Dispatch'];
   const actor='00000000-0000-4000-8000-000000000990',calls=[],errors=[];
   let recovered=false,offline=false;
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
      const {action}=request.postDataJSON();calls.push(action);
      if(offline)return route.fulfill({status:503,headers,json:{error:'Unavailable'}});
      if(!['overview','settingsStatus'].includes(action))return route.abort();
      data={configured:true,connected:true,seller:'Workshop fixture',expiresAt:'2029-01-01',privacyTestVerified:true,privacyRuntimeConfigured:true,
       mappings:[],sync:{last_success:new Date().toISOString()},issues:[],issueCount:0,notifications:[],activity:[],automation:operations.map(operation=>{
        const stopped=!recovered&&['Order import','Financial reconciliation'].includes(operation);
        const waiting=!recovered&&['Listing stock','Dispatch'].includes(operation);
        return {operation,enabled:!stopped,canEnable:true,revision:1,minutes:5,failures:stopped?1:waiting?5:0,
         last_error:stopped?'Automation stopped for review - lease':waiting?'Provider or local prerequisite failed':null,
         last_success:new Date(Date.now()-((waiting||stopped)?7200000:120000)).toISOString(),
         next_due:stopped?null:new Date(Date.now()+120000).toISOString()};
       })};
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
   await p.getByText('2 of 6 current',{exact:false}).waitFor();await size();
   assert.equal(await p.locator('.sentinel-jobs .amber').count(),4);
   assert.match(await card('Listing stock').innerText(),/Waiting for import/);
   assert.match(await card('Dispatch').innerText(),/Consecutive failures · 5/);
   assert.match(await card('Financial reconciliation').innerText(),/Safety stop/);
   await p.locator('.sentinel-strip').evaluate(n=>n.scrollIntoView({block:'start'}));
   await p.screenshot({path:'review/sentinel-incident-'+width+'.jpg',quality:85});
   await tab('Settings');await p.locator('.market-automation [data-health=amber]').first().waitFor();
   assert.equal(await p.locator('.market-automation input:checked').count(),4);
   assert.equal(await p.locator('.market-automation [data-health=amber]').count(),4);
   await size();
   recovered=true;
   await p.getByRole('button',{name:'Refresh status'}).click();await p.getByText('6 of 6 current').waitFor();
   assert.equal(await p.locator('.market-automation input:checked').count(),6);
   await tab('Overview');await p.getByText('6 of 6 current').waitFor();
   assert.equal(await p.locator('.sentinel-jobs .green').count(),6);
   await p.locator('.sentinel-strip').evaluate(n=>n.scrollIntoView({block:'start'}));
   await p.screenshot({path:'review/sentinel-current-'+width+'.jpg',quality:85});
   offline=true;
   await p.getByRole('button',{name:'Refresh status'}).click();
   await p.getByText('0 of 6 current',{exact:false}).waitFor();
   assert.equal(await p.locator('.sentinel-jobs .green').count(),0);
   offline=false;
   await p.getByRole('button',{name:'Refresh status'}).click();await p.getByText('6 of 6 current').waitFor();
   assert.deepEqual(calls,['overview','settingsStatus','settingsStatus','overview','overview','overview']);assert.deepEqual(errors,[]);
   await size();await p.close();console.log('PASS read-only overview and settings from incident to current',width);
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
