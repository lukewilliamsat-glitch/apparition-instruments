const {launch,page}=require('../unity/fixture.cjs'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const b=await launch();
 try{
  for(const [url,target] of [['/','#ph-home .v-poster'],['/interactive-tools/','[data-scene="0"] img']]){
   const {p,req,errors}=await page(b,390,'motion',url);
   await p.locator(target).evaluate(img=>img.decode());await p.waitForTimeout(350);
   assert(!req.some(x=>x.endsWith('.glb')||x.endsWith('gallery.mjs')||x.endsWith('scene.bundle.mjs')),url);
   assert.deepEqual(errors,[]);await p.close();
  }
  const p=await b.newPage({viewport:{width:390,height:860}});
  let unavailable=true,requests=0;
  await p.route('**/*',r=>{
   const u=new URL(r.request().url()),file='static'+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   if(u.origin==='https://fixture.test'&&fs.existsSync(file))return r.fulfill({path:file});
   if(u.pathname.endsWith('/catalogue_wiring_kits')){
    requests++;
    if(!unavailable)return r.fulfill({json:[],headers:{'access-control-allow-origin':'*'}});
    return r.fulfill({status:503,json:[],headers:{'access-control-allow-origin':'*'}});
   }
   return r.fulfill({json:[],headers:{'access-control-allow-origin':'*'}});
  });
  await p.goto('https://fixture.test/les-paul-kits/');
  await p.waitForSelector('#builder-status button',{timeout:14000});
  assert(requests>=2);assert(await p.locator('.kit-main').isHidden());
  assert(await p.locator('[role=main]').isVisible());assert(await p.locator('#add-to-basket').isHidden());
  unavailable=false;await p.click('#builder-status button');
  await p.waitForSelector('#builder-status button');assert(await p.locator('#add-to-basket').isHidden());
  await p.close();
  console.log('PASS poster-first shopping and failed/absent kit readiness. No speculative hardware or stale controls.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
