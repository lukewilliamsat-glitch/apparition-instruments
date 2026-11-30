import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const b=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const out=process.argv[2];
const p=await b.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')console.log(e.text());});await p.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8798')?r.continue():r.abort());
await p.goto('http://127.0.0.1:8798/fixture.html');await p.locator('[data-architect-mode="3d"]').click();await p.waitForFunction(()=>document.querySelector('canvas')?.dataset.rendered==='true',null,{timeout:60000});
assert.equal(await p.locator('canvas').getAttribute('data-pot-asset'),'SV-001');
await p.selectOption('[name=pots]','Alpha');await p.waitForFunction(()=>document.querySelector('canvas')?.dataset.potAsset==='SV-007');await p.locator('.architect-panel').screenshot({path:out+'/trinity115a-alpha-harness.png'});
for(const id of ['SV-007','SV-008','SV-009']){await p.getByLabel('Inspect specimen',{exact:true}).selectOption(id);await p.waitForFunction(id=>document.querySelector('canvas')?.dataset.inspection===id,id);await p.waitForTimeout(600);await p.locator('.architect-panel').screenshot({path:out+'/trinity115a-'+id+'.png'});console.log('inspected',id);}
await p.getByLabel('Inspect specimen',{exact:true}).selectOption('harness');
await p.waitForFunction(()=>document.querySelector('canvas').dataset.inspection==='harness');
for(const wiring of ['50s','60s','modern']){
 await p.selectOption('[name=wiring]',wiring);await p.waitForFunction(w=>document.querySelector('canvas').dataset.wiring===w,wiring);
 const before=JSON.parse(await p.locator('canvas').getAttribute('data-connections'));
 assert.equal(await p.locator('canvas').getAttribute('data-pot-asset'),'SV-007');
 const anchors=JSON.parse(await p.locator('canvas').getAttribute('data-physical-anchors'));assert.equal(anchors.lug2[2],18.5268);
 await p.selectOption('[name=pots]','CTS');await p.waitForFunction(()=>document.querySelector('canvas').dataset.potAsset==='SV-001');
 assert.deepEqual(JSON.parse(await p.locator('canvas').getAttribute('data-connections')),before);
 await p.selectOption('[name=pots]','Alpha');await p.waitForFunction(()=>document.querySelector('canvas').dataset.potAsset==='SV-007');
 assert.equal(await p.locator('#purchase').textContent(),'Add to basket · £59.99');
 const marks=JSON.parse(await p.locator('canvas').getAttribute('data-markings'));assert.deepEqual(marks,{neck:['CDE715P600V','223J'],bridge:['CDE225P200V','473K']});
 assert.equal(new Set(JSON.parse(await p.locator('canvas').getAttribute('data-cap-maps'))).size,2);
}
for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
 await p.setViewportSize(viewport);await p.locator('canvas').scrollIntoViewIfNeeded();
 const camera=await p.locator('canvas').getAttribute('data-camera');await p.getByRole('button',{name:'Zoom in',exact:true}).click();await p.waitForFunction(c=>document.querySelector('canvas').dataset.camera!==c,camera);
 await p.locator('canvas').press('ArrowLeft');await p.getByRole('button',{name:'Reset view',exact:true}).click();
 assert(await p.locator('.architect-stage').isVisible());
 await p.getByLabel('Inspect specimen',{exact:true}).selectOption('SV-008');await p.waitForFunction(()=>document.querySelector('canvas').dataset.inspection==='SV-008');
 assert((await p.locator('.architect-caption').textContent()).includes('contact truth table'));
 await p.getByLabel('Inspect specimen',{exact:true}).selectOption('harness');await p.waitForFunction(()=>document.querySelector('canvas').dataset.inspection==='harness');
 await p.locator('[data-architect-mode="2d"]').click();assert(await p.locator('#live-diagram').isVisible());await p.locator('[data-architect-mode="3d"]').click();
}
assert.deepEqual(errors,[]);console.log('PASS lazy specimen inspection, real Alpha geometry, unchanged 50s/60s/Modern graphs, model-specific anchors, independent capacitor maps, basket, desktop/mobile orbit/zoom/reset and 2D fallback');
await b.close();
