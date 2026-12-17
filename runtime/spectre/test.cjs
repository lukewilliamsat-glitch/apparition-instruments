const {chromium}=require('playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const path=require('node:path'),zlib=require('node:zlib');
const url='https://fixture.test/interactive-tools/';
const links=p=>[...fs.readFileSync(p+'/interactive-tools/index.html','utf8').matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(m=>m[1].replaceAll('&amp;','&'));
const targets=links('static');
assert.deepEqual(targets,links('before'));
const bundle=zlib.gzipSync(fs.readFileSync('static/visual/spectre/stage.mjs'));
assert(bundle.length<175000);
assert(fs.statSync('static/visual/spectre/pickup.webp').size<220000);
console.log(targets.length,'links unchanged, stage gzip bytes',bundle.length);
fs.mkdirSync('review',{recursive:true});

(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const failures=[];
 try{
 for(const [width,mode,ratio=1] of [[1440,'motion'],[390,'motion',2],[320,'motion'],[820,'motion'],[1280,'motion'],[1280,'reduce'],[390,'no-gl'],[375,'save-data'],[820,'module-error']]){
  const height=width<=500?844:920;
  const p=await b.newPage({viewport:{width,height},deviceScaleFactor:ratio,isMobile:width<600,hasTouch:width<600,
    reducedMotion:mode==='reduce'?'reduce':'no-preference'});
  const tag=width+'-'+mode, requests=[];
  p.setDefaultTimeout(24000);
  p.on('pageerror',e=>failures.push(tag+' '+e.message));
  p.on('console',m=>{if(/INVALID_OPERATION|shader error|not compiled/i.test(m.text()))failures.push(tag+' '+m.text())});
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());requests.push(u.pathname);
   if(u.hostname!=='fixture.test')return r.fulfill({json:[],headers:{'access-control-allow-origin':'*'}});
   const f='static'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   if(mode==='module-error'&&f.endsWith('/stage.mjs'))return r.abort();
   if(path.resolve(f).startsWith(path.resolve('static')+path.sep)&&fs.existsSync(f))
    return r.fulfill({path:f,contentType:f.endsWith('.mjs')?'application/javascript':undefined});
   return r.fulfill({status:404,body:''});
  });
  try{
   await p.addInitScript(mode=>{
    if(mode==='save-data')Object.defineProperty(navigator,'connection',{value:{saveData:true}});
    if(mode==='no-gl'){
     const original=HTMLCanvasElement.prototype.getContext;
     HTMLCanvasElement.prototype.getContext=function(id,...args){return id==='webgl2'?null:original.call(this,id,...args)};
    }
    window.clouds=0;
    const proto=window.WebGL2RenderingContext?.prototype;
    if(proto){
     const base=proto.drawArrays;
     proto.drawArrays=function(type,start,count){
      if(type===this.POINTS&&count>1000)window.clouds++;
      return base.call(this,type,start,count);
     };
    }
   },mode);
   await p.goto(url);
   const host=p.locator('.spectre'),image=host.locator('img'),button=host.locator('button');
   await image.evaluate(i=>i.decode());
   assert.equal(await image.evaluate(i=>i.naturalWidth),1110);
   await p.evaluate(()=>document.fonts.ready);
   const hero=p.locator('.rf-stage');
   const info=await p.evaluate(()=>{
    const box=s=>document.querySelector(s).getBoundingClientRect();
    const copy=box('.rf-copy'),pic=box('.spectre'),caption=box('.spectre figcaption');
    return [document.documentElement.scrollWidth,copy.bottom<=pic.top+1||copy.right<=pic.left+1,caption.bottom<=box('.rf-stage').bottom];
   });
   assert.deepEqual(info,[width,true,true]);
   const toolLinks=await p.locator('main a').evaluateAll(els=>els.map(a=>a.href));
   assert(toolLinks.length>=11);
   for(const address of toolLinks){
    const u=new URL(address);assert(fs.existsSync('static'+u.pathname+'index.html'),u.pathname);
    if(['/circuit-forge/','/wiring-generator/','/treble-bleed-designer/'].includes(u.pathname))assert.equal(JSON.parse(u.searchParams.get('sf')).configuration.position,'neck');
   }
   if(mode==='motion'){
    await p.waitForFunction(()=>window.clouds>=6&&!!document.querySelector('.is-live'));
    assert(await button.isVisible());
    const bb=await button.boundingBox();assert(bb.x>=0&&bb.x+bb.width<=width);
    assert(await host.locator('canvas').evaluate(c=>c.width<=1730&&c.width>200));
    await button.focus();await p.keyboard.press('Space');
    assert.equal(await button.getAttribute('aria-label'),'Play animation');
    const snapshot=await p.evaluate(()=>window.clouds);
    await p.waitForTimeout(180);assert.equal(await p.evaluate(()=>window.clouds),snapshot);
    await button.evaluate(b=>b.blur());
    await p.screenshot({path:'review/'+tag+'.jpg',quality:93});
    await button.click();
    await p.waitForFunction(last=>window.clouds>last,snapshot);
    if(width===1440){
     await p.mouse.move(1200,312);
     await p.evaluate(()=>window.scrollTo({top:300,behavior:'instant'}));
     await p.waitForFunction(last=>window.clouds>last+24,snapshot);
     await p.emulateMedia({reducedMotion:'reduce'});
     await image.waitFor({state:'visible'});
     assert(await button.isHidden());
     await p.emulateMedia({reducedMotion:'no-preference'});
     await button.waitFor({state:'visible'});
     const lost=await host.locator('canvas').evaluate(c=>{
      const gl=c.getContext('webgl2'),ext=gl.getExtension('WEBGL_lose_context');
      if(!ext)return false;window.restore=()=>ext.restoreContext();ext.loseContext();return true;
     });
     if(lost){
      await image.waitFor({state:'visible'});await p.waitForTimeout(180);
      await p.evaluate(()=>window.restore());await button.waitFor({state:'visible'});
     }
    }
   }else{
    await p.waitForTimeout(300);assert(await image.isVisible());assert(await button.isHidden());
    assert.equal(requests.includes('/visual/spectre/stage.mjs'),mode==='module-error');
    await p.screenshot({path:'review/'+tag+'.jpg',quality:90});
   }
   await p.locator('.rf-copy a[href="#tools"]').click();
   await p.waitForURL('**/#tools');
   // Native smooth scroll duration varies with the viewport and renderer.
   // Require the active canvas or fallback poster to exit before measuring idle draws.
   await p.waitForFunction(selector=>document.querySelector(selector).getBoundingClientRect().bottom<0,
      mode==='motion'?'.spectre canvas':'.spectre img');
   await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
   assert.equal(await p.locator('#tools h2').innerText(),'Choose your next step.');
   assert.equal(await p.locator('.vc-cards a').count(),4);
   const after=await p.evaluate(()=>window.clouds);await p.waitForTimeout(240);
   await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
   assert.equal(await p.evaluate(()=>window.clouds),after);
   console.log('PASS',tag,await hero.getAttribute('class'));
  }catch(e){console.error(tag,e.message.slice(0,460));failures.push(tag+' '+e.stack)}
  finally{await p.close()}
 }
 }finally{await b.close()}
 fs.writeFileSync('review/results.txt',failures.length?failures.join('\n'):'All nine workshop cases passed.\n');
 assert.equal(failures.length,0,failures.join('\n'));
})().catch(e=>{console.error(e);process.exitCode=1});
