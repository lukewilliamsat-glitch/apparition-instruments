// Never requests a live catalogue, payment or order. Each case uses a new isolated context.
const {launch,page}=require('../unity/fixture.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs');
const open='header [data-architect-open]',route='/circuit-forge/';
const basket=async p=>p.evaluate(async()=>(await import('/commerce.mjs?build=coronation122')).readBasket());
async function file(p,button,name){
 const [download]=await Promise.all([p.waitForEvent('download'),p.click(button)]);
 assert.equal(download.suggestedFilename(),'Apparition-'+name);
 return fs.readFileSync(await download.path(),'utf8');
}
async function journey(b,w,mode){
 const {p,req,errors}=await page(b,w,mode,route,w===320?640:900);
 p.setDefaultTimeout(12000);
 const view=t=>p.click('[data-tab="'+t+'"]'),set=(k,v)=>p.selectOption('[data-key="'+k+'"]',v);
 const el=s=>p.locator(s),txt=s=>el(s).innerText();
 const fits=()=>p.evaluate(()=>[document.querySelector('dialog'),document.querySelector('.ar-body')].every(e=>e.scrollWidth<=e.clientWidth+1));
 try{
  await p.waitForSelector(open);
  if(w===1440){
   // Reuse the isolated seed response and change it between choosing and adding.
   const seed=await p.evaluate(async()=>await (await fetch('/components/catalogue.mjs?build=sentinel77a-c1')).text());
   const edited=seed.replace('.filter(p=>p.active&&p.individually)',".map(p=>window.testChange==='price'?{...p,salePrice:10001}:window.testChange==='stock'?{...p,stock:0}:p).filter(p=>p.active&&p.individually)");
   assert.notEqual(seed,edited);
   await p.route('**/components/catalogue.mjs*',r=>r.fulfill({body:edited,contentType:'application/javascript'}));
   await p.reload();await p.waitForSelector(open);
  }
  const start=p.url();
  assert(!req.some(x=>x.endsWith('/studio.mjs')));
  await p.click(open);
  await p.waitForSelector('.ar-chart svg');
  assert(await fits());
  assert(await el('[data-apply]').isDisabled());
  assert.match(await txt('[data-finding]'),/traces agree/);
  assert(!req.some(x=>x.endsWith('.glb')));
  if(w<850){
   await p.click('[data-edit-skip]');assert(await el('[data-chart-skip]').evaluate(n=>document.activeElement===n));
   await p.click('[data-chart-skip]');
  }
  await el('[data-frequency]').press('End');assert.equal(await txt('[data-read=hz]'),'20 kHz');
  await set('cableC','1200');
  assert.match(await txt('[data-finding]'),/Largest sampled change/);
  await p.click('[data-jump]');
  await set('part','volumePot');await set('percent','20');
  assert.match(await txt('[data-spread]'),/400–600 kΩ/);
  if(w===1440)assert.equal((await file(p,'[data-export]','response.csv')).trim().split('\r\n').length,302);
  await view('build');assert.equal(await el('[data-check]').count(),0);
  assert.equal(p.url(),start);
  await p.keyboard.press('Escape');
  await p.waitForSelector('#ar-studio',{state:'detached'});
  assert.equal(p.url(),start);assert(await el(open).evaluate(n=>n===document.activeElement));
  await p.click(open);assert.equal(await el('[data-key=cableC]').inputValue(),'500');
  await el('[data-key=volume]').press('Home');assert.match(await txt('[data-finding]'),/display floor/);
  await p.click('[data-reset]');
  await set('selector','3');await set('wiring','50s');await set('pickup','high');await set('loadR','0.5');
  assert.match(await txt('.ar-summary'),/50s wiring.*neck/i);assert.match(await el('[data-after]').textContent(),/7 H/);
  await set('selector','2');await p.click('[data-channel=bridge]');await set('capacitor','0.047');
  await p.click('[data-reset]');assert(await el('[data-apply]').isDisabled());
  await view('build');await p.waitForSelector('[data-print]:enabled');
  assert.match(await el('[data-kit] a').first().getAttribute('href'),/les-paul-kits/);
  assert(await fits());
  if(w===1440){
   assert.equal(await p.frameLocator('.ar-print').locator('section').count(),4);
   assert.match(await file(p,'[data-svg]','wiring.svg'),/<svg/);
   assert.equal((await file(p,'[data-bom]','parts.csv')).trim().split('\r\n').length,11);
   assert.equal((await file(p,'[data-edges]','connections.csv')).trim().split('\r\n').length,28);
  }
  await view('study');await p.click('[data-channel=neck]');await set('bleed','duncan');await set('cableC','800');
  await p.click('[data-apply]');assert.notEqual(p.url(),start);
  assert.doesNotMatch(await el('#forge-status').textContent(),/not yet available/);
  await view('build');
  assert.equal(await el('[data-kit] a[href*="les-paul-kits"]').count(),0);
  await p.click('[data-check]');await p.waitForSelector('.ar-offer select');
  const pots=el('.ar-offer').first(),caps=el('.ar-offer').nth(1);
  assert.match(await pots.innerText(),/4 × 500/);
  assert.match(await el('.ar-offer').last().innerText(),/1 × 1nF.*150.*parallel/);
  await caps.locator('select').selectOption('sbe-200');assert(await caps.locator('button').isDisabled());
  await pots.locator('select').selectOption({index:1});
  const buy=pots.locator('[data-buy]');
  if(mode==='paused'){
   assert(await buy.isDisabled());assert.equal((await basket(p)).length,0);
  }else{
   await buy.click();await pots.getByText(/4 in your basket/).waitFor();
   assert(await buy.isDisabled());assert.equal((await basket(p))[0].quantity,4);
   if(w===1440){
    for(const mutation of ['price','stock']){
     await p.click('[data-check]');await pots.locator('select').selectOption({index:1});
     await p.evaluate(x=>{window.testChange=x;},mutation);
     await buy.click();await pots.getByText(/Availability or details changed/).waitFor();
     assert.equal((await basket(p))[0].quantity,4);
     await p.evaluate(()=>{window.testChange=null;});
    }
   }
  }
  assert(await fits());
  if(w!==1440)await p.route('**/*.glb',r=>r.abort());
  await view('inspect');
  if(w===1440){
   for(const [part,id] of [['neckPickup','020'],['neckBleedCap','021'],['neckVolume','001'],['neckCap','002'],['selector','012'],['jack','013']]){
    await p.selectOption('[data-component-picker]',part);
    await p.waitForSelector('.ar-canvas.ready canvas[data-rendered=true]');
    assert.match(await txt('.ar-stage'),new RegExp('SV-'+id));await p.click('[data-pose=rear]');
    if(await el('[data-explode]').isVisible())await p.click('[data-explode]');
    await p.click('[data-pose=iso]');
   }
  }else await el('.ar-stage').getByText(/3D unavailable/).waitFor();
  assert(await fits());assert((await el('[data-part] dt').count())>=2);
  await p.click('[data-trace-part]');await p.waitForSelector('dialog#ar-studio',{state:'detached'});
  if(w===1440){
   await p.click('#forge-undo');await p.click(open);assert.equal(await el('[data-key=bleed]').inputValue(),'none');
   await p.click('[data-close]');await p.click('#forge-redo');await p.reload();
   await p.click(open);assert.equal(await el('[data-key=cableC]').inputValue(),'800');assert.equal(await el('[data-key=bleed]').inputValue(),'duncan');
  }
  assert.deepEqual(errors,[]);console.log('PASS Forge',w,mode);
 }catch(e){console.error(w,errors,(await txt('body')).slice(-385));throw e;}finally{await p.close();}
}
(async()=>{const b=await launch();try{for(const [w,m] of [[1440,'reduce'],[390,'motion'],[320,'paused']])await journey(b,w,m);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
