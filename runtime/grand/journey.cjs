// Offline browser exercise using the real admin gate, transports and navigation.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
 try{for(const width of [1366,390,320]){
  const page=await browser.newPage({viewport:{width,height:950},isMobile:width<700,hasTouch:width<700});
  page.setDefaultTimeout(9000);
  const errors=[],actor='00000000-0000-4000-8000-000000000001';
  const seen=[],ops=['Order retrieval','Financial retrieval','Order import','Financial reconciliation','Listing stock','Dispatch'];
  let unlocked=false,down=false,stale=false,hold=false,detail=0;
  const line=(component_id,category,n,k)=>({component_id,sku:component_id,name:'Sample '+component_id,category,physical:n,revision:2,
   available:n,known_units:k,covered:n,reconciliation:false,pool:{units:n,costedUnits:k,onHand:n,available:n,balanceDelta:0,reservationIntegrity:'consistent'}});
  const rows=[...Array.from({length:49},(_,i)=>line('cap'+i,'capacitors',11,11)),line('input','resistors',6,6),line('output','treble-bleeds',3,0),line('other','treble-bleeds',5,5),
   {component_id:'old',physical:30,revision:null},{component_id:'new',physical:2,revision:null}];
  const foundry={history:[{builtAt:'2026-01-03T16:20:01.000000+00:00',quantity:3,output:{id:'output',name:'Sample',sku:'output',before:0,after:3},parts:[],reference:'B',version:2}],recipes:[{output:'other',version:1,capacitor:'cap0',resistor:null},{output:'output',version:2,capacitor:'cap0',resistor:'input'}],
   components:rows.filter(r=>r.revision).map(r=>({...r,id:r.component_id}))};
  const checks={receiptErrors:0,movementErrors:0,orderCount:1,orders:[{id:actor,ref:'SHOP-A',issue:'Missing saved cost'}],market:2,inactive:['old'],reviewCount:1,reviews:[{ref:'PO & 44',amount:-119}]};
  const base={orderId:actor,reference:'SHOP-A',channel:'EBAY',currency:'GBP',total:350,refund:25,classifiedTest:false,archived:false,
   estimatedCost:true,acquisition:100,kind:'partial',items:[{productId:'cap0',sku:'cap0',quantity:1,lineTotal:350}],evidenceVersion:'1'.repeat(64)};
  const records=[base,{...base,reference:'SHOP-B',orderId:'b',refund:0,total:500,kind:'estimated',contribution:305},
    {...base,reference:'TEST-C',orderId:'c',total:90,refund:0,archived:true,classifiedTest:true}];
  const groups=[{currency:'GBP',orders:2,estimated:1,estimatedMinor:305,complete:0,completeMinor:null,partial:1,unknown:0,unavailable:0,
    review:0,acquisitionKnown:2,acquisitionEstimated:2,acquisitionMinor:200}];
  const totals=[{currency:'GBP',key:'GBP',orders:3,buyerPaid:940,actualRefund:25,recorded:0,estimated:1,needsReview:2}];
  const revision='f'.repeat(32);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;
   if(u.hostname.endsWith('.supabase.co')){
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    if(!unlocked)errors.push('Early read');
    const b=req.postData()?req.postDataJSON():{},rpc=p.split('/').at(-1);
    let data;
    if(p==='/auth/v1/user')data={id:actor};
    else if(rpc==='admin_members')data=[{user_id:actor}];
    else if(rpc==='ironclad69_checks'){
     if(down)return route.fulfill({status:503,headers,json:{}});
     data=checks;
    }else if(rpc==='ironclad69_read'){
     const f=b.p_filter;
     seen.push([b.p_view,f]);
     if(b.p_view==='inventory'&&!f.status)data=rows.slice(f.offset,f.offset+f.limit);
     else if(b.p_view==='movements')data=[
      {component_id:'output',kind:'manufacture_output',previous:0,delta:3,resulting:3,created_at:'2026-01-03T16:20:01.000000+00:00'},
      {component_id:'output',kind:'upstream',previous:7,delta:-7,resulting:0,created_at:'2026-01-03T16:19:01.000000+00:00'}];
     else if(['inventory','purchases','suppliers','batches'].includes(b.p_view))data=[];
     else errors.push(b.p_view);
    }else if(rpc==='ironclad_foundry'&&b.p_action==='list'&&b.p_request===null)data=foundry;
    else if(rpc==='nexus_exceptions')data={jobs:ops.map(operation=>({operation,state:'current',pending:hold&&operation==='Dispatch'?1:0})),pools:{balance:5,cost:3}};
    else if(rpc==='quartermaster86_page'){
     data=u.searchParams.get('p_section')==='queue'?{schema:1,has_more:false,rows:[{id:actor,reference:'SHOP-A',stage:'packed',postage_recorded:false}]}:
      {schema:1,totals:{awaiting:0,packing:0,packed:1,low:0},rows:[]};
    }else if(rpc==='command63_financial_nexus'){
     if(b.p_order_ids){
      detail++;
      data={version:1,records:[{...base,evidenceVersion:(stale?'2':'1').repeat(64),calculation:{cogsMinor:100,fulfilmentCosts:{shipping:null,packaging:0},
       feesMinor:30,unknown:['shipping'],conflicts:[],provisional:['Acquisition 0','Tax unreviewed']}}]};
     }else data={version:1,scopeRevision:'f'.repeat(64),ledgerRevision:revision,groups,records:records.map(r=>({...r,day:b.p_to})),
      page:{rows:records.map(r=>({...r,id:r.orderId,day:b.p_to,current:true,finance:null})),next:null}};
    }else if(rpc==='omniscience74_outlays')data={rows:[],next:null};
    else if(rpc==='omniscience92-report')data={version:1,range:b,complete:true,revision,orderCount:3,outlayCount:0,report:{totals,orderCount:3,trend:[],channels:[],products:[]},spend:{overhead:0,business:0,director:0}};
    else {errors.push('Unexpected request '+rpc);return route.abort();}
    return route.fulfill({json:data,headers});
   }
   const file=path.resolve('static'+p+(p.endsWith('/')?'index.html':''));
   if(u.hostname!=='fixture.test'||!file.startsWith(path.resolve('static')+'/'))return route.abort();
   return fs.existsSync(file)?route.fulfill({path:file,contentType:p.endsWith('.mjs')?'application/javascript':undefined}):route.abort();
  });
  const txt=s=>page.getByText(s,{exact:false}).first(),btn=s=>page.getByRole('button',{name:s,exact:true});
  const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Overflow at '+width+' '+page.url());
  const shot=async name=>{if(process.env.GRAND_CAPTURE){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:'qa/grand/'+name+width+'.png',fullPage:true});}};
  try{
   await page.goto('https://fixture.test/admin/overview/');
   await page.locator('.admin-access-gate').waitFor();assert.equal(seen.length,0);
   unlocked=true;
   await page.evaluate(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({
    access_token:'fixture.'+btoa(JSON.stringify({iss:'https://acdxpxvksvdwfajntzfx.supabase.co/auth/v1'}))+'.fixture',
    refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600})));
   await page.reload();await txt('£8.25 after refunds').waitFor();
   await txt('1 active record · 2 units').waitFor();
   assert(seen.some(([v,f])=>v==='inventory'&&f.offset===50));
   await txt('SHOP-A · Packed · check postage').waitFor();
   await txt('Manufacturing · 2').click();await txt('3 finished available · parts for up to 6').waitFor();
   await txt('Saved order costs · 1').click();await txt('SHOP-A · Missing saved cost').waitFor();
   await txt('Review purchase PO & 44').waitFor();await fit();await shot('command');
   const recipe=await txt('3 finished available').getAttribute('href'),purchase=await txt('Review purchase PO & 44').getAttribute('href');
   assert.equal(await txt('SHOP-A · Packed').getAttribute('href'),'/admin/quartermaster/?order='+actor);
   down=hold=true;await btn('Refresh checks').click();
   await txt('Stock checks unavailable').waitFor();await txt('1 awaiting confirmation').waitFor();
   assert.equal(await txt('Missing saved cost').count(),0);await txt('£8.25 after refunds').waitFor();down=false;
   await page.getByLabel('Reporting period',{exact:true}).selectOption('7');
   await txt('Review this period').click();
   await txt('Commercial sales').waitFor();
   const dates=new URL(page.url()).searchParams;
   assert.equal(Date.parse(dates.get('to'))-Date.parse(dates.get('from')),6*86400000);
   assert.equal(await page.getByLabel('From',{exact:true}).inputValue(),dates.get('from'));
   await txt('£8.25 after refunds').waitFor();await txt('1 classified as tests').waitFor();await fit();
   assert.equal(detail,0);await txt('Unresolved orders · 1').click();await btn('Check costs for SHOP-A').click();
   await txt('Missing · Postage').waitFor();await txt('Packaging · £0.00').waitFor();await fit();await shot('finance');
   if(width<700)assert(await page.locator('.gc-commercial .scroll').first().evaluate(x=>x.scrollWidth<=x.clientWidth+1));
   stale=true;await btn('Check costs for SHOP-A').click();await txt('Costs changed or unavailable').waitFor();
   assert.equal(await txt('Missing · Postage').count(),0);
   await txt('Excluded payments · 1').click();await txt('TEST-C').waitFor();
   await page.goto(new URL(purchase,page.url()).href);
   assert.equal(await page.getByLabel('Search purchases',{exact:true}).inputValue(),'PO & 44');
   assert(seen.some(([v,f])=>v==='purchases'&&f.q==='PO & 44'));
   await page.goto(new URL(recipe,page.url()).href);
   await txt('Loose parts for up to 6').waitFor();
   await txt('Before build 7 → 0 · Build 0 → 3').waitFor();
   await txt('11 available across all recipes').waitFor();
   assert.equal(await page.getByLabel('Finished treble bleed',{exact:true}).inputValue(),'output');
   await fit();assert.deepEqual(errors,[]);
   console.log('PASS admin gate, two-page stock, packing, purchase, recipe, outage, dates, reconciliation and stale detail',width);
  }catch(e){console.error(errors,(await page.locator('body').innerText()).slice(-1250));throw e;}
  await page.close();
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
