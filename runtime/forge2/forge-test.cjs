const {chromium}=require('playwright'), {setup,origin}=require('./kit-test.cjs');
const assert=require('node:assert/strict');
async function exercise(b,width){
 const c=await b.newContext({viewport:{width,height:width>900?990:850},reducedMotion:'reduce'});
 if(width===320)await c.addInitScript(()=>{
  const old=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(kind,...options){return kind==='webgl2'?null:old.call(this,kind,...options)};
 });
 const errors=await setup(c),p=await c.newPage(),$=s=>p.locator(s),shot=async(name,fullPage=false)=>p.screenshot({path:'qa-forge/'+width+'-'+name+'.jpg',quality:92,timeout:45000,fullPage});
 p.setDefaultTimeout(15000);
 p.on('pageerror',e=>errors.push(e.stack));p.on('console',m=>{if(m.type()==='warning')console.log(m.text().slice(0,280))});
 try{
 const instrument='#sf-instrument ',active=()=>$('.forge-app-shell').getAttribute('data-active-view');
 const sw=async name=>$('.forge-shell-views').getByRole('button',{name,exact:true}).click();
 const form=key=>$(instrument+'[data-field="'+key+'"]');
 const state=()=>JSON.parse(new URL(p.url()).searchParams.get('sf'));
 await p.goto(origin+'/circuit-forge/');await p.waitForSelector('#sf-instrument:visible');await p.evaluate(()=>document.fonts.ready);
 await shot('entry');await $('#sf-instrument').screenshot({path:'qa-forge/'+width+'-stage.png'});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 if(width===390){
  await $('[data-jump]').click();
  assert(await $('.sf-probe input').evaluate(e=>document.activeElement===e));
  await p.keyboard.press('ArrowRight');
  assert.match(await $('[data-jump] b').innerText(),/dB/);
 }
 await $('[data-pinpoint="neck"]').click();
 await $('[data-pin]').click();
 await $('[data-knob="neckVolume"]').fill('4.5');
 await $('[data-field="neckVolumeBleed"]').selectOption('duncan');
 await $('[data-field="bridgeVolumeBleed"]').selectOption('duncan');
 await $('[data-field="neckToneCap"]').selectOption('0.047');
 await $('#sf-instrument').screenshot({path:'qa-forge/'+width+'-compare.png'});
 assert.equal(state().configuration.position,'neck');
 assert.equal(state().controlPositions.neck.volume,4.5);
 assert.match(await $(instrument+'[data-gap]').innerText(),/dB/);
 const kit=new URL(await $(instrument+'[data-kit]').getAttribute('href'),origin);
 assert.equal(kit.pathname,'/les-paul-kits/');
 assert.equal(JSON.parse(kit.searchParams.get('ap')).electronics.controlPositions.neck.volume,4.5);
 const lesson=new URL(await $(instrument+'[data-study]').getAttribute('href'),origin);
 assert.equal(lesson.searchParams.get('cap'),'0.047');
 assert.equal(lesson.searchParams.get('volume'),'4.5');
 await $('[data-recall]').click();
 assert.equal(await $('[data-knob="neckVolume"]').inputValue(),'7');
 await $(instrument+'[data-undo]').click();
 assert.equal(await $('[data-knob="neckVolume"]').inputValue(),'4.5');
 await $(instrument+'[data-redo]').click();
 assert.equal(await $('[data-knob="neckVolume"]').inputValue(),'7');
 await $(instrument+'[data-wire-type="50s"]').click();
 assert.equal(state().configuration.wiring,'50s');
 await form('neckVolumeBleed').selectOption('cap');
 assert.equal(await $(instrument+'[data-kit]').isVisible(),false);
 assert.equal(await $(instrument+'[data-kit]').getAttribute('href'),null);
 await $('[data-recall]').click();
 await $(instrument+'[data-pin]').click();
 await sw('Circuit Lab');assert.equal(await active(),'circuit');
 await $('#forge-diagram svg').first().waitFor();
 await sw('Signal Lab');assert.equal(await active(),'signal');
 await sw('Build / Parts');assert.equal(await active(),'build');
 await sw('Save / Share');assert.equal(await active(),'local');
 await sw('Guitar');
 if(width===1440){
  await $('[data-turn]').click();
  await p.waitForFunction(()=>document.querySelector('[data-turn]').textContent==='Front view');
  await $('.sf-frame canvas').waitFor();
  await shot('inspection');assert(await $('.sf-frame canvas').isVisible());
  await $('[data-spin]').fill('60');
  await shot('turned');
  await $('[data-turn]').click();
 }
 if(width===320){
  await $('[data-turn]').click();await $('.sf-poster[src$="rear.webp"]').waitFor();
  assert(await $('.sf-poster').evaluate(async n=>{await n.decode();return n.complete&&n.naturalWidth>0;}));
  await $('[data-turn]').click();
 }
 if(width===390||width===1440){
  const knob=$('.sf-dial').filter({has:p.locator('[data-knob="neckVolume"]')}).locator('span');
  await knob.scrollIntoViewIfNeeded();
  const pos=await knob.boundingBox(),x=pos.x+pos.width/2,y=pos.y+pos.height/2;
  await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y+26,{steps:3});await p.mouse.up();
  await p.waitForURL(u=>JSON.parse(u.searchParams.get('sf')).controlPositions.neck.volume===5,{timeout:4500});
  assert.equal(state().controlPositions.neck.volume,5);
  await $(instrument+'[data-undo]').click();
  assert.equal(state().controlPositions.neck.volume,7);
  for(const ref of ['prs-hh','tele','strat','hss','hsh','hh','les-paul']){
   await $('.sf-title').click();await $('.sf-switch select').selectOption(ref);await $('[data-start]').click();
   assert.equal(state().instrument.reference,ref);
   await $(instrument+'[data-position="1"]').click();
   assert.equal(state().instrument.selector.selection,1);
   if(ref==='prs-hh')await shot('prs');
   if(ref!=='les-paul')assert.equal(await $('.sf-frame').isVisible(),false);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p.goto(lesson.href);
  await $('#tb-lesson').waitFor();
  assert.equal(await $('#tb-volume').inputValue(),'4.5');
  await $('#tb-forge').click();await $('#sf-instrument:visible').waitFor();
  assert.equal(state().configuration.neckCap,'0.047');
  assert.equal(await $('[data-knob="neckVolume"]').inputValue(),'4.5');
  for(const mode of ['physical','signal']){
   await p.goto(origin+'/circuit-forge/?mode='+mode);
   await p.waitForSelector('.forge-shell-views [aria-controls="sf-instrument"]:visible');
   assert.equal(await active(),mode==='physical'?'circuit':'signal');
  }
 }
 if(width===1024){
  await p.route('**/circuit-forge/ii/stage.mjs*',r=>r.abort());
  await p.goto(origin+'/circuit-forge/');
  await $('#forge-diagram svg').first().waitFor();
  assert.equal(await active(),'circuit');
  assert.equal(await $('.forge-shell-views [aria-controls=sf-instrument]').isVisible(),false);
 }
 console.log('PASS instrument',width,errors);
 assert.deepEqual(errors,[]);
 }catch(error){await shot('failure');console.log(errors,await $('#sf-instrument').innerText({timeout:1000}).then(t=>t.slice(0,850)).catch(()=>''));throw error;}finally{await c.close();}
}
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader']});try{
 for(const w of [1440,390,320,1024]){try{await exercise(b,w)}catch(err){process.exitCode=1;console.error(err);}}
}finally{await b.close()}})()
