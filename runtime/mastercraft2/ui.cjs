const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {PNG}=require('pngjs'),jsQR=require('jsqr');
const base='https://fixture.test',site='https://apparitioninstruments.co.uk';
const uuid=n=>String(n).padStart(8,'0')+'-0000-4000-8000-000000000001',id=uuid(1),at='2026-01-02T12:00:00Z';
const circuit={wiring:'60s',neckCap:'0.022',bridgeCap:'0.047',bleed:'duncan'};
const code='/initiation/?v=1&w=60s&n=0.022&b=0.047&t=duncan';
const allChecks=['spec','joints','ground','isolation','neck','bridge','output','sweep'];
function scan(buffer,expected){
 const {width,height,data}=PNG.sync.read(buffer);
 const decoded=jsQR(new Uint8ClampedArray(data),width,height);
 assert.equal(decoded?.data,expected,'QR did not resolve to its public destination');
}
async function fixture(browser,width){
 const page=await browser.newPage({viewport:{width,height:940},deviceScaleFactor:1.5,isMobile:width<700,hasTouch:width<700,serviceWorkers:'block'});
 page.setDefaultTimeout(12000);
 const errors=[],calls=[],diagnostics=[];
 page.on('pageerror',e=>{errors.push(e.message);diagnostics.push(e.stack)});
 page.on('console',m=>{if(m.type()==='error')diagnostics.push(m.text().slice(0,180))});
 const order={id,version:at,reference:'BENCH-FIXTURE',status:'pending',records:[],lines:[
  {line:1,name:'Workshop fixture',type:'kit',quantity:1,family:'les-paul',wiring:'60s',neck:'0.022',bridge:'0.047',bleed:'duncan',jack:'none',selector:'none',parts:['P'],circuit}]};
 const units=[1,2].map(n=>({id:uuid(n+10),name:'Tone cap',component_id:'P',kind:'cap',nominal:22000,identity:{specs:{}},quality:'accepted',entered:'22.'+n,unit_symbol:'nF',canonical:22000+100*n}));
 const proof={id:uuid(20),component:'P',name:'Tone cap',spread:0.46,limit:2,members:units.map((u,i)=>({unit:u.id,entered:u.entered,reading:uuid(i+31),symbol:'nF',measuredAt:at,qc:'pass',nominal:22,nominalUnit:'nF',manufacturerTolerance:5,selectionCriteria:2}))};
 let selected=[],unlocked=false,refuse=false,legacy=false;
 const btn=name=>page.getByRole('button',{name,exact:true});
 const wait=async text=>page.getByText(text,{exact:true}).first().waitFor();
 const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow at '+width);
 const gate=async route=>{await page.goto(base+route);await page.locator('body.admin-authorized').waitFor()};
 const seed={id:uuid(99)};
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url()),p=u.pathname;
  if(u.hostname.endsWith('.supabase.co')){
   const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   const name=p.split('/').at(-1),{p_action:a,p_data:d}=req.postDataJSON()||{};
   if(!page.url().startsWith(base+'/admin/')){
    if(/masterwork|artificer|quartermaster|admin_members/.test(name))errors.push('Private read in public guide');
    return route.fulfill({headers,json:[]});
   }
   if(!unlocked){errors.push('Access before authentication');return route.abort()}
   let json=[];
   calls.push(name+' '+a);
   if(p==='/auth/v1/user')json=seed;
   else if(name==='admin_members')json=[{user_id:seed.id}];
   else if(name==='artificer120_admin'){
    if(a==='catalogue')json=[{id:'P',name:'Tone cap',quantity:2,batches:[]}];
    else if(a==='register')json={sessions:[],units,sets:selected};
    else if(a==='set'){
     assert.deepEqual(d.units,units.map(x=>x.id));
     selected=[{id:proof.id,name:proof.name,component_id:'P',state:'allocated',basis:{members:proof.members,spreadPercent:0.46}}];
     for(const u of units)u.setId=proof.id;
     json={id:proof.id};
    }else errors.push('Unexpected bench write '+a);
   }else if(name==='masterwork_bench'){
    if(a==='order'){
     if(refuse)return route.fulfill({status:403,headers,json:{}});
     json=order;
    }else if(a==='used')json=order.records.length?units.map(x=>x.id):[];
    else if(a==='proof'){assert.equal(d.target,proof.id);json=proof}
    else if(a==='history')json=order.records.filter(r=>r.serial===d.serial);
    else if(['link','test'].includes(a)){
     assert.equal(d.confirmed,true);assert.equal(d.line,1);assert.equal(d.slot,1);assert.equal(d.order,id);
     json={id:d.request,kind:a,at,line:1,slot:1,order:order.reference};
     if(a==='link'){assert.deepEqual(d.readings,proof.members.map(m=>m.reading));json.proof=proof}
     else{
      assert.deepEqual(d.circuit,circuit);assert.equal(Object.keys(d.checks).length,8);
      assert.equal(d.previous,order.records.find(x=>x.kind==='test')?.id||null);
      Object.assign(json,{serial:d.serial,instrument:d.instrument,checks:d.checks,note:d.note,circuit,pass:allChecks.every(k=>d.checks[k]==='pass')});
     }
     order.records.unshift(json);
    }else errors.push('Unexpected QC request '+a);
   }else if(name==='quartermaster116b_history'&&a==='route')json={route:'active'};
   else if(name==='quartermaster84d_access')json={mode:'workshop',packing:true};
   else if(name==='quartermaster84w_workspace')json={schema:1,mode:'workshop',order:{reference:order.reference,state:'none',generation:0,revision:0,canPick:false,canReserve:false,canRelease:false,canRecordPostage:false,canReceive:false,picks:[],materials:[],batches:[],cost:{actual:null,estimate:null,material:null},parcel:null}};
   else if(req.method()!=='GET')errors.push('Unexpected action '+name);
   return route.fulfill({headers,json});
  }
  if(u.origin!==base)return route.abort();
  if(legacy&&p==='/les-paul-kits/config.mjs'){
   const body=`export const lesPaul={bleed:{'bleed-duncan':{}}},configurationFromURL=s=>JSON.parse(new URLSearchParams(s).get('config')),normaliseKit=x=>x,toneCaps=()=>({neck:{value:'0.022'},bridge:{value:'0.047'}}),builderURL=()=>'',generatorCapValue=c=>c.value,generatorBleedValue=()=>'duncan',resolveLesPaulKit=()=>({specification:{shaft:'Short shaft'},components:[]});`;
   return route.fulfill({contentType:'application/javascript',body});
  }
  const file=path.resolve('static'+p+(p.endsWith('/')?'index.html':''));
  if(!file.startsWith(path.resolve('static')+'/')||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
  return route.fulfill({path:file,contentType:p.endsWith('.mjs')?'application/javascript':undefined});
 });
 try{
  await page.goto(base+'/admin/artificer/');await page.locator('.admin-access-gate').waitFor();
  assert.equal(calls.length,0);unlocked=true;
  await page.evaluate(()=>localStorage.setItem('apparition.admin.supabase-session.v1',JSON.stringify({access_token:'fixture.'+btoa(JSON.stringify({iss:'https://acdxpxvksvdwfajntzfx.supabase.co/auth/v1'}))+'.fixture',refresh_token:'fixture-refresh',expires_at:Math.floor(Date.now()/1000)+3600})));
  await gate('/admin/artificer/?order='+id+'&component=P#precision-matching');
  await btn('Find qualifying sets').click();
  await page.getByRole('button',{name:/Select best individual match/}).click();
  await btn('Prepare selected physical set').click();
  await page.getByRole('button',{name:/Matched set card/}).click();
  await page.locator('.mw-sheet .mc-scan').waitFor();
  assert.equal(await page.locator('.mw-sticker').count(),2);
  await btn('Use for an order').click();await btn('Check readings').click();
  assert.equal(await btn('Preview parcel paperwork').count(),0);
  await page.getByRole('checkbox',{name:/I checked these bag/}).check();await btn('Link readings to order').click();
  await btn('Close preview').click();
  const inspect=async fail=>{
   if(fail)await page.getByLabel('Harness serial',{exact:true}).fill('TEST-ONLY');
   await page.getByLabel('Test instrument',{exact:true}).fill('Fixture jig');
   const checks=page.locator('.mw-test select').filter({has:page.locator('option[value="pass"]')});
   assert.equal(await checks.count(),8);
   for(let i=0;i<8;i++)await checks.nth(i).selectOption(i===1&&fail?'fail':'pass');
   await page.getByLabel('Private workshop notes').fill('PRIVATE-FAULT');
   await page.getByRole('checkbox',{name:/I tested this harness/}).check();await btn('Record harness test').click();
  };
  await inspect(true);
  await page.getByText('TEST-ONLY · Retest required',{exact:true}).waitFor();
  assert.equal(await btn('Preview parcel paperwork').count(),0);
  await inspect(false);await btn('Close preview').click();
  assert.equal(await btn('Certificate · TEST-ONLY').count(),1);
  await btn('Preview parcel paperwork').click();await page.locator('.mc-cut').waitFor();
  const total=await page.locator('.mw-sheet').count();
  assert(total>=6);assert(!(await page.locator('.mw-sheet').allTextContents()).join().includes('PRIVATE-FAULT'));
  assert.match((await page.locator('.mw-sheet').allTextContents()).join(),/Linked bag readings.*22.1 nF.*22.2 nF/);
  const qr=page.locator('.mc-cut .mc-scan').last();assert.equal(await qr.getAttribute('href'),site+code);
  await fits();
  scan(await qr.locator('svg').screenshot(),site+code);
  await page.evaluate(()=>{window.print=()=>{window.printed=!!document.querySelector('.mc-verified')}});
  await btn('Print or save PDF').click();await page.waitForFunction(()=>window.printed);
  if(width===1440){
   await page.evaluate(()=>document.querySelector('.mw-preview').classList.add('mc-verified'));
   const pdf=await page.pdf({preferCSSPageSize:true,printBackground:true});
   const count=(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length;
   console.log('Print page count',count,'expected',total);assert.equal(count,total);
   await page.evaluate(()=>document.querySelector('.mw-preview').classList.remove('mc-verified'));
  }
  order.version='changed';await btn('Print or save PDF').click();await wait('Refresh the evidence before printing.');
  await gate('/admin/quartermaster/?order='+id);
  await page.getByText(/2 linked readings.*1 of 1 harnesses passed.*Paperwork available/).waitFor();
  await page.getByText('Review QC cards & print parcel inserts ↗').click();await btn('Print QR inserts').click();
  await page.locator('.mc-cut').waitFor();assert.equal(await page.locator('.mw-sheet').count(),1);
  refuse=true;await gate('/admin/quartermaster/?order='+id);await page.getByText(/Workshop records unavailable/).waitFor();
  console.log('PASS',width,'gated bench, pair, link, fail, retest, packet, QR scan, stale print, packing, unavailable evidence');
  await page.evaluate(()=>localStorage.clear());
  await page.goto(base+code);
  await page.locator('#mc-install').waitFor();await fits();
  assert.equal(await page.locator('#mc-list button').count(),35);
  await btn('Next connection').click();await wait('Connection 2 of 35');
  await page.locator('#mc-chapters').selectOption({label:'Tone controls (4)'});
  assert.equal(await page.locator('.mc-live[data-wire]').count(),1);
  await btn('Show installation QR code').click();scan(await page.locator('#installation-code canvas').screenshot(),site+code);
  if(width===1440){
   await btn('Inspect in 3D').click();await page.waitForFunction(()=>document.querySelector('#mc-model canvas').dataset.wiring==='60s',{},{timeout:30000});
   await page.locator('#mc-mode').selectOption('xray');
   assert.equal(await page.locator('#mc-model canvas').getAttribute('data-view'),'xray');
   await btn('Return to diagram').click();
  }else{
   await page.evaluate(()=>{HTMLCanvasElement.prototype.getContext=()=>null});
   await btn('Inspect in 3D').click();await page.getByText(/3D unavailable/).waitFor();
   await page.locator('#mc-drawing').waitFor();
  }
  await page.goto(base+code+'&order=PRIVATE');await page.getByText(/could not be verified/).waitFor();
  assert.equal(await page.locator('#mc-install').isVisible(),false);
  legacy=true;
  const q=new URLSearchParams({kit:'les-paul',config:JSON.stringify({...circuit,caps:'mixed',bleed:'bleed-duncan',model:'PRIVATE'}),g:'{}',project:'PRIVATE'});
  await page.goto(base+'/initiation/?'+q);await page.locator('#mc-install').waitFor();
  assert.equal(await page.locator('#installation-link').textContent(),site+code);
  assert(!(await page.locator('#mc-guide').innerText()).includes('PRIVATE'));
  assert.deepEqual(errors,[]);
  console.log('PASS',width,'guide, terminal highlight, model / fallback, QR scan, legacy kit, private fields excluded');
 }catch(e){
  console.error('Fixture diagnostic',width,page.url().split('?')[0],calls.slice(-12),diagnostics.slice(-10),errors,(await page.locator('body').innerText()).slice(-1350));throw e;
 }finally{await page.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{for(const width of [1440,390])await fixture(browser,width)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
