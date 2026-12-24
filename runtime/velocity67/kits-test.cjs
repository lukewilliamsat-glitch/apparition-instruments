// Exercise the staged kit page and real poster assets, offline. The catalogue
// and every network request use the established local kit acceptance fixtures.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {origin,setup}=require('../forge2/kit-test.cjs');

async function check(browser,width,mode){
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',
  reducedMotion:mode==='reduced'?'reduce':'no-preference'});
 try{
  const blocked=await setup(ctx),page=await ctx.newPage(),errors=[],assets=[];
  page.setDefaultTimeout(6500);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>assets.push(new URL(r.url()).pathname));
  // Simulate a browser rejecting a costly context, then a user-initiated
  // retry. One scenario controls the fence so we can test the exact handoff
  // without relying on a CI machine's GPU or flaky frame timings.
  await page.addInitScript(mode=>{
   const metrics=window.kitsProbe={tries:[],draws:0,complete:false};
   const original=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(type,options){
    if(type!=='webgl2')return original.apply(this,arguments);
    const img=document.querySelector('[data-view="hero"] img');
    metrics.tries.push({guard:options.failIfMajorPerformanceCaveat,decoded:img.complete&&img.naturalWidth>0});
    if(mode!=='handoff'||options.failIfMajorPerformanceCaveat)return null;
    return {getExtension:()=>({}),fenceSync:()=>({}),flush(){},deleteSync(){},isContextLost:()=>false,
      TIMEOUT_EXPIRED:1,WAIT_FAILED:2,clientWaitSync:()=>metrics.complete?3:1};
   };
  },mode);
  if(mode==='handoff'){
   await page.route('**/showroom.mjs',r=>r.fulfill({contentType:'text/javascript',body:`
    export function mount(canvas){
     return {prepare:async()=>{},dispose(){},
      size(w,h,d){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)},
      render(){window.kitsProbe.draws++;canvas.getContext('2d').fillRect(0,0,10,10)}};
    }`}));
  }
  await page.goto(origin+'/wiring-kits/',{waitUntil:'domcontentloaded'});
  const hero=page.locator('[data-view="hero"]'),poster=hero.locator('img');
  const toggle=hero.locator('.mc-pause');
  await hero.locator('.mc-switch').waitFor();
  await page.locator('[data-kit-direct][href="/les-paul-kits/"]').waitFor();
  const still=async (img,name)=>{
   await img.evaluate(i=>i.decode());
   assert(await img.evaluate((i,name)=>i.naturalWidth>0&&i.src.endsWith(name)&&getComputedStyle(i).opacity==='1',name));
  };
  await still(poster,'/hero.webp');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  for(const [title,asset] of [['Exploded','open.webp'],['Assembled','hero.webp']]){
   const btn=hero.getByRole('button',{name:title,exact:true});
   await btn.click();
   assert.equal(await btn.getAttribute('aria-pressed'),'true');
   assert.equal(await hero.evaluate(el=>el.classList.contains('mc-labelled')),title==='Exploded');
   await still(poster,asset);
  }
  assert(!assets.some(s=>s.endsWith('/showroom.mjs')||s.endsWith('.glb')));
  if(mode==='reduced'){
   assert(await toggle.isHidden());
   const guitar=page.locator('[data-view="lp"]');
   for(const [title,asset] of [['Inside the cavity','rear.webp'],['Front','lp.webp']]){
    await guitar.getByRole('button',{name:title,exact:true}).click();
    await still(guitar.locator('img'),asset);
   }
   assert.equal(await page.evaluate(()=>kitsProbe.tries.length),0);
  }else{
   await hero.getByRole('button',{name:'Play motion'}).click();
   await page.waitForFunction(()=>kitsProbe.tries.some(x=>x.guard===false));
   assert(await page.evaluate(()=>kitsProbe.tries.every(x=>x.decoded)));
   if(mode==='unsupported'){
    assert(await toggle.isHidden());
    await still(poster,'hero.webp');
    assert(!assets.some(s=>s.endsWith('/showroom.mjs')));
   }else{
    await page.waitForFunction(()=>kitsProbe.draws===1);
    await still(poster,'hero.webp');
    assert.equal(await hero.locator('canvas').evaluate(c=>getComputedStyle(c).opacity),'0');
    await page.evaluate(()=>{kitsProbe.complete=true});
    await page.waitForFunction(()=>kitsProbe.draws>1);
    assert.equal(await poster.evaluate(i=>getComputedStyle(i).opacity),'0');
    assert.equal(await hero.locator('canvas').evaluate(c=>getComputedStyle(c).opacity),'1');
    await hero.getByRole('button',{name:'Pause motion'}).click();
    const paused=await page.evaluate(()=>kitsProbe.draws);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    assert.equal(await page.evaluate(()=>kitsProbe.draws),paused);
    await hero.getByRole('button',{name:'Play motion'}).click();
    await page.waitForFunction(n=>kitsProbe.draws>n,paused);
    await page.emulateMedia({reducedMotion:'reduce'});
    await hero.locator('canvas').waitFor({state:'detached'});
    await still(poster,'hero.webp');
   }
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(blocked.filter(s=>/\/visual\/mastercraft\/|\/wiring-kits\//.test(s)),[]);
  console.log('Kit poster and controls passed',width,mode);
 }finally{await ctx.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME});
 try{
  for(const width of [390,1440])for(const mode of ['reduced','unsupported','handoff'])await check(browser,width,mode);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
