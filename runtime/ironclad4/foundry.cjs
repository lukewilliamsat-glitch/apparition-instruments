// Private, deterministic browser fixtures. No production network routes.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
 try{for(const width of [1366,390,320]){
  const p=await browser.newPage({viewport:{width,height:930},isMobile:width<700,hasTouch:width<700});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url()),f=path.resolve('static'+u.pathname);
   if(u.hostname!=='fixture.test'||!f.startsWith(path.resolve('static')+'/'))return r.abort();
   if(f.endsWith('admin-gate.mjs'))return r.fulfill({body:'',contentType:'application/javascript'});
   return fs.existsSync(f)?r.fulfill({path:f}):r.abort();
  });
  await p.goto('https://fixture.test/admin/ironclad/index.html?view=manufacturing');
  await p.evaluate(async()=>{
   document.body.classList.add('admin-authorized');
   const {mountArmoury}=await import('./app.mjs');
   const components=[{id:'t',category:'treble-bleeds',name:'Duncan-style treble bleed',sku:'TEST-TB',available:3},
    {id:'c',category:'capacitors',name:'1 nF film capacitor',sku:'TEST-C',available:10},
    {id:'r',category:'resistors',name:'150 kΩ resistor',sku:'TEST-R',available:6}];
   const recipes=[],history=[];window.writes=[];
   mountArmoury(document.querySelector('#armoury'),{
    read:async()=>[],
    foundry:async(action,d)=>action==='list'?{components,recipes,history}:{
     stamp:'checked',max:6,quantity:d.quantity,output:{...components[0],before:3,after:3+d.quantity},
     parts:components.slice(1).map(c=>({...c,take:d.quantity,before:c.available,after:c.available-d.quantity,unitMicro:35000})),
     valueMicro:70000*d.quantity,unitMicro:d.quantity===2?null:70000},
    write:async(id,action,d)=>{
     window.writes.push([id,action,d]);
     if(action==='foundrySave')recipes.push({...d,version:1});
     if(action==='foundryMake')history.push({...d,reference:id,builtAt:new Date().toISOString(),output:components[0],parts:[]});
     return {};
    }
   });
  });
  const button=name=>p.getByRole('button',{name,exact:true}),field=label=>p.getByLabel(label,{exact:true});
  const fit=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await field('Finished treble bleed').selectOption('t');await field('Capacitor').selectOption('c');
  await field('Resistor').selectOption('r');await fit();
  await button('Save recipe').click();await field('Finished quantity').fill('5');
  await button('Preview build').click();await button('Confirm 5 made').waitFor();await fit();
  if(width!==320&&process.env.REVIEW)await p.screenshot({path:'review/foundry-'+width+'.png',fullPage:true});
  await field('Finished quantity').fill('7');assert.equal(await button('Confirm 5 made').count(),0);
  await button('Preview build').click();await p.getByText(/Short by 1/).waitFor();
  await button('Order parts for this quantity').click();
  await field('Purchased component').first().waitFor();
  assert.deepEqual(await field('Purchased component').evaluateAll(xs=>xs.map(x=>x.value)),['1 nF film capacitor · TEST-C','150 kΩ resistor · TEST-R']);
  assert.deepEqual(await field('Quantity purchased').evaluateAll(xs=>xs.map(x=>x.value)),['7','7']);
  assert.match(await field('Purchase notes (optional)').inputValue(),/TEST-TB × 7/);
  await button('Manufacturing').click();await field('Finished quantity').fill('2');
  await button('Preview build').click();assert(await button('Confirm 2 made').isDisabled());
  await field('Record finished stock with unknown cost').check();await button('Confirm 2 made').click();
  await p.getByText('Recent builds · 1').waitFor();await fit();
  const writes=await p.evaluate(()=>window.writes);assert.deepEqual(writes.map(x=>x[1]),['foundrySave','foundryMake']);
  assert.equal(writes[1][2].stamp,'checked');assert.equal(writes[1][2].acceptUnknown,true);
  assert.deepEqual(errors,[]);await p.close();console.log('PASS Foundry recipe, procurement, stale preview, shortage, acknowledgement and receipt',width);
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
