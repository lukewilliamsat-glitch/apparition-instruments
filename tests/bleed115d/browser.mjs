import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';import {chromium} from 'playwright';
const site=process.argv[2];const config=path.join(site,'les-paul-kits/config.mjs');await fs.writeFile(config,(await fs.readFile(config,'utf8')).replace('manufacturer:state.pots',"manufacturer:state.pots,id:state.pots==='Alpha'?'pot-short-alpha-a':'pot-short-cts-a'"));
let alpha='SV-007';const makeBindings=()=>({schema:1,managedProducts:['pot-short-alpha-a','pot-short-cts-a'],assignments:[{productId:'pot-short-cts-a',assetId:'SV-001',geometryId:'SV-001',url:'/assets/phantasm-home109/sv-001.glb',note:'CTS specimen'},...(alpha?[{productId:'pot-short-alpha-a',assetId:alpha,geometryId:alpha,url:'/assets/'+(alpha==='SV-007'?'trinity115a/sv-007.glb':'phantasm-home109/sv-001.glb'),note:'Approved representative geometry from the central register'}]:[])]});
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{const p=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',async r=>{const u=new URL(r.request().url());if(u.pathname.endsWith('/rpc/specimen115b_public'))return r.fulfill({json:makeBindings()});if(u.hostname!=='fixture.test')return r.abort();try{const file=path.join(site,u.pathname==='/'?'index.html':u.pathname);return r.fulfill({body:await fs.readFile(file),contentType:file.endsWith('.html')?'text/html':file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':'application/octet-stream'});}catch{return r.fulfill({status:404,body:'Not found'});}});
await p.goto('http://fixture.test/fixture.html');await p.locator('[data-architect-mode="3d"]').click();await p.waitForFunction(()=>document.querySelector('canvas')?.dataset.rendered==='true',null,{timeout:60000});
assert.equal(await p.getByLabel('Inspect specimen').count(),0);const measurements=[];
for(const wiring of ['50s','60s','modern']){
 await p.selectOption('[name=wiring]',wiring);await p.waitForFunction(w=>document.querySelector('canvas').dataset.wiring===w,wiring);const c=JSON.parse(await p.locator('canvas').getAttribute('data-connections'));
 for(const maker of ['Alpha','CTS','Alpha','CTS']){const id=maker==='CTS'?'SV-001':'SV-007';await p.selectOption('[name=pots]',maker);await p.waitForFunction(id=>document.querySelector('canvas').dataset.potAsset===id,id);measurements.push({wiring,maker,cache:await p.locator('canvas').getAttribute('data-assembly-cache'),buildMs:Number(await p.locator('canvas').getAttribute('data-build-ms'))});assert.deepEqual(JSON.parse(await p.locator('canvas').getAttribute('data-connections')),c);}
 assert.equal(await p.locator('#purchase').textContent(),'Add to basket · £59.99');
}
assert(measurements.filter(x=>x.cache==='hit').length>=6);const hits=measurements.filter(x=>x.cache==='hit').map(x=>x.buildMs),misses=measurements.filter(x=>x.cache==='miss').map(x=>x.buildMs);console.log(JSON.stringify({firstBuildMs:misses,repeatSwapMs:hits}));
for(const [option,style] of [['bleed-cap','film'],['bleed-prs','disc'],['bleed-duncan','film'],['bleed-premium','orangeDrop']]){
 await p.selectOption('[name=wiring]','modern');
 await p.selectOption('[name=bleed]',option);
 await p.waitForFunction(style=>JSON.parse(document.querySelector('canvas').dataset.connections).bleeds?.every(x=>x.style===style)&&JSON.parse(document.querySelector('canvas').dataset.connections).bleeds.length===2,style);
 await p.selectOption('[name=bleed]','none');
 await p.waitForFunction(()=>JSON.parse(document.querySelector('canvas').dataset.connections).bleeds.length===0);
}
assert.deepEqual(errors,[]);
await p.goto('http://fixture.test/');
await p.waitForFunction(()=>Number(document.querySelector('#ph-world')?.dataset.frame)>0,null,{timeout:60000});
for(const viewport of [{width:1440,height:950},{width:390,height:844}]){
 await p.setViewportSize(viewport);
 await p.evaluate(()=>{const h=document.querySelector('#ph-home');scrollTo(0,h.offsetTop+(h.offsetHeight-h.querySelector('.ph-viewport').offsetHeight)*.5);});
 await p.waitForFunction(()=>Math.abs(Number(document.querySelector('#ph-world').dataset.progress)-.5)<.07,null,{timeout:30000});
 for(const part of ['pot','715','pot','full']){
  await p.locator('[data-part="'+part+'"]').click();
  await p.waitForFunction(part=>document.querySelector('#ph-world').dataset.inspection===part,part);
 }
}
console.log('PASS rendered CTS/Alpha swaps, four treble bleed choices and removal, desktop and mobile Chapter II inspection switches');
}finally{await browser.close();}
