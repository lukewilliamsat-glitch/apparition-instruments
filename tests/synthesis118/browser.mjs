import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';

const root=resolve(process.argv[2]),shots=process.argv[3];
const contentTypes={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.glb':'model/gltf-binary','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.json':'application/json'};
const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
async function fixture({width=1440,height=900,reducedMotion='no-preference',touch=false}={}){
  const page=await browser.newPage({viewport:{width,height},reducedMotion,hasTouch:touch,isMobile:touch});
  page.setDefaultTimeout(60000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&m.text().includes('Shader Error'))errors.push(m.text());});
  await page.addInitScript(()=>{window.apparitionStoreState={state:'OPEN'};});
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.pathname.endsWith('/rpc/specimen115b_public'))return route.fulfill({json:{schema:1,assignments:[],managedProducts:[]}});
    if(url.hostname!=='fixture.test')return route.fulfill({status:200,json:[]});
    let path=resolve(root,'.'+url.pathname);
    if(path!==root&&!path.startsWith(root+'/'))return route.abort();
    try{
      if((await stat(path)).isDirectory())path+='/index.html';
      let body=await readFile(path);
      if(/\/admin\/(component|assembly)-repository\.mjs$/.test(path))body=body.toString().replace("if(typeof window==='undefined'){","if(true){");
      return route.fulfill({body,contentType:contentTypes[extname(path)]||'application/octet-stream'});
    }catch{return route.fulfill({status:404});}
  });
  return {page,errors};
}
async function go(page,path){
  await page.goto('https://fixture.test'+path,{waitUntil:'commit'});
}
async function slide(page,id,value){
  await page.locator(id).evaluate((input,value)=>{input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));},value);
}
async function branch(page,name){
  await page.locator('#forge-reveal-response select').selectOption(name);
}
function shown(page){
  return page.locator('#forge-reveal-response .response-current').getAttribute('d');
}
async function visibleValue(page,key,setting){
  await page.locator(`#forge-reveal-response input[name="${key}"][aria-valuetext="${setting} out of 10"]`).waitFor();
}
async function setChapter(page,progress){
  await page.evaluate(p=>{
    const section=document.querySelector('#signal-forge');
    scrollTo(0,section.getBoundingClientRect().top+scrollY+(section.offsetHeight-innerHeight)*p);
  },progress);
  await page.locator(`#signal-forge[data-stage="${Math.floor(progress*4)}"]`).waitFor();
}
try {
  const desktop=await fixture(), page=desktop.page;
  await go(page,'/#signal-forge');
  await page.locator('#signal-forge.has-live-analysis').waitFor();
  // The range controls stay outside the keyboard order until the final chapter.
  await setChapter(page,.31);
  assert.equal(await page.locator('#forge-reveal-response').evaluate(e=>e.inert),true);
  await setChapter(page,.80);
  await page.locator('#home-volume').waitFor();
  const starting=await shown(page);
  const scroll=await page.evaluate(()=>scrollY);
  await page.locator('#home-volume').focus();
  await page.keyboard.press('Home');
  await visibleValue(page,'volume',0);
  await page.getByText('Volume 0 · muted.',{exact:false}).waitFor();
  const muted=await shown(page);
  assert.notEqual(muted,starting);
  assert.equal(new Set(muted.split(/[ML]/).filter(Boolean).map(pair=>pair.trim().split(' ')[1])).size,1);
  await slide(page,'#home-volume',4);
  await visibleValue(page,'volume',4);
  const middle=await shown(page);
  await slide(page,'#home-tone',6);
  await visibleValue(page,'tone',6);
  assert.notEqual(await shown(page),middle);
  assert.equal(await page.locator('#forge-reveal-circuit [data-component="masterVolume"] .pot-setting').getAttribute('data-position'),'4');
  assert.equal(await page.locator('#forge-reveal-circuit [data-component="neckTone"] .pot-setting').getAttribute('data-position'),'6');
  const comparison=page.getByRole('checkbox',{name:'Compare without treble bleed'});
  assert(await comparison.isDisabled());
  await branch(page,'prs');
  await page.locator('#forge-reveal-circuit [data-component="masterBleedCap"]').waitFor();
  await comparison.check();
  const reference=page.locator('#forge-reveal-response .response-reference');
  await reference.waitFor();
  const noBleed=await reference.getAttribute('d');
  assert.notEqual(await shown(page),noBleed);
  await branch(page,'cap');
  await page.locator('#forge-reveal-circuit text.part-value').filter({hasText:'1nF'}).waitFor();
  assert.equal(await reference.getAttribute('d'),noBleed);
  await branch(page,'duncan');
  await page.locator('#forge-reveal-circuit [data-component="masterBleedResistor"]').waitFor();
  assert.equal(await reference.getAttribute('d'),noBleed);
  const duncan=await shown(page);
  await branch(page,'premium');
  await page.locator('#forge-reveal-circuit [data-component="masterBleedCap"] .cap-body').waitFor();
  assert.equal(await shown(page),duncan);
  const shared=await page.getByRole('link',{name:'Explore Signal Forge'}).getAttribute('href');
  assert(shared.startsWith('/circuit-forge/?sf=')&&shared.includes('mode=signal'));
  assert(Math.abs(await page.evaluate(()=>scrollY)-scroll)<3);
  assert.equal(await page.locator('#signal-forge').getAttribute('data-stage'),'3');
  const bounds=await page.locator('.forge-reveal-response button[type="reset"]').boundingBox();
  const bottom=await page.locator('.forge-reveal-bottom').boundingBox();
  assert(bounds.y+bounds.height<=bottom.y+2);
  if(shots)await page.screenshot({path:shots+'/desktop-analysis.jpg',type:'jpeg',quality:83});
  console.log('Desktop chapters, keyboard and electrical comparisons passed.');
  await page.getByRole('button',{name:'Reset circuit'}).click();
  await visibleValue(page,'volume',10);
  await visibleValue(page,'tone',10);
  assert.equal(await page.locator('.home-bleed select').inputValue(),'none');
  assert.equal(await comparison.isChecked(),false);
  await reference.waitFor({state:'hidden'});
  assert.equal(await shown(page),starting);
  await page.locator('#forge-reveal-circuit [data-component="masterBleedCap"]').waitFor({state:'detached'});
  assert.deepEqual(desktop.errors,[]);
  await page.close();

  for(const dims of [{width:768,height:900},{width:390,height:844,touch:true},{width:320,height:700,touch:true}]){
    const {page,errors}=await fixture({...dims,reducedMotion:'reduce'});
    await go(page,'/#signal-forge');
    await page.locator('#home-volume').scrollIntoViewIfNeeded();
    const size=await page.evaluate(()=>({doc:document.documentElement.scrollWidth,screen:window.innerWidth,animated:document.querySelector('#signal-forge').classList.contains('is-animated')}));
    assert(size.doc<=size.screen+2);
    assert.equal(size.animated,false);
    if(dims.touch){
      const bar=await page.locator('#home-volume').boundingBox();
      await page.touchscreen.tap(bar.x+bar.width*.25,bar.y+bar.height*.5);
      await page.waitForFunction(()=>Number(document.querySelector('#home-volume').value)<9);
    }
    await branch(page,'cap');
    await page.locator('#forge-reveal-circuit [data-component="masterBleedCap"]').waitFor();
    if(shots&&dims.width===390)await page.locator('.forge-reveal-visual').screenshot({path:shots+'/mobile-analysis.jpg',type:'jpeg',quality:83});
    assert.deepEqual(errors,[]);
    await page.close();
  }

  console.log('Tablet, mobile and touch passed.');
  const full=await fixture({reducedMotion:'reduce'});
  await go(full.page,shared);
  await full.page.locator('#forge-response-volume').waitFor();
  await full.page.waitForFunction(()=>document.querySelector('#forge-response-volume').value==='4'&&document.querySelector('#forge-response-tone').value==='6');
  const fullPath=await full.page.locator('#forge-response-graph .response-current').getAttribute('d');
  await slide(full.page,'#forge-response-volume',2);
  await full.page.waitForFunction(d=>document.querySelector('#forge-response-graph .response-current')?.getAttribute('d')!==d,fullPath);
  assert.equal(await full.page.locator('#forge-response-volume').inputValue(),'2');
  assert.equal(await full.page.locator('#forge-diagram [data-component="masterVolume"] .pot-setting').getAttribute('data-position'),'2');
  assert.equal(await full.page.locator('#forge-kit').isHidden(),true);
  console.log('Full Forge handoff passed.');
  assert.deepEqual(full.errors,[]);
  await full.page.close();

  const ph=await fixture({reducedMotion:'reduce'});
  await go(ph.page,'/#ph-revelation');
  await ph.page.waitForFunction(()=>Number(document.querySelector('#ph-world')?.dataset.frame)>0);
  await ph.page.evaluate(()=>{
    const h=document.querySelector('#ph-home'),header=document.querySelector('.site-header').getBoundingClientRect().height;
    scrollTo(0,h.getBoundingClientRect().top+scrollY-header+.94*(h.offsetHeight-h.querySelector('.ph-viewport').offsetHeight));
  });
  await ph.page.waitForFunction(()=>Number(document.querySelector('#ph-world')?.dataset.progress)>.88);
  const canvas=ph.page.locator('#ph-world');
  const proof=await canvas.evaluate(c=>({stamps:c.dataset.ctsStamps,leads:c.dataset.leadPairs,grounds:JSON.parse(c.dataset.connections)}));
  assert.equal(proof.stamps,'4');
  assert.equal(proof.leads,'true');
  assert.deepEqual(proof.grounds.filter(x=>x.joint).map(x=>[x.from,x.to]),[['pot1:lug1-ground','pot1:case'],['pot3:lug1-ground','pot3:case']]);
  if(shots)await ph.page.screenshot({path:shots+'/grounded-revelation.jpg',type:'jpeg',quality:89});
  assert.deepEqual(ph.errors,[]);
  await ph.page.close();

  const arch=await fixture({reducedMotion:'reduce'});
  await go(arch.page,'/les-paul-kits/#live-preview');
  for(const [mode,view] of [['3d','harness'],['installed','installed'],['xray','xray']]){
    await arch.page.locator(`[data-architect-mode="${mode}"]`).click();
    await arch.page.locator(`.architect-stage canvas[data-view="${view}"][data-rendered="true"]`).waitFor();
    assert.equal(await arch.page.locator('.architect-stage canvas').getAttribute('data-pot-asset'),'SV-001');
    const data=JSON.parse(await arch.page.locator('.architect-stage canvas').getAttribute('data-connections'));
    assert(data.groundEdges.some(e=>e.from==='neckTone.lug2'&&e.to==='neckTone.case'));
  }
  assert.deepEqual(arch.errors,[]);
  await arch.page.close();
  console.log('Rendered desktop, tablet and touch controls, keyboard mute, comparison/reset, dynamic diagram, Forge transfer, home ground/stamps and all ARCHITECT modes.');
}finally{await browser.close();}
