const fs=require('node:fs'),assert=require('node:assert/strict');
const {launch,page}=require('./fixture.cjs');
const previous=process.env.UNITY_PARENT||'before';
fs.mkdirSync('review',{recursive:true});
const checks=[];
function pass(label){checks.push(label);console.log('PASS UNITY',label)}
const size=async p=>{
 await p.evaluate(()=>document.fonts.ready);
 const excess=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 assert(excess<=1,'Page overflow by '+excess+'px on '+p.url()+' at '+p.viewportSize().width);
};
const snap=async(p,name)=>{
 await size(p);
 await p.screenshot({path:'review/unity-'+name+'-'+p.viewportSize().width+'.jpg',quality:92,scale:'css'});
};
const basket=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('apparition.basket.v1')||'{"items":[]}').items);
async function visit(b,w,path,fn,mode='calm',root='static'){
 const {p,req,errors}=await page(b,w,mode,path,w<370?600:850,root);
 try{
  await fn(p,req);
  await size(p);assert.deepEqual(errors,[]);
 }catch(e){
  console.error(path,w,mode,errors);
  await snap(p,'failure').catch(()=>{});
  throw e;
 }finally{await p.close()}
}
async function home(b,w){
 await visit(b,w,'/',async p=>{
  await p.waitForSelector('#ph-home .v-poster');
  await p.focus('#ph-stage');
  await p.waitForSelector('#ph-home[data-state=ready]');
  await p.waitForFunction(()=>Number(document.querySelector('#ph-world').dataset.frame)>0);
  const links=await p.locator('.u-exits a').evaluateAll(items=>items.map(a=>[a.pathname,a.getBoundingClientRect().bottom<=innerHeight+1]));
  assert.deepEqual(links,[['/wiring-kits/',true],['/components/',true]]);
  await snap(p,'home');
  const small=w<1181,menu=small?'#mobile-nav':'.site-header';
  if(small)await p.click('.menu-button');
  else{
   await p.hover(menu+' .nav-components summary');
   await p.waitForSelector(menu+' .nav-components[open]');
  }
  await p.click(menu+' .nav-components summary');
  assert.equal(await p.locator(menu+' .components-menu a:visible').count(),4);
  await snap(p,'navigation');
  await p.click(menu+' .nav-components summary');
  await p.waitForSelector(menu+' .nav-components:not([open])');
  if(small)await p.click('.menu-button');
  else{
   await p.focus(menu+' .nav-components summary');
   await p.keyboard.press('ArrowDown');
   assert(await p.isVisible(menu+' .components-menu a:first-child'));
   await p.keyboard.press('Escape');
   assert(!await p.isVisible(menu+' .components-menu a:first-child'));
  }
  pass(w+' header, component menu and direct shopping links');
  await p.click('.ph-chapter-nav a[href="#ph-anatomy"]');
  await p.click('#ph-anatomy [data-part="715"]');
  await p.waitForSelector('#ph-home[data-inspection="715"]');
  await p.click('.ph-chapter-nav a[href="#ph-revelation"]');
  await p.waitForSelector('#ph-revelation.active');
  await p.click('.ph-toolbar [href="#range"]');
  await p.waitForFunction(()=>document.querySelector('#range').getBoundingClientRect().top<innerHeight/2);
  assert.equal(await p.locator('#range .u-range a').count(),3);
  await p.waitForTimeout(320);
  await snap(p,'range');
  pass(w+' original scene, part inspection, chapter navigation and range');
 });
}
async function catalogue(b,w){
 await visit(b,w,'/components/',async(p,req)=>{
  await p.waitForSelector('.u-inspect');
  await p.waitForFunction(()=>document.querySelector('.u-specimen img')?.naturalWidth>0);
  await snap(p,'catalogue');
  assert(!req.some(u=>u.endsWith('showroom.mjs')));
  const count=()=>p.locator('.shelf article').count(),all=await count();
  assert(all>6);
  assert(await p.isDisabled('[data-add=sbe-200]'));
  await p.click('[data-cat=potentiometers]');
  await p.waitForSelector('.u-filter');
  assert((await count())<all&&await count()>0);
  assert.match(await p.innerText('.u-label'),/CTS 450G/);
  await p.click('.u-inspect');
  await p.waitForSelector('.u-study[open]');
  if(w>1000){
   await p.waitForSelector('.u-stage canvas');
   await p.focus('.u-tilt');await p.keyboard.press('ArrowRight');
   assert.equal(await p.inputValue('.u-tilt'),'1');
   await snap(p,'inspect');
  }else{
   await p.waitForSelector('.u-stage img');
   assert(!req.some(u=>u.endsWith('showroom.mjs')));
  }
  await p.keyboard.press('Escape');await p.waitForSelector('.u-stage canvas',{state:'detached'});
  pass(w+' category specimen, '+(w>1000?'on-demand WebGL and keyboard tilt':'reduced-motion still')+' and dialog cleanup');
  if(w>1000)await p.click('.u-browse');
  await p.click('.u-filter');assert.equal(await count(),all);
  if(w<700){
   await p.click('.mobile-filter');await p.click('dialog.wc-drawer .facets label:has-text("Capacitors")');
   await p.click('.wc-drawer>button');
  }else await p.click('[data-cat=capacitors]');
  await p.fill('.tools input','0.022');
  assert((await count())>0&&await count()<all);
  await p.click('[aria-label="List view"]');assert.equal(await p.getAttribute('[aria-label="List view"]','aria-pressed'),'true');
  await p.fill('.tools input','deliberate-no-match');assert.equal(await count(),0);
  await p.click('.u-clear');assert.equal(await count(),all);
  pass(w+' filters, sold out, search, list view, zero results and reset');
 },w>1000?'motion':'calm');
}
async function product(b,w){
 await visit(b,w,'/products/cde-022/',async p=>{
  await p.waitForSelector('.u-jumps');
  const name=await p.locator('.product-info h1').evaluate(h=>h.innerText);
  assert.match(name,/0\.022\s*µF/);
  await snap(p,'product');
  await p.click('.u-jumps a[href="#compare"]');
  await p.selectOption('#compare select','cde-047');
  const highlighted=await p.locator('#compare .u-different').allInnerTexts();
  assert(highlighted.some(s=>s.includes('Capacitance')&&s.includes('0.047')));
  assert(!highlighted.some(s=>s.includes('Manufacturer')));
  await snap(p,'compare');
  await p.selectOption('#compare select','');
  assert.equal(await p.innerText('.u-difference'),'');
  pass(w+' correct case for µF, comparison values, differences and reset');
  await p.click('[aria-label="Increase quantity"]');await p.click('.product-purchase .button');
  const items=await basket(p);
  assert.equal(items.length,1);assert.equal(items[0].sku,'cde-022');assert.equal(items[0].quantity,2);
  pass(w+' quantity and component basket handover');
 });
}
const kit='/les-paul-kits/';
async function configuration(p){
 await p.waitForSelector('.kit-main:not([hidden]) #live-diagram');
 return p.evaluate(()=>{
  const get=s=>document.querySelector(s);
  return [get('#kit-price').textContent,get('#builder-total').textContent,get('#specification').value,
   get('#price-breakdown').textContent,get('#connection-label').textContent,get('#print-kit').href,
   get('#add-to-basket').disabled,get('#treble-bleed-options').disabled,get('#live-diagram').outerHTML,
   [...document.querySelectorAll('#kit-summary dd')].map(n=>n.textContent)];
 });
}
async function change(p,wiring){
 await p.locator('[name=wiring][value="'+wiring+'"]').check();
 if(wiring==='60s'){
  await p.evaluate(()=>{
   const cap=document.querySelector('[name=neckCap]');
   cap.value='cde-022';cap.dispatchEvent(new Event('change',{bubbles:true}));
  });
 }
 return configuration(p);
}
async function baseline(b){
 const values=[];
 await visit(b,1366,kit,async p=>{
  values.push(await configuration(p),await change(p,'60s'),await change(p,'modern'));
 },'calm',previous);
 assert.equal(values[0][7],true);assert.equal(values[1][7],false);
 return values;
}
async function studio(b,w,expected){
 await visit(b,w,kit,async p=>{
  const state=await configuration(p);
  assert.deepEqual(state,expected[0]);assert.equal(state[6],false);
  await snap(p,'studio');
  assert.deepEqual(await change(p,'60s'),expected[1]);
  assert.match(await p.textContent('.u-live'),/60s/);
  assert.deepEqual(await change(p,'modern'),expected[2]);
  pass(w+' exact SPECTRE IX spec, totals, breakdown, bleed rules, print link and SVG across all wiring styles');
  await p.click('.u-locations [href="#live-preview"]');
  await p.click('[data-kit-view=kit]');
  assert.equal(await p.getAttribute('[data-kit-view=kit]','aria-pressed'),'true');
  await snap(p,'circuit');
  await p.click('.diagram-tools summary');
  await p.click('#diagram-zoom');assert.equal(await p.getAttribute('#diagram-zoom','aria-pressed'),'true');
  await p.click('#diagram-zoom');await p.click('.diagram-tools summary');
  await p.click('.builder-total-bar [href="#kit-review"]');
  await p.waitForFunction(()=>document.activeElement.id==='kit-review');
  const position=await p.evaluate(()=>{
   const r=s=>document.querySelector(s).getBoundingClientRect();
   return [r('#kit-review').top,r('.u-locations').bottom,r('.builder-total-bar').top];
  });
  assert(position[0]>=position[1]-1&&position[0]<position[2]-150);
  assert.equal(await p.locator('.u-edit').count(),10);
  await snap(p,'review');
  await p.click('[aria-label="Edit neck capacitor"]');
  assert(await p.isVisible('details[data-option=caps][open] #mixed-values'));
  assert.equal(await p.inputValue('[name=neckCap]'),'cde-022');
  assert.equal(await p.isChecked('[name=wiring][value=modern]'),true);
  pass(w+' circuit, kit view, zoom, review and edit without losing the configuration');
  await p.click('#add-to-basket');await p.waitForSelector('.u-notice a[href="/basket/"]');
  const rows=await basket(p);assert.equal(rows.length,1);
  assert.equal(rows[0].product,'les-paul');assert.equal(rows[0].configuration.wiring,'modern');
  assert.equal(rows[0].configuration.neckCap,'cde-022');
  await p.click('.u-notice button');assert(!await p.isVisible('.u-notice'));
  await p.click('button[type=reset]');
  await p.waitForFunction(()=>document.querySelector('[name=wiring][value="50s"]').checked);
  pass(w+' configured kit basket handover, acknowledgement and reset');
 });
}
async function edges(b){
 for(const [path,key] of [[kit,'#add-to-basket'],['/products/cde-022/','.product-purchase .button']]){
  await visit(b,390,path,async p=>{
   await p.waitForSelector('.product-feedback:visible');
   assert(await p.isDisabled(key));assert.equal((await basket(p)).length,0);
   pass('ordering paused '+path);
  },'paused');
 }
 await visit(b,320,kit,async p=>{
  await configuration(p);assert(await p.isDisabled('#add-to-basket'));
  pass('unavailable kit remains blocked');
 },'depleted');
 await visit(b,320,'/components/',async p=>{
  await p.waitForFunction(()=>document.querySelector('#main').textContent.includes('No individual'));
  assert(!await p.isVisible('.u-inspect'));pass('empty catalogue');
 },'empty');
 for(const [slug,part] of [['capacitors','cap'],['treble-bleeds','bleed'],['potentiometers','pot']]){
  await visit(b,390,'/components/'+slug+'/',async p=>{
   await p.waitForSelector('.u-specimen img[src$="/'+part+'.webp"]');
   assert(await p.locator('.shelf article').count()>0);pass('direct category '+slug);
  });
 }
 for(const [path,wait] of [['/components/','.u-inspect'],['/products/bleed-premium/','.u-jumps'],[kit,'.u-edit'],['/','.u-exits']]){
  await visit(b,768,path,async p=>{
   await p.waitForSelector(wait,{state:'attached'});
   for(const w of [320,768,960,1181,1600]){
    await p.setViewportSize({width:w,height:w===320?590:860});
    await size(p);
   }
   pass('five breakpoint checks '+path);
  });
 }
}
(async()=>{
 const b=await launch();
 try{
  const suite=process.argv.slice(2),run=name=>!suite.length||suite.includes(name);
  if(run('studio')){const expected=await baseline(b);for(const w of [390,1366])await studio(b,w,expected)}
  for(const task of [catalogue,product,home])if(run(task.name))for(const w of [390,1366])await task(b,w);
  if(run('edges'))await edges(b);
  fs.writeFileSync('review/unity.txt',checks.join('\n')+'\n');
  console.log('UNITY review passed',checks.length);
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack.slice(0,1700));process.exitCode=1});
