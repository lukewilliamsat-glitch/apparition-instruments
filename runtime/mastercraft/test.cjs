const {launch,page,viewer}=require('./fixture.cjs');
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
assert.match(viewer,/^\/visual\/mastercraft\/sv-017-[a-f0-9]{16}\/$/);
const compressed=file=>zlib.gzipSync(fs.readFileSync('static'+(file==='flow.mjs'?'/visual/mastercraft/':viewer)+file)).length;
assert(compressed('collection.mjs')+compressed('flow.mjs')<5000);
assert(compressed('showroom.mjs')<190000);
fs.mkdirSync('review',{recursive:true});
const kit='/wiring-kits/';
async function exercise(b,w,mode){
 const {p,errors,req}=await page(b,w,mode,kit,w<800?844:860);
 const name=w+'-'+mode;
 try{
  const screenshot=async(s,fullPage=false)=>p.screenshot({path:'review/kit-'+s+'.jpg',quality:90,scale:'css',fullPage});
  const choice=p.locator('[data-kit-direct]'),panel=p.locator('.vc-flagship'),hero=p.locator('[data-view=hero]'),lp=p.locator('[data-view=lp]');
  assert.equal(await lp.locator('img').getAttribute('src'),viewer+'lp.webp');
  assert.equal(await lp.locator('.mc-switch').getAttribute('data-other'),viewer+'rear.webp');
  assert.equal(await p.locator('.family-row img').count(),0);
  assert.deepEqual(await p.locator('.family-row .mc-soon').allTextContents(),['Coming soon','Coming soon']);
  assert.equal(await p.locator('.family-row:has(.mc-soon) a').count(),0);
  const cards=p.locator('.mc-loupe');
  if(mode==='no-script'){
   assert.equal(await p.locator('main button:visible').count(),0);
   assert.equal(await p.locator('.mc-window img').first().evaluate(img=>img.naturalWidth),1152);
   return;
  }
  await p.waitForFunction(()=>document.querySelectorAll('#fitment input').length===5);
  const enabled=!['empty','unavailable'].includes(mode);
  assert.equal(await choice.isVisible(),enabled);
  assert.equal(await panel.isVisible(),mode!=='empty');
  assert.equal(await p.locator('main a[href="/les-paul-kits/"]').count(),enabled?3:0);
  assert.equal(await p.locator('.family-row span small').count(),3);
  if(!enabled){
   if(mode==='unavailable'){
    assert.equal(await p.locator('.family-row a[aria-disabled=true]').count(),1);
    assert.equal(await panel.locator('small').first().textContent(),'Builder unavailable');
   }
   return;
  }
  const layout=await p.evaluate(async()=>{
   await document.fonts.ready;
   for(const img of document.querySelectorAll('main img')){img.loading='eager';await img.decode()}
   const issues=[];
   for(const el of document.querySelectorAll('main a,main h3,main button,main img,main figcaption')){
    const r=el.getBoundingClientRect();
    if(r.width&&(r.left<-1||r.right>innerWidth+1))issues.push(el.tagName+' '+el.className+' '+r.left+'-'+r.right);
   }
   if(document.documentElement.scrollWidth!==innerWidth)issues.push('overflow');
   return issues;
  });
  assert.deepEqual(layout,[],name);
  if(mode==='no-guitar'||mode==='no-wood'){
   await lp.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
   await p.waitForFunction(()=>performance.getEntriesByType('resource').some(e=>e.name.endsWith('/sv-017.glb')||e.name.endsWith('/woods.webp')),{},{timeout:45000});
   assert(req.some(u=>u.endsWith('sv-017.glb'))&&req.some(u=>u.endsWith('woods.webp')));
   await lp.getByRole('button',{name:'Inside the cavity'}).click();
   await lp.locator('img').evaluate(img=>img.decode());
   assert(await lp.locator('img').evaluate(i=>i.src.endsWith('rear.webp')&&getComputedStyle(i).opacity==='1'));
   assert(!await lp.locator('canvas').count());
   assert.deepEqual(errors,[]);return;
  }
  if(mode==='motion'){
   p.setDefaultTimeout(60000);
   await p.waitForSelector('[data-view=hero].mc-live');
   await p.waitForFunction(()=>window.framesDrawn>130);
   await hero.locator('.mc-pause').evaluate(button=>button.click());
   const n=await p.evaluate(()=>window.framesDrawn);
   await p.waitForTimeout(170);assert.equal(await p.evaluate(()=>window.framesDrawn),n);
   assert.equal(await hero.locator('.mc-pause').getAttribute('aria-label'),'Play motion');
  }else{
   await p.waitForTimeout(200);
   if(['calm','save','no-gl'].includes(mode))assert(!req.some(r=>r.endsWith('showroom.mjs')||r.endsWith('.glb')||r.endsWith('woods.webp')));
   assert.equal(await hero.locator('.mc-pause').isVisible(),false);
  }
  if(['motion','calm'].includes(mode))await screenshot(name,true);
  const click=async(view,which)=>{
   const button=view.locator('.mc-switch button').nth(which);
   await button.focus();await p.keyboard.press('Space');
   assert.equal(await button.getAttribute('aria-pressed'),'true');
   await view.locator('img').evaluate(img=>img.decode());
  };
  await click(hero,1);
  assert((await hero.locator('img').getAttribute('src')).endsWith('/open.webp'));
  assert.equal(await p.locator('.mc-labelled .mc-arrows g').count(),4);
  if(mode==='motion'){await p.waitForTimeout(300);await screenshot(name+'-exploded')}
  await click(hero,0);
  await lp.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  if(mode==='motion')await p.waitForSelector('[data-view=lp].mc-live');
  if(mode==='motion'||mode==='calm')await screenshot(name+'-front');
  await click(lp,1);
  assert((await lp.locator('img').getAttribute('src')).endsWith('/rear.webp'));
  if(mode==='motion'||mode==='calm')await screenshot(name+'-back');
  await click(lp,0);
  for(const [i,title] of ['CTS','CDE 715P','Premium Orange Drop'].entries()){
   const b=cards.nth(i);await b.click();
   assert((await p.locator('dialog[open] h3').textContent()).startsWith(title));
   if(mode==='motion')await p.waitForSelector('dialog[open] .mc-live canvas');
   if(mode==='calm'&&w===1440)await screenshot('macro-'+i);
   if(i===1)await p.locator('.mc-close').click();else await p.keyboard.press('Escape');
   await p.locator('dialog').waitFor({state:'hidden'});
   assert(await b.evaluate(button=>document.activeElement===button));
  }
  if(mode==='motion'){
   for(const file of ['sv-001.glb','sv-002.glb','sv-004.glb','sv-017.glb','woods.webp'])assert.equal(req.filter(u=>u.endsWith(file)).length,1);
   assert.equal(await p.evaluate(()=>window.contexts.size),1);
   await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
   await p.waitForSelector('[data-view=hero].mc-live');
   await p.emulateMedia({reducedMotion:'reduce'});
   await p.waitForFunction(()=>!document.querySelector('main canvas'));
   assert.equal(await hero.locator('.mc-pause').isVisible(),false);
  }
  await p.locator('.vc-index a[href="#fitment"]').click();
  await p.locator('#fitment[open]').waitFor();
  const checks=p.locator('#fitment input');
  for(let i=0;i<5;i++)await checks.nth(i).check();
  assert.match(await p.locator('#fitment-progress').textContent(),/^5 of 5/);
  assert(!req.some(path=>/\/(sg|dc|st)\.webp$/.test(path)));
  assert.deepEqual(errors,[]);
 }finally{
  await p.close();
  assert.deepEqual(req.filter(path=>/^\/visual\/mastercraft\/(lp\.webp|rear\.webp|collection\.(css|mjs)|showroom\.mjs)$/.test(path)),[]);
 }
}
// Keep the GLB pending until the loading image has actually painted.
async function firstView(b,w){
 const {p,errors,req}=await page(b,w,'motion',kit,844);
 let resume;
 const held=new Promise(resolve=>{resume=resolve});
 try{
  const lp=p.locator('[data-view=lp]');
  await p.route('**/sv-017.glb',async route=>{await held;await route.fallback()});
  const waiting=p.waitForRequest('**/sv-017.glb',{timeout:60000});
  await lp.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await waiting;
  const poster=await lp.locator('img').evaluate(async img=>{
   await img.decode();
   return [new URL(img.currentSrc).pathname,getComputedStyle(img).opacity,img.naturalWidth];
  });
  assert.deepEqual(poster,[viewer+'lp.webp','1',1260]);
  assert.equal(await lp.locator('canvas').count(),0);
  await lp.screenshot({path:'review/kit-'+w+'-loading.png'});
  resume();
  await p.waitForSelector('[data-view=lp].mc-live canvas',{timeout:60000});
  assert.equal(await lp.locator('img').evaluate(i=>getComputedStyle(i).opacity),'0');
  for(const file of ['collection.css','collection.mjs','showroom.mjs','lp.webp'])assert(req.includes(viewer+file));
  await lp.screenshot({path:'review/kit-'+w+'-live.png'});
  assert.deepEqual(errors,[]);
  console.log('PASS',w,'SV-017 loading image, delayed model and live viewer');
 }finally{resume();await p.close()}
}
async function flow(b){
 const {p,errors}=await page(b,870,'motion','/interactive-tools/');
 try{
  const host=p.locator('.im-interlude svg');
  const pos=()=>p.locator('.im-interlude path').nth(9).evaluate(el=>getComputedStyle(el).strokeDashoffset);
  await p.locator('main').dispatchEvent('pointermove');
  await p.waitForSelector('.sp-pause:visible',{timeout:45000});
  await host.evaluate(e=>e.scrollIntoView({behavior:'instant',block:'center'}));
  await p.waitForFunction(()=>document.querySelector('.im-interlude path').getAnimations().some(a=>a.playState==='running'));
  const moved=before=>p.waitForFunction(value=>{
   const path=document.querySelectorAll('.im-interlude path')[9];
   const offset=getComputedStyle(path).strokeDashoffset;
   return path.getAnimations().every(a=>a.playState==='running'&&!a.pending)&&Math.abs(parseFloat(value)-parseFloat(offset))>1;
  },before);
  const x=await pos();await moved(x);
  const pause=p.locator('.sp-pause').first();
  await pause.evaluate(b=>b.click());
  await p.waitForFunction(()=>document.querySelector('.im-interlude path').getAnimations().every(a=>a.playState==='paused'&&!a.pending));
  const y=await pos();await p.waitForTimeout(230);assert.equal(y,await pos());
  await pause.evaluate(b=>b.click());
  await moved(y);
  await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  await p.waitForFunction(()=>document.querySelector('.im-interlude path').getAnimations().every(a=>a.playState==='paused'));
  await p.emulateMedia({reducedMotion:'reduce'});await host.evaluate(e=>e.scrollIntoView({behavior:'instant',block:'center'}));
  await p.waitForTimeout(230);
  assert(await host.evaluate(e=>e.getAnimations({subtree:true}).every(a=>a.playState==='paused')));
  assert.deepEqual(errors,[]);
  console.log('PASS stationary signal flow, pause, resume, offscreen suspension, reduced motion');
 }finally{await p.close()}
}
(async()=>{
 const b=await launch();
 try{
  const cases=[[1440,'calm'],[1280,'save'],[820,'no-gl'],[390,'calm'],[320,'calm'],[390,'no-script'],[390,'module'],[390,'no-guitar'],[1130,'no-wood'],[820,'missing'],[390,'empty'],[820,'unavailable'],[390,'motion'],[1130,'motion']];
  for(const [w,mode] of cases){
   if(process.argv[2]&&![mode,w+'-'+mode].some(key=>process.argv.slice(2).includes(key)))continue;
   await exercise(b,w,mode);console.log('PASS',w,mode);
  }
  if(!process.argv[2]||process.argv.includes('loading'))for(const w of [390,1130])await firstView(b,w);
  if(!process.argv[2]||process.argv.includes('flow'))await flow(b);
 }finally{await b.close()}
})();
