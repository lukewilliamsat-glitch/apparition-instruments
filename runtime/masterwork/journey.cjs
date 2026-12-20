const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const uid=i=>'abcd'+String(i).padStart(4,'0')+'-0000-4000-8000-000000000000';
const date='2026-12-20T10:30:00Z',name='Orange Drop 225P · 0.022 µF';
const units=['21.70','21.80','21.83','21.91'].map((entered,i)=>({id:uid(i),reading:uid(30+i),name,entered,canonical:String(Number(entered)*1000),
 unit_symbol:'nF',component_id:'cde-022',nominal:'22000',decision:'pass',tolerance:5,criteria:3,kind:'capacitance',
 identity:{specs:{},nominalEntered:'0.022',nominalUnit:'µF'},measured_at:date,quality:'accepted'}));
const members=units.map(u=>({unit:u.id,reading:u.reading,entered:u.entered,symbol:'nF',measuredAt:date,manufacturerTolerance:5,selectionCriteria:3,qc:'pass',nominal:'0.022',nominalUnit:'µF'}));
const proof={id:uid(72),component:'cde-022',name,members:members.slice(0,2),spread:0.46082949,limit:1};
const circuit={wiring:'60s',neckCap:'0.022',bridgeCap:'0.047',bleed:'duncan'};
const checks=['Parts and wiring','Joints, insulation','Ground continuity','No unintended','Neck signal','Bridge signal','Output path','Neck and bridge'];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
 fs.mkdirSync('review',{recursive:true});
 try{for(const width of [1366,390,320]){
  const page=await browser.newPage({viewport:{width,height:960},isMobile:width<700,hasTouch:width<700});
  page.setDefaultTimeout(5500);
  const errors=[],writes=[],records=[],actor=uid(1);
  let authorized=false;
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
  page.on('dialog',d=>d.accept());
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname;
   if(url.hostname.endsWith('.supabase.co')){
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    let data=[];
    if(!authorized)errors.push('early access');
    if(p==='/auth/v1/user')data={id:actor};
    else if(p.endsWith('/admin_members'))data=[{user_id:actor}];
    else if(p.endsWith('/rpc/artificer120_admin')){
     const {p_action:a}=req.postDataJSON();
     if(a==='catalogue')data=[{id:'cde-022',name,quantity:7,batches:[],category:'capacitors'}];
     else if(a==='register')data={units,sessions:[],sets:[]};
     else errors.push(a);
    }else if(p.endsWith('/rpc/masterwork_bench')){
     const {p_action:a,p_data:d}=req.postDataJSON();
     if(a==='order')data={id:uid(100),reference:'SAMPLE-01',version:date,status:'pending',packing:'reserved',records,
      lines:[{name:'Les Paul harness',type:'kit',family:'les-paul',line:1,quantity:1,circuit,wiring:'60s',neck:'cde-022',bridge:'cde-047',bleed:'bleed-duncan',selector:'none',jack:'none',parts:['cde-022']},
       {name,type:'component',line:2,quantity:2,component:'cde-022'}]};
     else if(a==='proof')data=d.target===uid(0)?{...proof,id:uid(0),members:members.slice(0,1),spread:null}:proof;
     else if(a==='history')data=records.filter(r=>r.serial===d.serial);
     else if(a==='test'||a==='link'){
      writes.push([a,d]);data={id:uid(99+writes.length),kind:a,order:'SAMPLE-01',line:d.line,slot:d.slot,at:date,...(a==='link'?{proof}:{serial:d.serial,instrument:d.instrument,circuit:d.circuit,note:d.note,checks:d.checks,pass:!Object.values(d.checks).includes('fail')})};records.unshift(data);
     }else if(a!=='used')errors.push(a);
    }else errors.push(p);
    return route.fulfill({json:data,headers});
   }
   if(url.hostname!=='fixture.test'){errors.push(url.hostname);return route.abort()}
   const file='static'+p+(p.endsWith('/')?'index.html':'');
   if(!fs.existsSync(file))return route.abort();
   return route.fulfill({path:file,contentType:p.endsWith('.mjs')?'application/javascript':undefined});
  });
  const btn=name=>page.getByRole('button',{name,exact:true}),txt=t=>page.getByText(t,{exact:false}).first(),lab=name=>page.getByLabel(name,{exact:true});
  const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Overflow '+width+' '+page.url());
  const capture=async name=>{
   await fit();await page.screenshot({path:'review/masterwork-'+name+'-'+width+'.jpg',quality:90});
   if(width===1366&&name!=='bench'){
    await page.emulateMedia({media:'print'});
    const printed=await page.locator('body').innerText();
    assert(!/Private workshop|SECRET|Quartermaster|Standalone harness|Print or save PDF|Loading workshop|Measurement Bench/.test(printed),printed.slice(0,300));
    assert(printed.includes('APPARITION'),printed.slice(0,280));
    await page.pdf({path:'review/sample-'+name+'.pdf',preferCSSPageSize:true,printBackground:true});
    await page.emulateMedia({media:'screen'});
   }
  };
  try{
   await page.goto('https://fixture.test/admin/artificer/');await page.locator('.admin-access-gate').waitFor();assert(!await page.locator('#artificer h1').count());
   authorized=true;
   await page.evaluate(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture-token',refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600})));
   await page.reload();await btn('Component Register').click();await fit();
   await btn('Preview component certificate').first().click();await txt('Single component').waitFor();
   assert(!/spread|deviation/i.test(await page.locator('.mw-sheet').innerText()));await capture('single');
   await btn('Precision Matching').click();await lab('Component filter').selectOption('cde-022');
   await txt('Select Orange Drop').waitFor();await btn('Find qualifying sets').click();await txt('2 qualifying').waitFor();
   await lab('Matching tolerance (%)').fill('1');assert(!await page.locator('.mw-matches button').count());
   await lab('Set size').selectOption('4');await btn('Find qualifying sets').click();await txt('1 qualifying').waitFor();await fit();
   await page.goto('https://fixture.test/admin/artificer/?order='+uid(100)+'#order-and-harness');
   await lab('Harness serial').fill('SAMPLE-LP-01');await lab('Test instrument').fill('SAMPLE JIG');
   assert.equal(await lab('Wiring').inputValue(),'60s');assert(await lab('Wiring').isDisabled());await capture('bench');
   await btn('Diagram & installation guide').click();await page.locator('.mw-map').waitFor();await page.locator('.mw-map').evaluate(img=>img.decode());
   assert(await page.locator('.mw-step').count()>=30);await capture('guide');await btn('Close preview').click();
   await btn('Record harness test').click();assert.equal(writes.length,0);
   for(const k of checks)await page.getByLabel(k).selectOption(k==='Ground continuity'?'fail':'pass');
   await lab('Private workshop notes').fill('SECRET · replace ground lead');await page.getByLabel('I tested this harness').check();await btn('Record harness test').click();
   await txt('Retest required').waitFor();assert(!await btn('Certificate · SAMPLE-LP-01').count());
   await lab('Test instrument').fill('SAMPLE JIG');for(const k of checks)await page.getByLabel(k).selectOption('pass');
   await page.getByLabel('I tested this harness').check();await btn('Record harness test').click();await txt('08 OF 08').waitFor();
   assert.equal(writes[1][1].previous,uid(100));assert.equal(await btn('Certificate · SAMPLE-LP-01').count(),1);
   await capture('harness');await lab('Order line').selectOption('2');await lab('Bag or set ID').fill(proof.id);
   await btn('Check readings').click();await btn('Link readings to order').click();assert.equal(writes.length,2);
   await page.getByLabel('I checked these bag IDs').check();await btn('Link readings to order').click();await txt('Full-set spread').waitFor();await capture('pair');
   assert.deepEqual(writes.map(x=>x[0]),['test','test','link']);assert.equal(writes[2][1].readings.length,2);
   await btn('Preview parcel paperwork').click();await page.locator('.mw-map').waitFor();
   await page.locator('.mw-map').evaluate(img=>img.decode());assert.equal(await page.locator('.mw-sheet').count(),6);
   await capture('pack');assert.deepEqual(errors,[]);console.log('PASS MASTERWORK',width);
  }catch(e){
   console.log('Fixture failures',errors,(await page.locator('#artificer').innerText().catch(()=>'' )).slice(0,430));
   await page.screenshot({path:'review/mw-debug.jpg'});throw e;
  }finally{await page.close()}
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
