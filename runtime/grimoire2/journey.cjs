// Serve the sealed files in a fully intercepted browser. No commercial requests.
const {launch,page}=require('../unity/fixture.cjs');
const fs=require('node:fs'),assert=require('node:assert/strict');
const guides=JSON.parse(fs.readFileSync('static/luthier-hub/knowledge.json','utf8')).guides;
const route=id=>new URL(guides.find(x=>x.id===id).canonical).pathname;
const base='https://fixture.test';
(async()=>{
 const b=await launch();fs.mkdirSync('review',{recursive:true});
 try{
 for(const width of [1440,390,320]){
  const {p,errors,req}=await page(b,width,width===1440?'motion':'reduce','/grimoire/',894);
  p.setDefaultTimeout(6000);
  const at=async url=>{await p.goto(base+url,{waitUntil:'load'});await p.locator('html.g-ready').waitFor()};
  const fit=async()=>{const report=await p.evaluate(()=>{
   const width=document.documentElement.scrollWidth;
   return width<=innerWidth+1?null:[width,[...document.querySelectorAll('main *')].filter(x=>x.getBoundingClientRect().right>innerWidth+2).slice(0,4).map(x=>x.className.baseVal||x.className||x.tagName)]});
   assert.equal(report,null,'Overflow '+width+' '+p.url()+' '+JSON.stringify(report))};
  const text=sel=>p.locator(sel).innerText();
  const val=key=>p.locator('[name="'+key+'"]');
  try{
   await p.locator('#g-graph svg').waitFor();await fit();
   assert.equal(await p.locator('#library article:visible').count(),34);
   await p.screenshot({path:'review/grimoire-'+width+'.jpg'});
   for(const i of [1,2,3,4,0]){
    await p.locator('[data-fig="'+i+'"]').click();assert.equal(await p.locator('[data-plate]:visible').count(),1);
    await p.waitForFunction(()=>document.querySelector('[data-plate]:not([hidden]) img')?.naturalWidth>0);await fit();
   }
   for(const term of ['.022','0.022µF','22000 pF','22 nF','223J']){
    await p.fill('#guide-search',term);assert(await p.locator('article:visible a[href="'+route('cap-codes')+'"]').count(),term);
   }
   await p.selectOption('#guide-category','pots');assert(await p.locator('#guide-empty').isVisible());
   await p.click('#g-clear');assert.equal(await p.locator('#library article:visible').count(),34);
   await p.fill('#guide-search','no sound');await p.selectOption('#guide-category','fix');await p.reload();
   assert.equal(await p.inputValue('#guide-search'),'no sound');assert.equal(await p.inputValue('#guide-category'),'fix');
   assert(await p.locator('article:visible a[href="'+route('troubleshoot')+'"]').count());
   await p.click('#g-clear');await p.click('[data-question=tone]');
   assert.equal(await p.locator('.g-choice:visible').count(),1);
   await p.click('#path-tone .g-try');assert.equal(await p.inputValue('#g-preset'),'caps');
   for(const [k,role] of [['caps','tone'],['pots','volume'],['cable','volume'],['bleed','volume']]){
    await p.selectOption('#g-preset',k);
    await p.locator('#g-knob').focus();await p.keyboard.press('Home');await p.keyboard.press('ArrowRight');
    assert.equal(await p.inputValue('#g-knob'),'2');await p.selectOption('#g-probe','1000');
    assert((await text('#g-readout')).includes('dB'));await fit();
    assert.equal(await p.locator('#g-shelf a').count(),k==='cable'?0:2);
    for(const anchor of await p.locator('#g-shelf a').all())assert(fs.existsSync('static'+await anchor.getAttribute('href')+'index.html'));
    for(const id of ['a','b']){
     const url=new URL(await p.locator('#g-'+id).getAttribute('href'),base),state=JSON.parse(url.searchParams.get('sf'));
     assert.equal(url.pathname,'/circuit-forge/');assert.equal(url.searchParams.get('mode'),'signal');assert.equal(state.controlPositions.neck[role],2);
    }
   }
   await p.locator('#g-knob').press('End');
   const db=await p.locator('#g-readout b').allTextContents();assert.equal(db[0],db[1]);
   await p.click('#g-reset-lab');assert.equal(await p.inputValue('#g-knob'),'6');
   await p.click('[data-question=tone]');await p.click('#path-tone li:first-child a');await p.locator('html.g-ready #worksheet').waitFor();
   assert((await text('.g-route')).includes('Step 1 of 4'));await fit();
   await val('code').fill('102k');assert((await text('.g-reading')).includes('1 nF'));
   await val('code').fill('225P');assert(await p.locator('.g-part').isHidden());
   await p.click('[data-code="473J"]');assert((await text('.g-reading')).includes('47 nF'));assert.equal(await p.locator('.g-part').getAttribute('href'),'/products/cde-047/');
   await p.click('.g-route a:last-child');await p.locator('html.g-ready [data-reading="tone"]').waitFor();
   assert((await text('.g-route')).includes('Step 2 of 4'));
   await at(route('match-parts'));assert.match(await text('.g-reading'),/1\.402%/);
   await val('limit').fill('1');assert.match(await text('.g-reading'),/Outside match limit/);
   await val('count').selectOption('4');await val('v2').fill('22');await val('v3').fill('24');assert.match(await text('.g-reading'),/bag 04/);await fit();
   await val('unit').selectOption('kΩ');assert.equal(await val('v0').inputValue(),'');await p.click('[data-reset]');assert.equal(await val('unit').inputValue(),'nF');
   await at(route('pot-fit'));await val('d0').fill('8');await val('d2').fill('9.5');assert.match(await text('.g-reading'),/exceeds/);await fit();
   if(width===1440){
    await p.emulateMedia({media:'print'});assert(await p.locator('.g-ribbon').isHidden());
    await p.pdf({path:'review/Grimoire-fit.pdf',format:'A4',margin:{top:'12mm',bottom:'12mm',left:'12mm',right:'12mm'}});
    await p.emulateMedia({media:'screen'});
   }
   await at(route('modern-50s'));await fit();assert.equal(await p.locator('.g-wires a').count(),3);
   await p.goto(base+'/luthier-hub/',{waitUntil:'load'});await p.fill('#hub-search','223J');assert(await p.locator('[data-search]:visible a[href="'+route('cap-codes')+'"]').count());
   await at(route('install')+'?g='+encodeURIComponent(JSON.stringify({guitar:'les-paul',wiring:'60s',bleed:'duncan',neckCap:'0.022',bridgeCap:'0.047'})));
   await p.locator('[data-illustration] svg').first().waitFor({state:'attached'});assert.match(await text('#guide-configuration'),/60s/);
   if(width===320){
    for(const a of guides){
     await at(route(a.id));await fit();assert.equal(await p.locator('main h1').count(),1,a.id);
     assert.equal(await p.locator('[data-reading]').getAttribute('data-reading'),a.id);
     if(await p.locator('[data-experiment]').count())await p.locator('#g-graph svg').waitFor();
    }
   }
   assert.deepEqual(errors,[]);assert(!req.some(x=>/create_checkout|order_import|dispatch_order/.test(x)));
   console.log('PASS Grimoire',width,'search, study, projects, three worksheets, reading paths and layout');
  }catch(e){console.log('Route',p.url(),errors.slice(0,4));await p.screenshot({path:'review/grimoire-failure.jpg'});throw e}
  finally{await p.close()}
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
