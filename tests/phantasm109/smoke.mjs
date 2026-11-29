import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const results=[];
try{
for(const viewport of [{width:1440,height:900},{width:390,height:844},{width:320,height:568},{width:844,height:390}]){
 const context=await browser.newContext({viewport,deviceScaleFactor:.5});
 await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 const page=await context.newPage(), errors=[];
 page.on('pageerror',error=>errors.push(error.stack||error.message));
 page.on('console',msg=>{if(msg.type()==='error'&&/THREE|Shader|WebGLProgram|GL_INVALID/.test(msg.text()))errors.push(msg.text().slice(0,350));});
 await page.goto('http://127.0.0.1:8789/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#ph-world').dataset.frame>0,{timeout:60000});
 for(const progress of [0,.45,.84,1,.45,0]){
   await page.evaluate(p=>{
     const root=document.querySelector('#ph-home'),height=document.querySelector('.site-header').offsetHeight;
     const start=root.getBoundingClientRect().top+scrollY-height;
     const span=root.offsetHeight-root.querySelector('.ph-viewport').offsetHeight;
     scrollTo({top:start+p*span,behavior:'instant'});
   },progress);
   try{
   await page.waitForFunction(p=>Math.abs(Number(document.querySelector('#ph-world').dataset.progress)-p)<.04,progress,{timeout:30000,polling:100});
   }catch(error){
     console.error(JSON.stringify({viewport,requested:progress,errors,
       state:await page.evaluate(()=>{const root=document.querySelector('#ph-home');return {scroll:scrollY,root:root.getBoundingClientRect().toJSON(),header:document.querySelector('.site-header').getBoundingClientRect().toJSON(),canvas:{...document.querySelector('#ph-world').dataset},visibility:document.visibilityState};})}));
     throw error;
   }
   await page.waitForTimeout(100);
   const state=await page.evaluate(()=>{
     const root=document.querySelector('#ph-home'),canvas=root.querySelector('canvas');
     const copy=root.querySelector('.chapter.active .copy').getBoundingClientRect();
     const stage=root.querySelector('.ph-stage').getBoundingClientRect();
     return {status:root.dataset.state,chapter:root.dataset.chapter,p:Number(canvas.dataset.progress),
       overflow:document.documentElement.scrollWidth>innerWidth+1,
       copy:{x:copy.x,y:copy.y,right:copy.right,bottom:copy.bottom},stage:{x:stage.x,y:stage.y,right:stage.right,bottom:stage.bottom},
       header:document.querySelector('.site-header').getBoundingClientRect().bottom,height:innerHeight,frame:canvas.dataset.frame};
   });
   assert.equal(state.status,'ready');
   assert.equal(state.overflow,false);
   assert(state.copy.x>=0&&state.copy.right<=viewport.width+1,'copy horizontal fit '+JSON.stringify(state));
   assert(state.copy.y>=state.header-1,'copy above header '+JSON.stringify(state));
   assert(state.copy.bottom<=viewport.height+1,'copy vertical fit '+JSON.stringify(state));
   if(viewport.width<760&&viewport.height>viewport.width)assert(state.stage.bottom<=state.copy.y+1,'portrait hardware/copy overlap '+JSON.stringify(state));
 }
 await page.locator('.ph-chapter-nav a').nth(2).click();
 await page.waitForTimeout(1200);
 await page.waitForFunction(()=>document.querySelector('#ph-response-line').dataset.calculated==='true');
 const before=await page.locator('#ph-response-line').getAttribute('d');
 await page.locator('#ph-cap').selectOption('47');
 await page.waitForTimeout(100);
 assert.notEqual(await page.locator('#ph-response-line').getAttribute('d'),before);
 // Existing public storefront reads are intentionally blocked by isolation.
 // Never suppress an exception originating in the adopted homepage modules.
 const relevant=errors.filter(error=>!(/Failed to fetch/.test(error)&&!error.includes('/assets/phantasm-home109/')));
 assert.equal(relevant.length,0,relevant.join('\n'));
 await page.locator('[data-ph-skip]').click();
 await page.waitForTimeout(100);
 const frozen=await page.locator('#ph-world').getAttribute('data-frame');
 await page.waitForTimeout(160);
 assert.equal(await page.locator('#ph-world').getAttribute('data-frame'),frozen,'offscreen rendering suspended');
 assert(await page.locator('#range').evaluate(el=>el.getBoundingClientRect().top<220));
 if(viewport.width<1100){await page.locator('.menu-button').click();assert.equal(await page.locator('#mobile-nav').isVisible(),true);}
 results.push({viewport,renderer:'WebGL',forward_reverse:true,signal_forge:true,layout:true,skip_and_menu:true});
 await context.close();
}
const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:.5,reducedMotion:'reduce'});
await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
const page=await context.newPage();
await page.goto('http://127.0.0.1:8789/',{waitUntil:'domcontentloaded'});
await page.waitForFunction(()=>document.querySelector('#ph-world').dataset.frame>0);
assert.equal(await page.locator('#ph-motion').getAttribute('aria-pressed'),'true');
await page.locator('#ph-world').evaluate(el=>el.dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
assert.equal(await page.locator('#ph-home').getAttribute('data-state'),'fallback');
assert.equal(await page.locator('#range').isVisible(),true);
results.push({reduced_motion:true,fallback:true});
await context.close();
console.log(JSON.stringify(results));
}finally{await browser.close();}
