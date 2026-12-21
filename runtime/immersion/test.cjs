const {chromium}=require('playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const path=require('node:path'),zlib=require('node:zlib');
const url='https://fixture.test/interactive-tools/';
const list=root=>[...fs.readFileSync(root+'/interactive-tools/index.html','utf8').matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(m=>m[1].replaceAll('&amp;','&'));
const original=list('before'),after=list('static');
for(const a of original)assert(after.filter(x=>x===a).length>=original.filter(x=>x===a).length);
assert.deepEqual([...new Set(original)].sort(),[...new Set(after)].sort());
assert.equal(original.length,42);
const bytes=name=>zlib.gzipSync(fs.readFileSync('static/visual/immersion/'+name)).length;
const dir='static/visual/immersion/';
const chunks=Object.keys(require('./paths.json')).map(f=>path.basename(f));
const initial=bytes('gallery.mjs')+chunks.filter(n=>n.startsWith('chunk-')).reduce((a,n)=>a+bytes(n),0);
const decode=bytes(chunks.find(n=>n.startsWith('specimens-')));
assert(bytes(chunks.find(n=>n.startsWith('harness-')))<6000);
assert(fs.statSync(dir+'sv-012.glb').size<380000);
// Only the owner-cleared, self-contained web copy belongs in this release.
const jack=fs.readFileSync(dir+'sv-013.glb');
assert(jack.length<100000&&jack.readUInt32LE(8)===jack.length);
const gltf=JSON.parse(jack.subarray(20,20+jack.readUInt32LE(12)).toString());
assert(gltf.extensionsRequired.includes('EXT_meshopt_compression'));
assert(!/"(?:uri|extras)"\s*:/.test(JSON.stringify(gltf)));
assert.equal(gltf.meshes.length,7);
const parts=gltf.nodes.filter(node=>node.mesh!==undefined);
const count=node=>gltf.accessors[gltf.meshes[node.mesh].primitives[0].indices].count;
assert.equal(parts.length,9);
const triangles=parts.reduce((n,node)=>n+count(node)/3,0);
assert(triangles<=22000);
console.log('SV-013',jack.length,'bytes,',triangles,'triangles across',parts.length,'parts');
assert(initial<190000&&bytes('workshop.mjs')<22000&&decode<26000);
console.log('Initial gallery gzip',initial,'deferred loader gzip',decode);
const models=['/assets/phantasm-home109/sv-001.glb','/assets/phantasm-home109/sv-002.glb',
 '/visual/immersion/sv-012.glb','/assets/bleed115d/sv-004.glb','/visual/immersion/sv-013.glb'];
const countModels=req=>req.filter(x=>x.endsWith('.glb')).sort();
fs.mkdirSync('review',{recursive:true});
const ok=[];
(async()=>{
 const {forgeCircuit}=await import('../../static/circuit-forge/model.mjs');
 const {forgeResponse}=await import('../../static/circuit-forge/response.mjs');
 const {inspectResponse}=await import('../../static/electronics/response/analysis.mjs');
 const {captureCircuitState,circuitStateURL}=await import('../../static/electronics/state/circuit-state.mjs');
 const b=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const bad=[];
 try{
 await require('./geometry.cjs')(b);
 for(const [width,mode,ratio=1] of [[1440,'motion'],[390,'motion',2],[320,'motion'],[820,'motion'],[1280,'motion'],[1280,'reduce'],[390,'no-gl'],[375,'save-data'],[820,'module-error'],[390,'no-script'],[390,'model-error'],[1280,'slow-model'],[390,'toggle-error'],[390,'jack-error'],[390,'resistor-error'],[390,'capacitor-error']]){
  const tag=width+'-'+mode,height=width<600?844:920;
  const p=await b.newPage({viewport:{width,height},deviceScaleFactor:ratio,isMobile:width<600,hasTouch:width<600,
   reducedMotion:mode==='reduce'?'reduce':'no-preference',javaScriptEnabled:mode!=='no-script'});
  p.setDefaultTimeout(25000);
  const requests=[],errors=[];
  let unblock;
  const blocked=new Promise(r=>unblock=r);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(/INVALID_OPERATION|shader error|not compiled/i.test(m.text()))errors.push(m.text())});
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());requests.push(u.pathname);
   // Same seeded catalogue adapter as Reforged for the destination tools.
   // This route exists only inside the isolated browser fixture.
   if(u.hostname==='fixture.test'&&['/admin/assembly-repository.mjs','/admin/component-repository.mjs'].includes(u.pathname)){
    const fixture=fs.readFileSync('static'+u.pathname,'utf8').replace("typeof window==='undefined'","true");
    return r.fulfill({body:fixture,contentType:'application/javascript'});
   }
   if(u.hostname!=='fixture.test')return r.fulfill({json:[],headers:{'access-control-allow-origin':'*'}});
   const f='static'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   const missing={'model-error':0,'capacitor-error':1,'toggle-error':2,'resistor-error':3,'jack-error':4}[mode];
   if(u.pathname===models[missing])return r.fulfill({status:404,body:''});
   if(mode==='slow-model'&&u.pathname===models[0])return blocked.then(()=>r.fulfill({path:f}));
   if(mode==='module-error'&&f.endsWith('/gallery.mjs'))return r.abort();
   if(path.resolve(f).startsWith(path.resolve('static')+path.sep)&&fs.existsSync(f))
    return r.fulfill({path:f,contentType:f.endsWith('.mjs')?'application/javascript':undefined});
   return r.fulfill({status:404,body:''});
  });
  try{
   await p.addInitScript(mode=>{
    if(mode==='save-data')Object.defineProperty(navigator,'connection',{value:{saveData:true}});
    const get=HTMLCanvasElement.prototype.getContext;
    window.renderers=new Set();window.clouds=0;window.cts=0;window.cde=0;window.resistors=0;window.toggles=0;window.jacks=0;
    HTMLCanvasElement.prototype.getContext=function(id,...args){
     if(id==='webgl2'&&mode==='no-gl')return null;
     const ctx=get.call(this,id,...args);
     if(id==='webgl2'&&ctx)window.renderers.add(ctx);
     return ctx;
    };
    const gl=window.WebGL2RenderingContext?.prototype;
    if(gl){
     const triangles=gl.drawElements;
     gl.drawElements=function(type,n,...args){
      if(type===this.TRIANGLES){
       if(n===46413*3)window.cts++;
       if(n===61290*3)window.cde++;
       if(n===96*3)window.resistors++;
       if(n===4623*3)window.toggles++;
       if(n===4200*3)window.jacks++; // SV-013 barrel
      }
      return triangles.call(this,type,n,...args);
     };
     const draw=gl.drawArrays;
     gl.drawArrays=function(type,start,count){
      if(type===this.POINTS&&count>1000)window.clouds++;
      return draw.call(this,type,start,count);
     };
    }
   },mode);
   const shot=async(name,fullPage=false)=>p.screenshot({path:'review/'+name+'.jpg',quality:90,fullPage,scale:"css"});
   await p.goto(url);
   // Exercise the same gallery and lost-context assertions after first exploration.
   if(mode!=='no-script')await p.locator('main').dispatchEvent('pointermove');
   await p.evaluate(async()=>{await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('main img')].map(i=>{i.loading='eager';return i.decode()}))});
   const layout=await p.evaluate(()=>{
    const qs=s=>Array.from(document.querySelectorAll(s));
    const issues=[];
    for(const e of qs('main a, main h2, main figcaption, main button:not([hidden]), .im-plot')){
     const r=e.getBoundingClientRect();
     if(r.width&& (r.left<-.5||r.right>innerWidth+.5))issues.push(e.outerHTML.slice(0,45));
    }
    for(const el of qs('.im-section .im-wrap')){
     const a=el.firstElementChild.getBoundingClientRect(),c=el.lastElementChild.getBoundingClientRect();
     if(el.querySelector('figure')&&a.bottom>c.top+1&&a.right>c.left+1&&a.left<c.right-1)issues.push(el.parentElement.className);
    }
    const a=document.querySelector('.rf-copy').getBoundingClientRect(),b=document.querySelector('.rf-stage figure').getBoundingClientRect();
    if(a.bottom>b.top+1&&a.right>b.left+1)issues.push('hero');
    if(document.documentElement.scrollWidth!==innerWidth)issues.push('overflow');
    return issues;
   });
   assert.deepEqual(layout,[]);
   assert.equal(await p.locator('#tools a').count(),5);
   for(const address of await p.locator('main a').evaluateAll(els=>els.map(a=>a.href))){
    const u=new URL(address);assert(fs.existsSync('static'+u.pathname+'index.html'),u.pathname);
    if(['/circuit-forge/','/wiring-generator/','/treble-bleed-designer/'].includes(u.pathname))assert.equal(JSON.parse(u.searchParams.get('sf')).configuration.position,'neck');
   }
   const host=p.locator('[data-scene="0"]'),button=host.locator('button');
   const move=i=>p.evaluate(i=>document.querySelector('[data-scene="'+i+'"]').scrollIntoView({block:'center',behavior:'instant'}),i);
   const live=i=>p.waitForFunction(i=>document.querySelector('[data-scene="'+i+'"].is-live canvas')!==null,i);
   if(['toggle-error','jack-error','resistor-error','capacitor-error'].includes(mode)){
    await live(0);
    for(const i of [2,3,1]){
     await move(i);
     const plate=p.locator('[data-scene="'+i+'"]');
     if(mode==='capacitor-error'||(i===1&&['toggle-error','jack-error'].includes(mode))||(i===2&&mode==='resistor-error')){
      await plate.locator('button').waitFor({state:'hidden'});
      assert(await plate.locator('img').isVisible());
     }else await live(i);
     if(i===2)assert.deepEqual(countModels(requests),[models[1],models[3]].sort());
     if(i===3)assert(!requests.includes(models[2])&&!requests.includes(models[4]));
    }
    await move(0);await live(0);
    assert.deepEqual(countModels(requests),[...models].sort());
   }else if(mode==='model-error'||mode==='slow-model'){
    await live(0);
    await Promise.all([p.waitForRequest(r=>r.url().endsWith(models[0])),move(1)]);
    if(mode==='model-error')await p.locator('[data-scene="1"] button').waitFor({state:'hidden'});
    assert(await p.locator('[data-scene="1"] img').isVisible());
    await move(2);await live(2);
    if(mode==='slow-model'){
     unblock();await p.waitForTimeout(400);
     assert(await p.locator('[data-scene="2"].is-live canvas').count());
     await move(3);await live(3);
    }else{
     await move(3);await p.locator('[data-scene="3"] button').waitFor({state:'hidden'});
     assert(await p.locator('[data-scene="3"] img').isVisible());
    }
    await move(0);await live(0);
    assert.deepEqual(countModels(requests),[...models].sort());
   }else if(mode==='motion'){
    await p.waitForFunction(()=>window.clouds>=6&&document.querySelector('[data-scene="0"].is-live'));
    assert.deepEqual(countModels(requests),[]);
    assert(!requests.some(x=>x.includes('/specimens-')));
    await button.focus();await p.keyboard.press('Space');
    assert.equal(await button.getAttribute('aria-label'),'Play workshop motion');
    const snap=await p.evaluate(()=>window.clouds);await p.waitForTimeout(190);assert.equal(await p.evaluate(()=>window.clouds),snap);
    await button.evaluate(el=>el.blur());
    await shot(tag,true);
    await button.evaluate(el=>el.click());
    await p.waitForFunction(last=>window.clouds>last,snap);
    if(width===1440||width===390){
     if(width===1440){
      await p.mouse.move(1100,410);
      await p.emulateMedia({reducedMotion:'reduce'});await button.waitFor({state:'hidden'});
      await p.emulateMedia({reducedMotion:'no-preference'});await button.waitFor({state:'visible'});
      const lose=await p.locator('main canvas').evaluate(c=>{
       const ext=c.getContext('webgl2').getExtension('WEBGL_lose_context');
       if(!ext)return false;window.restore=()=>ext.restoreContext();ext.loseContext();return true;
      });
      assert(lose);await button.waitFor({state:'hidden'});await p.waitForTimeout(210);
      await p.evaluate(()=>window.restore());await button.waitFor({state:'visible'});
     }
     for(const i of [1,2,3,0]){
      const last=await p.evaluate(i=>{
       document.querySelector('[data-scene="'+i+'"]').scrollIntoView({block:'center',behavior:'instant'});return window.clouds
      },i);
      await p.waitForFunction(([last,i])=>window.clouds>last&&document.querySelector('[data-scene="'+i+'"].is-live canvas'),[last,i]);
      assert.deepEqual(await p.evaluate(()=>[window.renderers.size,document.querySelectorAll('.is-live').length,document.querySelectorAll('main canvas').length]),[1,1,1]);
      if(i===1){
       assert.deepEqual(countModels(requests),models.filter((_,i)=>i!==3).sort());
       assert(await p.evaluate(()=>window.cts>0&&window.cde>0&&window.toggles>0&&window.jacks>0));
      }
      if(i===2){
       assert.deepEqual(countModels(requests),[...models].sort());
       assert(await p.evaluate(()=>window.resistors>0));
      }
      if(i===3){
       const a=await p.evaluate(()=>[window.cts,window.cde]);
       await p.waitForFunction(a=>window.cts>=a[0]+4&&window.cde>=a[1]+2,a);
       assert.deepEqual(countModels(requests),[...models].sort());
      }
      if(i&&(width===1440||width===390)){
       await p.evaluate(()=>document.querySelector('.is-live button').click());
       await shot('plate-'+width+'-'+i);await p.evaluate(()=>document.querySelector('.is-live button').click());
      }
     }
     await p.evaluate(()=>document.querySelector('.rf-copy a[href="#tools"]').click());
     await p.waitForURL('**/#tools');
     await p.waitForFunction(()=>{
      const r=document.querySelector('#tools').getBoundingClientRect();
      const top=parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)||0;
      return Math.abs(r.top-top)<3&&r.bottom<=innerHeight;
     });
     await p.evaluate(()=>scrollTo({top:document.body.scrollHeight,behavior:'instant'}));
     // The footer can still leave a partial plate onscreen. Verify suspension at
     // the analysis chapter in a short viewport with no visible WebGL figures.
     await p.setViewportSize({width,height:325});
     await p.evaluate(()=>document.querySelector('.im-lab').scrollIntoView({block:'center',behavior:'instant'}));
     await p.waitForFunction(()=>!document.querySelector('.is-live'));
     const idle=await p.evaluate(()=>window.clouds);
     await p.waitForTimeout(225);assert.equal(await p.evaluate(()=>window.clouds),idle);
     await p.setViewportSize({width,height});
    }
    await p.emulateMedia({reducedMotion:'reduce'});await button.waitFor({state:'hidden'});
   }else{
    await p.waitForTimeout(320);
    assert.deepEqual(countModels(requests),[]);
    assert.equal(requests.includes('/visual/immersion/gallery.mjs'),mode==='module-error');
    assert.equal(await p.locator('[data-scene] img:visible').count(),4);
    assert.equal(await p.locator('.sp-pause:visible').count(),0);
    await shot(tag,true);
   }
   if(mode!=='no-script'){
    const controls=await p.evaluate(()=>{
     const states=[];
     for(const b of document.querySelectorAll('.im-stops button')){
      b.click();states.push([b.getAttribute('aria-pressed'),document.querySelector('.im-path p').textContent]);
     }
     return states;
    });
    assert.equal(new Set(controls.map(row=>row[1])).size,4);assert(controls.every(r=>r[0]==='true'));
    for(const view of ['switch','full','neck']){
     const choice=p.locator('button[data-zoom="'+view+'"]');
     await choice.evaluate(b=>b.click());assert.equal(await p.locator('.im-crop').getAttribute('data-view'),view);
     assert.equal(await choice.getAttribute('aria-pressed'),'true');
    }
    const rows=await p.evaluate(()=>{
     const input=document.querySelector('#im-volume'),rows=[];
     for(let i=2;i<=20;i++){input.value=i/2;input.dispatchEvent(new Event('input'));
      rows.push([Number(input.value),document.querySelector('#im-level span').textContent,document.querySelector('#im-analyse').getAttribute('href'),document.querySelector('.im-curve').getAttribute('d')]);
     }
     return rows;
    });
    for(const [v,db,address,line] of rows){
     const c=forgeCircuit({position:'neck'},{neck:{volume:v,tone:10},bridge:{volume:7,tone:10}}).circuit;
     const report=forgeResponse(c);
     assert.equal(inspectResponse(report,3000).current.toFixed(1),db.replace('−','-'));
     assert.equal(address,circuitStateURL('/circuit-forge/',captureCircuitState(c),{mode:'signal'}));
     assert.equal(line.split('L').length,report.points.length);
    }
    if(width===1280&&mode==='reduce'){
     await p.locator('#im-volume').focus();await p.keyboard.press('Home');await p.keyboard.press('ArrowRight');
     assert.equal(await p.locator('#im-volume').inputValue(),'1.5');
     await p.locator('#im-analyse').click();await p.waitForURL('**/circuit-forge/**');
     await p.waitForFunction(()=>document.querySelector('#forge-response-volume')?.value==='1.5');
     await p.locator('#forge-response-graph svg').first().waitFor({state:'visible'});
     await p.waitForFunction(()=>document.querySelector('#forge-response-summary')?.textContent.includes('Volume 1.5'));
    }
   }
   assert.deepEqual(errors,[]);
   ok.push(tag);console.log('PASS',tag);
  }catch(e){bad.push(tag+' '+e.stack.slice(0,640)+' '+errors.join(',').slice(0,300));console.error(bad.at(-1))}
  finally{await p.close()}
 }
 }finally{await b.close()}
 fs.writeFileSync('review/results.txt',[...ok,...bad].join('\n')+'\n');
 assert.equal(bad.length,0);assert.equal(ok.length,16);
})().catch(e=>{console.error(e);process.exitCode=1});
