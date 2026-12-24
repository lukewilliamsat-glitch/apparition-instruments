// Same Chromium, cold contexts and intercepted requests for both trees.
const {chromium}=require('playwright'),axe=require('axe-core')
const {origin,setup}=require('../forge2/kit-test.cjs')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),zlib=require('node:zlib')
const trials=['/circuit-forge/','/components/','/products/cde-022/','/account/','/basket/','/checkout/','/wiring-generator/','/wiring-generator/?build=guided','/wiring-kits/']
const saved={}
async function measure(browser,tree,width,url){
 const root=path.resolve(tree)
 const c=await browser.newContext({viewport:{width,height:width===390?844:960},isMobile:width===390,hasTouch:width===390,serviceWorkers:'block',reducedMotion:'reduce'})
 await setup(c)
 const p=await c.newPage(),local=[],errors=[]
 p.setDefaultTimeout(9500)
 try{
 await p.route(origin+'/**',async route=>{
  const u=new URL(route.request().url())
  const file=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''))
  if(!file.startsWith(root+'/')||!fs.statSync(file,{throwIfNoEntry:false})?.isFile()){errors.push(u.pathname);return route.abort()}
  local.push(file)
  return route.fulfill({path:file,contentType:file.endsWith('.mjs')?'text/javascript':undefined})
 })
 p.on('pageerror',e=>errors.push(e.message.slice(0,100)))
 await p.goto(origin+url,{waitUntil:'domcontentloaded'})
 if(url==='/circuit-forge/')await p.waitForSelector('#sf-instrument [data-knob=neckVolume]',{state:'attached'})
 if(/^\/(components|products)\//.test(url))await p.waitForSelector('#main.wc')
 await p.waitForLoadState('load')
 await p.waitForTimeout(330)
 const stats={modules:local.filter(x=>x.endsWith('.mjs')).length,files:local.length,
  KiB:Math.round(local.reduce((n,f)=>n+(/\.(mjs|html|css|json|svg)$/.test(f)?zlib.gzipSync(fs.readFileSync(f)).length:fs.statSync(f).size),0)/1024)}
 if(tree==='static'){
  if(url.includes('/wiring-generator/')){
   await p.evaluate(axe.source)
   const invalid=await p.evaluate(async()=> (await axe.run(document,{runOnly:['aria-allowed-attr']})).violations.map(v=>v.nodes.map(n=>n.target)))
   assert.equal(await p.locator('#workbench[aria-pressed]').count(),0)
   assert.equal(await p.locator('button[data-mode][aria-pressed=true]').count(),1)
   assert.deepEqual(invalid,[])
  }
  if(url==='/circuit-forge/')assert(stats.modules<60,'Forge module budget')
  if(url==='/components/'||url==='/products/cde-022/')assert(stats.modules<82,'Shop module budget')
  assert(!local.some(f=>f.endsWith('/assets/apparition-logo.png')),'Unexpected PNG '+url)
  assert(!errors.some(s=>s.includes('operations.css')))
  assert.deepEqual(errors,[],url+' '+JSON.stringify(errors))
 }
 return stats
 }finally{await c.close()}
}
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']})
 try{
 for(const width of [390,1440])for(const url of trials){
  const prev=await measure(b,'baseline',width,url)
  const next=await measure(b,'static',width,url)
  console.log('COMPARE',width,url,JSON.stringify({prev,next}))
  saved[width+' '+url]={prev,next}
 }
 fs.mkdirSync('qa-velocity',{recursive:true})
 fs.writeFileSync('qa-velocity/metrics.json',JSON.stringify(saved))
 }finally{await b.close()}
})()