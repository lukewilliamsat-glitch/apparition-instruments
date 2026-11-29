import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const context=await browser.newContext({viewport:{width:1440,height:950},deviceScaleFactor:.5});
 await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 const page=await context.newPage(),errors=[];let heavy=0;
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',msg=>{if(msg.type()==='error'&&/WebGLProgram|Shader Error/.test(msg.text()))errors.push(msg.text());});
 page.on('request',request=>{if(request.url().includes('viewer.bundle.mjs'))heavy++;});
 await page.goto('http://127.0.0.1:8793/fixture.html');
 await page.waitForSelector('[data-architect-mode="3d"]');
 assert.equal(heavy,0,'3D stays lazy');
 await page.locator('[data-architect-mode="both"]').click();
 try{
 await page.waitForFunction(()=>document.querySelector('canvas')?.dataset.rendered==='true'||document.querySelector('.architect-status')?.textContent.includes('This saved circuit'),null,{timeout:60000,polling:100});
 }catch(error){
   console.error(JSON.stringify({errors,state:await page.evaluate(()=>({form:Object.fromEntries(new FormData(document.querySelector('form'))),wires:[...document.querySelectorAll('#live-diagram [data-wire]')].slice(0,12).map(node=>[node.dataset.wire,node.querySelector('title')?.textContent]),status:document.querySelector('.architect-status')?.textContent,canvas:document.querySelector('canvas')?.dataset,mode:document.querySelector('.architect-views')?.dataset.mode}))}));
   throw error;
 }
 if(await page.locator('canvas').getAttribute('data-rendered')!=='true'){
   throw Error(JSON.stringify(await page.evaluate(async()=>{
     const state=Object.fromEntries(new FormData(document.querySelector('form')));
     const {circuitForKit}=await import('/les-paul-kits/diagram.mjs');
     const {normaliseKit}=await import('/les-paul-kits/config.mjs');
     const circuit=circuitForKit(normaliseKit(state));
     return {state,edges:circuit.connections.map(edge=>[edge.id,edge.from+' → '+edge.to,document.querySelector('[data-wire="'+edge.id+'"] title')?.textContent]).filter(x=>x[1]!==x[2])};
   })));
 }
 assert.equal(heavy,1);
 for(const wiring of ['50s','modern','60s']){
   await page.selectOption('[name=wiring]',wiring);
   await page.waitForFunction(value=>document.querySelector('canvas').dataset.wiring===value,wiring,{timeout:20000,polling:100});
   const {capLeads}=JSON.parse(await page.locator('canvas').getAttribute('data-connections'));
   assert.equal(capLeads[0].ends[0].terminal,'neckVolume.'+(wiring==='50s'?'lug2':'lug3'));
 }
 const maps=JSON.parse(await page.locator('canvas').getAttribute('data-cap-maps'));
 assert.notEqual(maps[0],maps[1]);
 const first=JSON.parse(await page.locator('canvas').getAttribute('data-markings'));
 assert(first.neck.join(' ').includes('223'));assert(first.bridge.join(' ').includes('473'));
 assert(!JSON.stringify(first).includes('1523'),'no specimen batch code');
 await page.selectOption('[name=neckCap]','bridge');
 await page.waitForFunction(()=>JSON.parse(document.querySelector('canvas').dataset.markings).neck.join(' ').includes('473'));
 await page.setViewportSize({width:390,height:844});
 await page.waitForTimeout(150);
 assert.equal(await page.locator('[data-architect-mode="both"]').isVisible(),false);
 assert.equal(await page.locator('.kit-view-controls').isVisible(),false);
 const before=await page.locator('canvas').getAttribute('data-camera');
 await page.getByRole('button',{name:'Zoom in',exact:true}).click();
 await page.waitForTimeout(150);
 assert.notEqual(await page.locator('canvas').getAttribute('data-camera'),before);
 await page.getByRole('button',{name:'Reset view',exact:true}).click();
 await page.selectOption('[name=bleed]','duncan');
 await page.waitForFunction(()=>document.querySelector('.architect-status').textContent.includes('not modelled'));
 await page.selectOption('[name=pots]','Alpha');
 await page.waitForFunction(()=>!document.querySelector('#diagram-scroll').hidden);
 assert.equal(await page.locator('#purchase').textContent(),'Add to basket · £59.99');
 assert.equal(await page.locator('.kit-view-controls').isVisible(),true);
 await page.selectOption('[name=pots]','CTS');
 await page.waitForFunction(()=>!document.querySelector('.architect-stage').hidden);
 await page.locator('canvas').evaluate(canvas=>canvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
 assert.equal(await page.locator('#diagram-scroll').isVisible(),true);
 assert.equal(errors.length,0,errors.join('\n'));
 console.log(JSON.stringify({fixture_only:true,lazy_loading:true,three_wiring_styles:true,independent_markings:true,no_batch_codes:true,mobile_toggle:true,zoom_reset:true,partial_bleed_notice:true,unsupported_fallback:true,webgl_fallback:true,commercial_control_untouched:true}));
}finally{await browser.close();}
