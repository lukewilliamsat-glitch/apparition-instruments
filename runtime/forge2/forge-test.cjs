const {chromium}=require('playwright'), {setup,origin}=require('./kit-test.cjs');
const assert=require('node:assert/strict');
async function exercise(b,width){
 const c=await b.newContext({viewport:{width,height:width>900?990:850},reducedMotion:'reduce'});
 const errors=await setup(c),p=await c.newPage(),$=s=>p.locator(s),shot=async(name,fullPage=false)=>p.screenshot({path:'qa-forge/'+width+'-'+name+'.jpg',quality:92,timeout:45000,fullPage});
 p.setDefaultTimeout(15000);
 p.on('pageerror',e=>errors.push(e.stack));p.on('console',m=>{if(m.type()==='warning')console.log(m.text().slice(0,280))});
 try{
 await p.goto(origin+'/circuit-forge/');await p.waitForSelector('#sf-instrument:visible');await p.evaluate(()=>document.fonts.ready);
 await shot('entry');await $('#sf-instrument').screenshot({path:'qa-forge/'+width+'-stage.png'});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await $('[data-pinpoint="neck"]').click();
 await $('[data-pin]').click();
 await $('[data-knob="neckVolume"]').fill('4.5');
 await $('[data-field="neckVolumeBleed"]').selectOption('duncan');
 await $('[data-field="bridgeVolumeBleed"]').selectOption('duncan');
 await $('[data-field="neckToneCap"]').selectOption('0.047');
 await $('#sf-instrument').screenshot({path:'qa-forge/'+width+'-compare.png'});
 await $('[data-recall]').click();
 assert.equal(await $('[data-knob="neckVolume"]').inputValue(),'7');
 if(width===1440){
  await $('[data-turn]').click();
  await p.waitForFunction(()=>document.querySelector('[data-turn]').textContent==='Front view');
  await shot('inspection');console.log('3D active',await $('.sf-frame canvas').isVisible());
  await $('[data-turn]').click();
 }
 console.log('PASS instrument',width,errors);
 assert.deepEqual(errors,[]);
 }catch(error){await shot('failure');console.log(errors);throw error;}finally{await c.close();}
}
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader']});try{
 for(const w of [1440,390,320,1024]){try{await exercise(b,w)}catch(err){process.exitCode=1;console.error(err);}}
}finally{await b.close()}})()
