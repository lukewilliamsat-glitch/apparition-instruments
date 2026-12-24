const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'), {resolve}=require('node:path');
const {setup,origin}=require('../forge2/kit-test.cjs');
const load=path=>import(pathToFileURL(resolve('static',path)).href);
async function unit(){
  const {makeCircuit,layoutInfo}=await load('wiring-generator/model.mjs');
  const {workshopGuide}=await load('wiring-generator/build-guide.mjs');
  const {toneSplitModifier}=await load('electronics/switching/devices.mjs');
  const {planBuild,restorePlan,markTask,sessionKey,benchKey}=await load('wiring-generator/bench-plan.mjs');
  assert.equal(benchKey(makeCircuit({switching:[toneSplitModifier('bridge','up')]})),
    benchKey(makeCircuit({switching:[toneSplitModifier('bridge','down')]})));
  const all=Object.keys(layoutInfo).flatMap(guitar=>[{guitar},{guitar,bleed:'duncan',shielding:'no'}]);
  all.push({guitar:'les-paul',switching:[toneSplitModifier('neck'),toneSplitModifier('bridge')]});
  const savedKeys=new Set();
  let options=0;
  for(const config of all) {
    const c=makeCircuit(config),g=workshopGuide(c),snapshot=JSON.stringify(c);
    assert(!savedKeys.has(benchKey(c)));savedKeys.add(benchKey(c));
    const kit=planBuild(c,g,'kit');
    assert.deepEqual(kit.stages.map(s=>s.id),['prepare','install','ground','switch','selector','output','fit','pickups','meter','final']);
    const rows=kit.entries.map(e=>e.row).filter(Boolean);
    assert(!rows.some(r=>/cap|bleed|resistor/i.test(r.from+' '+r.to)));
    assert(rows.find(r=>r.id==='bridgeEarth'));
    assert(rows.find(r=>r.id==='jackSignal'));
    for(const r of g.connections) {
      if([r.from,r.to].some(x=>/^(.*Pickup|bridgeGround|shielding|selector|jack)\./.test(x)))
        assert(rows.includes(r),'Dropped external lead '+r.id);
    }
    assert.equal(new Set(kit.entries.map(e=>e.id)).size,kit.entries.length);
    for(const route of ['check','scratch']){
      const other=planBuild(c,g,route);
      assert.deepEqual(other.entries.map(e=>e.row?.id).filter(Boolean).sort(),g.connections.map(r=>r.id).sort());
      assert.equal(other.stages.some(s=>s.verify),route==='check');
      assert.notEqual(sessionKey(c,route),sessionKey(c,'kit'));
    }
    for(let i=0;i<16;i++){
      const prefs={switchFitted:!!(i&1),switchWired:!!(i&2),jackWired:!!(i&4),pickupsFitted:!!(i&8)};
      const p=planBuild(c,g,'kit',prefs);
      assert.equal(p.stages.length,10-Number(prefs.switchFitted)-Number(prefs.pickupsFitted));
      assert.equal(p.stages.find(s=>s.id==='selector').verify,prefs.switchWired);
      assert.equal(p.stages.find(s=>s.id==='output').verify,prefs.jackWired);
      const s=restorePlan(p);
      markTask(p,s,'later');markTask(p,s,'jump','@final');markTask(p,s,'done');
      assert(!s.finished);assert.deepEqual(s.later,['@prepare']);
      markTask(p,s,'jump','@prepare');
      for(let q of p.entries){assert.equal(s.current,q.id);markTask(p,s,'done');}
      assert(s.finished);assert(restorePlan(p,s).finished);
      if(i)assert(!restorePlan(kit,s).finished);
      markTask(p,s,'toggle','@prepare');assert(!s.finished);assert(!s.done.includes('@final'));
      assert.throws(()=>markTask(p,s,'jump','bogus'));
      assert.deepEqual(restorePlan(p,{...s,done:['@prepare','@prepare','bogus'],current:'evil'}).done,['@prepare']);
      options++;
    }
    assert.equal(JSON.stringify(c),snapshot);
  }
  console.log('Guide passed',all.length,'circuits and',options,'installation setups with route, hardware and storage isolation.');
}
async function browser(b,width){
  const c=await b.newContext({viewport:{width,height:width>1000?1030:860},reducedMotion:'reduce'});
  if(width===320)await c.addInitScript(()=>{
    const orig=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:orig.call(this,type,...args)};
    Storage.prototype.setItem=function(){throw Error('Storage disabled')};
  });
  const errors=await setup(c),p=await c.newPage(), $=s=>p.locator(s),root=$('#guided-build');
  p.setDefaultTimeout(13000);
  p.on('pageerror',e=>errors.push(e.stack));
  p.on('console',e=>{if(e.type()==='error'||e.type()==='warning')console.log(e.text().slice(0,250))});
  const shot=name=>$('.guided-workshop').screenshot({path:'qa-guide/'+width+'-'+name+'.png',timeout:30000});
  const click=name=>root.getByRole('button',{name,exact:true}).click();
  const checkpoint=()=>root.getAttribute('data-checkpoint');
  const noOverflow=async()=>assert.deepEqual(await root.evaluate(el=>[el.scrollWidth<=el.clientWidth+1,document.documentElement.scrollWidth<=innerWidth+1]),[true,true]);
  const select=stage=>root.locator('select').selectOption(stage);
  const next=()=>root.locator('[data-next]').click();
  const models=async ids=>{
    await p.waitForFunction(ids=>{const c=document.querySelector('#guided-build canvas');return c?.dataset.models===ids&&c.dataset.drawn;},ids,{timeout:28000});
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  };
  try{
    await p.goto(origin+'/wiring-generator/?build=guided');
    await root.locator('[data-route=kit]').waitFor();await noOverflow();await shot('entry');
    const cards=await root.locator('.gb-choice').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).backgroundColor));
    assert.equal(cards.length,2);assert.deepEqual(cards,['rgb(16, 17, 14)','rgb(16, 17, 14)']);
    await root.locator('[data-route=kit]').click();
    assert.match(await root.innerText(),/10 steps/);
    await root.locator('[name=switchFitted]').check();await root.locator('[name=pickupsFitted]').check();
    assert.match(await root.innerText(),/8 steps/);
    await root.locator('[name=switchFitted]').uncheck();await root.locator('[name=pickupsFitted]').uncheck();
    await root.locator('[data-begin]').click();
    assert.equal(await checkpoint(),'@prepare');await next();
    assert.equal(await checkpoint(),'@install');await noOverflow();
    if(width===1440){
      await click('Inspect in 3D');await models('harness');await shot('harness');
      await root.locator('[data-orbit=left]').click();await root.locator('[data-orbit=in]').click();
    }
    await next();assert.equal(await checkpoint(),'bridgeEarth');
    assert(await $('#generator-mount [data-wire=bridgeEarth][data-build-focus=active]').count());
    if(width===320){
      await click('Inspect in 3D');await root.getByText(/3D unavailable/).waitFor();
      assert.match(await root.innerText(),/storage unavailable/);
    }
    if(width===1440){
      await models('ground 1');
      await select('switch');await models('12');
      await select('output');await models('12 13');
      await select('pickups');await models('20 1');await shot('pickup');
      await click('2D detail');
      await select('ground');
    }
    await click('Skip for now');await select('selector');
    assert.equal(await checkpoint(),'neckOutput');
    assert.equal(await root.locator('.gb-target').count(),2);
    await noOverflow();await shot('terminals');
    await click('View checklist');
    assert.doesNotMatch(await $('#build-guide-steps').innerText(),/TONE CAP|BLEED CAP|BLEED RESISTOR/i);
    await noOverflow();
    assert.equal(await $('#build-guide-steps h4').count(),10);
    await root.locator('[data-task=neckOutput] input').check();
    assert(await root.locator('[data-task=neckOutput] input').isChecked());
    await root.locator('[data-task=bridgeOutput] button').click();
    assert.equal(await checkpoint(),'bridgeOutput');
    if(width!==320) {
      await p.reload();await root.locator('[data-resume]').click();
      assert.equal(await checkpoint(),'bridgeOutput');
      assert.match(await $('#build-progress').innerText(),/1 skipped/);
    }
    await select('final');assert(await root.locator('[data-next]').isDisabled());
    await click('View checklist');
    await $('#build-guide-steps section').nth(4).screenshot({path:'qa-guide/'+width+'-checklist.png'});
    await p.evaluate(()=>window.print=()=>{window.__print=document.querySelector('#gb-print-sheet').textContent;window.dispatchEvent(new Event('afterprint'));});
    await click('Print checklist');assert.match(await p.evaluate(()=>window.__print),/Test continuity/);
    await click('Reset progress');await click('Clear checks');assert.equal(await checkpoint(),'@prepare');
    await click('Change route');await root.locator('[data-route=scratch]').click();
    await click('View checklist');assert.match(await $('#build-guide-steps').innerText(),/TONE CAP/i);
    await click('Change route');await root.locator('[data-route=check]').click();
    await next();assert.match(await root.innerText(),/Trace this connection/);
    await noOverflow();
    assert.deepEqual(errors,[]);
    console.log('Guide passed at',width);
  }catch(e){
    console.log(errors,await root.innerText({timeout:1000}).catch(()=>''),await $('#generator-status').textContent({timeout:1000}).catch(()=>''));
    await p.screenshot({path:'qa-guide/'+width+'-fail.png'});throw e;
  }finally{await c.close();}
}
(async()=>{
  await unit();
  if(process.argv.includes('--unit'))return;
  const b=await require('playwright').chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader']});
  try{for(const width of [1440,390,320])try{await browser(b,width);}catch(err){console.error(err);process.exitCode=1;}}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
