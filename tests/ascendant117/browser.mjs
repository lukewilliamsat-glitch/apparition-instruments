import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';

const root=resolve(process.argv[2]),report=process.argv[3]||null;
const baseline=process.env.ASCENDANT_BASELINE;
const contentTypes={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.glb':'model/gltf-binary','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.json':'application/json'};
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});

async function setup(source,{noWebGL=false}={}){
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  if(noWebGL)await page.addInitScript(()=>{const previous=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(id,...args){return id.startsWith('webgl')?null:previous.call(this,id,...args);};});
  await page.addInitScript(()=>{window.apparitionStoreState={state:'OPEN'};});
  page.setDefaultTimeout(60000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',message=>{if(message.type()==='error'&&message.text().includes('Shader Error'))errors.push(message.text());});
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.pathname.endsWith('/rpc/specimen115b_public'))return route.fulfill({json:{schema:1,assignments:[],managedProducts:[]}});
    if(url.hostname!=='fixture.test')return route.fulfill({status:200,json:[]});
    let path=resolve(source,'.'+url.pathname);
    if(path!==source&&!path.startsWith(source+'/'))return route.abort();
    try{
      if((await stat(path)).isDirectory())path+='/index.html';
      let body=await readFile(path);
      if(path.endsWith('/admin/component-repository.mjs')){
        body=body.toString().replace("if(typeof window==='undefined'){","if(true){").replace('return createLocalComponentRepository(storage);',`
        const repo=createLocalComponentRepository(storage);
        return {...repo,list:async()=>(await repo.list()).map(row=>row.id==='pot-short-alpha-a'?
         {...row,stock:10,active:true,inKits:true,kitPrice:0}:row.id==='cde-047'?{...row,stock:10}:row)};
        `);
      }
      if(path.endsWith('/admin/assembly-repository.mjs')){
        body=body.toString().replace("if(typeof window==='undefined'){","if(true){").replace('return createLocalAssemblyRepository(storage);',`
        const repo=createLocalAssemblyRepository(storage);
        return {...repo,list:async()=>(await repo.list()).map(row=>{
          if(row.id!=='kit-les-paul')return row;
          row.kitDefinition.permittedComponentIds.push('pot-short-alpha-a');
          const make=row.kitDefinition.builderOptions.find(group=>group.key==='pots');
          make.values.find(option=>option.key==='Alpha').enabled=true;
          return row;
        })};
        `);
      }
      return route.fulfill({body,contentType:contentTypes[extname(path)]||'application/octet-stream'});
    }catch{return route.fulfill({status:404});}
  });
  return {page,errors};
}

async function viewHome(page,p){
  await page.evaluate(progress=>{
    const h=document.querySelector('#ph-home'),header=document.querySelector('.site-header').getBoundingClientRect().height;
    scrollTo({top:h.getBoundingClientRect().top+scrollY-header+progress*(h.offsetHeight-h.querySelector('.ph-viewport').offsetHeight),behavior:'instant'});
  },p);
  await page.waitForFunction(p=>Math.abs(Number(document.querySelector('#ph-world')?.dataset.progress)-p)<.035,p,{timeout:35000});
}

async function testHome(source,revision){
  const {page,errors}=await setup(source);
  await page.goto('http://fixture.test/');
  await page.waitForFunction(()=>Number(document.querySelector('#ph-world')?.dataset.frame)>0,null,{timeout:45000});
  for(const [stage,p] of [['void',.08],['assembly',.64],['revelation',.94]]){
    await viewHome(page,p);
    const live=await page.locator('#ph-world').evaluate(c=>({stamps:c.dataset.ctsStamps,leadPairs:c.dataset.leadPairs,progress:c.dataset.progress}));
    if(revision==='117')assert.deepEqual([live.stamps,live.leadPairs],['4','true']);
    if(report){
      const stageClip=await page.locator('#ph-world').boundingBox();
      await page.screenshot({path:report+'/'+revision+'-'+stage+'.jpg',type:'jpeg',quality:88,clip:{
        x:Math.max(0,stageClip.x),y:Math.max(0,stageClip.y),width:Math.min(stageClip.width,1440),height:Math.min(stageClip.height,800)
      }});
    }
  }
  if(revision==='117'){
    for(const width of [1440,768,360,320]){
      await page.setViewportSize({width,height:820});
      await page.locator('.guitar-teaser h2').scrollIntoViewIfNeeded();
      const lines=await page.locator('.guitar-teaser h2').evaluate(h=>{
        const r=new Range();r.setStart(h.firstChild,0);r.setEnd(h.firstChild,'Something'.length);
        return {count:r.getClientRects().length,overflow:h.scrollWidth>h.clientWidth,text:h.textContent};
      });
      assert.deepEqual(lines,{count:1,overflow:false,text:'Something else is taking shape.'});
    }
  }
  assert.deepEqual(errors,[]);
  await page.close();
}

async function waitCanvas(page,property,value){
  await page.waitForFunction(([prop,value])=>document.querySelector('.architect-stage canvas')?.dataset[prop]===value,[property,value],{timeout:30000});
}
async function choose(page,name,value){
  const field=page.locator(`#kit-options select[name="${name}"]`);
  if(await field.count()){
    await field.selectOption(value);
    return;
  }
  await page.locator(`#kit-options input[name="${name}"][value="${value}"]`).evaluate(input=>input.click());
}

try{
  if(baseline)await testHome(resolve(baseline),'116a');
  await testHome(root,'117');
  const {page,errors}=await setup(root);
  await page.goto('http://fixture.test/les-paul-kits/');
  await page.locator('[data-architect-mode="3d"]').waitFor({timeout:25000});
  async function pickMode(name){await page.locator('[data-architect-mode="'+name+'"]').click();}
  const form=(target=page)=>target.locator('#kit-options').evaluate(f=>Object.fromEntries(new FormData(f)));
  const price=(target=page)=>target.locator('#kit-price').textContent();
  const initial=await form(),initialPrice=await price();
  await pickMode('3d');
  await waitCanvas(page,'rendered','true');
  for(const [control,mode] of [['installed','installed'],['xray','xray'],['3d','harness'],['both','harness']]){
    await pickMode(control);
    await waitCanvas(page,'view',mode);
    assert.deepEqual(await form(),initial);
    assert.equal(await price(),initialPrice);
  }
  await choose(page,'wiring','modern');await waitCanvas(page,'wiring','modern');
  await choose(page,'pots','Alpha');await waitCanvas(page,'potAsset','SV-007');
  await pickMode('xray');
  await page.getByLabel('Inspect component').selectOption('pot0');
  await waitCanvas(page,'focus','pot0');
  await page.getByText('Adjusts the neck pickup output.').waitFor();
  const unavailable=page.locator('#kit-options select').filter({has:page.locator('option:disabled',{hasText:'push/pull'})});
  assert.equal(await unavailable.count(),2);
  assert.equal(await unavailable.locator('option:disabled').filter({hasText:'push/pull'}).count(),4);
  for(const upgrade of await unavailable.all())assert(await upgrade.isDisabled());
  await page.getByLabel('Inspect component').selectOption('cap0');
  await waitCanvas(page,'focus','cap0');
  assert.match(await page.locator('.architect-products').textContent(),/tone circuit/);
  assert.match(await page.locator('.architect-caption').textContent(),/Illustrative Les Paul-style cavity/);
  if(report)await page.locator('.architect-panel').screenshot({path:report+'/117-xray.jpg',type:'jpeg',quality:88});
  await page.getByLabel('Inspect component').selectOption('all');
  await pickMode('installed');
  if(report)await page.locator('.architect-panel').screenshot({path:report+'/117-installed.jpg',type:'jpeg',quality:88});
  await choose(page,'wiring','60s');await waitCanvas(page,'wiring','60s');
  await choose(page,'wiring','50s');await waitCanvas(page,'wiring','50s');
  await page.setViewportSize({width:390,height:844});
  await pickMode('xray');await waitCanvas(page,'view','xray');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);
  const config=await form(), configuredPrice=await price();
  const shared=await page.evaluate(async state=>{
    const kit=await import('/les-paul-kits/config.mjs?build=afbac1358e782b588d222960eebb03f170a026bb');
    return kit.builderURL(state);
  },config);
  assert.deepEqual(errors,[]);
  await page.close();
  const restored=await setup(root);
  await restored.page.goto(new URL(shared,'http://fixture.test').href,{waitUntil:'commit'});
  await restored.page.locator('[data-architect-mode="3d"]').waitFor();
  assert.deepEqual(await form(restored.page),config);
  assert.equal(await price(restored.page),configuredPrice);
  const assertion=await restored.page.evaluate(async state=>{
    const {resolveLesPaulKit}=await import('/les-paul-kits/config.mjs?build=afbac1358e782b588d222960eebb03f170a026bb');
    const selection=resolveLesPaulKit(state);
    return {components:selection.components.map(item=>item.componentId),priced:Number.isSafeInteger(selection.pricing.total),status:selection.availability.status};
  },config);
  assert(assertion.priced&&assertion.components.includes('pot-short-alpha-a'));
  assert.deepEqual(restored.errors,[]);
  await restored.page.close();

  const fallback=await setup(root,{noWebGL:true});
  await fallback.page.goto('http://fixture.test/les-paul-kits/');
  await fallback.page.locator('[data-architect-mode="installed"]').click();
  await fallback.page.getByText('3D is unavailable on this device. Continue with the 2D diagram.').waitFor({timeout:25000});
  assert.equal(await fallback.page.locator('#live-diagram').isVisible(),true);
  assert.equal(await fallback.page.locator('#kit-options').isVisible(),true);
  console.log('Rendered desktop and mobile, installed and X-ray, kit state and price, part inspection, safe 2D fallback, 3 homepage stages and heading wrap.');
}finally{await browser.close();}
