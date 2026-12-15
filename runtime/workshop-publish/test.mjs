import {chromium} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch(process.env.CI?{}:{executablePath:process.env.WC_BROWSER,args:['--no-sandbox']})
const p=await browser.newPage({recordVideo:{dir:'motion',size:{width:960,height:670}},viewport:{width:1440,height:1000}}),errors=[]
p.setDefaultTimeout(24000)
p.on('console',m=>console.log(m.text().slice(0,400)))
p.on('pageerror',e=>errors.push(e.message))
p.on('response',r=>{if(r.status()>=400)console.log(r.status(),new URL(r.url()).pathname)})
const rows=JSON.parse(fs.readFileSync('rows.json'))
if(process.env.LIVE)await p.route('**/*',r=>{
 const req=r.request(),url=new URL(req.url())
 if(['GET','HEAD','OPTIONS'].includes(req.method())||url.pathname==='/rest/v1/rpc/get_site_operations')return r.continue()
 return r.abort()
})
else await p.route(/^https:/,r=>{
 const u=new URL(r.request().url()),id=u.searchParams.get('id')?.slice(3)
 if(u.pathname.endsWith('/get_site_operations'))return r.fulfill({json:{store:{state:'OPEN',desired_state:'OPEN'},server_time:new Date().toISOString()}})
 if(u.pathname.endsWith('/kit_permitted_components'))return r.fulfill({json:JSON.parse(fs.readFileSync('permitted.json'))})
 if(u.pathname.endsWith('/catalogue_wiring_kits'))return r.fulfill({json:JSON.parse(fs.readFileSync('kits.json'))})
 if(u.pathname.endsWith('/catalogue_components'))return r.fulfill({json:rows.filter(x=>!id||id===x.id).map(({image,...x})=>u.searchParams.get('select').includes('image')?{...x,image}:x)})
 return r.fulfill({json:[]})
})
const go=async path=>{await p.goto((process.env.LIVE||'http://localhost:8242')+path);await p.waitForSelector('main.wc');await p.evaluate(()=>document.fonts.ready)}
const snap=async n=>{await p.screenshot({path:'review/'+n+'.jpg',quality:85,fullPage:true});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),n)}
try{
await go('/components/')
const cards=p.locator('.shelf article')
console.log('cards',await cards.count())
await p.evaluate(()=>Promise.all([...document.querySelectorAll('.shelf img')].map(i=>{i.loading='eager';return i.decode()})))
assert(await p.locator('.plate svg').count());await snap('catalogue')
assert.equal(await p.locator('.shelf img').count(),rows.filter(r=>r.individually&&r.image).length)
for(const a of await p.locator('.shelf h3 a').all())assert(fs.existsSync('wc'+await a.getAttribute('href')+'index.html'))
await p.locator('.facets input').first().check()
assert.equal(await p.locator('.shelf article').evaluateAll(nodes=>new Set(nodes.map(x=>x.querySelector('h3 a').href)).size),await cards.count())
await p.locator('.facets button').click()
assert.equal(await cards.count(),rows.filter(x=>x.individually).length)
await p.evaluate(()=>window.scrollTo({top:500,behavior:'smooth'}))
await p.waitForTimeout(650)
assert(parseFloat(await p.locator('main').evaluate(e=>e.style.getPropertyValue('--drift')))>0)
await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}))
await p.locator('.tabs button').first().click();assert((await cards.count())<rows.filter(x=>x.individually).length)
await p.locator('.facets button').click()
await p.locator('.tools input').fill('nonsense999');assert.equal(await cards.count(),0)
await p.locator('.shelf button').click()
await p.locator('.tools select').selectOption({index:1})
const prices=await p.locator('.component-purchase strong').allTextContents()
assert.deepEqual(prices.map(t=>Number(t.slice(1))),prices.map(t=>Number(t.slice(1))).sort((a,b)=>a-b))
await p.getByLabel('List view').click()
assert(await p.locator('.shelf.list').count())
await p.evaluate(()=>scrollTo(0,330));await p.waitForTimeout(150)
console.log('Drift',await p.locator('main').evaluate(e=>e.style.getPropertyValue('--drift')))
for(const row of rows.filter(x=>x.individually)){
 const slug=row.id.toLowerCase()
 await go('/products/'+slug+'/')
 console.log(slug,await p.locator('.product-price').innerText(),await p.locator('.product-visual img').count())
 assert.equal(await p.locator('.product-price').innerText(),'£'+(row.sale_price/100).toFixed(2))
 if(row.image){await p.locator('.product-visual img').evaluate(i=>i.decode());assert.equal(await p.locator('.zoom').count(),1)}
 assert.equal((await p.locator('.product-stock').innerText()).toLowerCase(),row.stock?'in stock':'out of stock')
 await snap(slug)
 if(!row.stock)assert(await p.locator('.product-purchase .button').isDisabled())
 if(slug==='cde-022'){await p.locator('.product-comparison select').selectOption({index:1});await p.locator('.product-comparison table').waitFor()}
 if(slug==="bleed-premium" && row.stock>0){await p.locator(".product-purchase .button").click();await p.getByText("Added to your basket.",{exact:false}).first().waitFor()}
 if(await p.locator('.zoom').count()){await p.locator('.zoom').click();assert(await p.locator('dialog.enlarge img').isVisible());await p.keyboard.press('Escape')}
 if(row.stock>1){await p.getByLabel('Increase quantity').click();assert.equal(await p.locator('.product-quantity input').inputValue(),'2')}
}
for(const category of new Set(rows.filter(x=>x.individually).map(x=>x.category))){
 await go('/components/'+category+'/')
 assert.equal(await cards.count(),rows.filter(x=>x.individually&&x.category===category).length)
}
await p.emulateMedia({reducedMotion:'reduce'})
for(const width of [820,390]){
 await p.setViewportSize({width,height:850})
 await go('/components/');await snap('catalogue-'+width)
 if(width===390){await p.locator('.mobile-filter').click();await p.locator('dialog input').first().check();await p.locator('dialog>button').click()}
 await go('/products/bleed-premium/');await snap('detail-'+width)
 assert.equal(await p.locator('main').evaluate(e=>e.style.getPropertyValue('--drift')),'0px')
}
await p.setViewportSize({width:1200,height:850})
await p.evaluate(()=>scrollTo(0,400));await p.waitForTimeout(160)
assert.equal(await p.locator('main').evaluate(e=>e.style.getPropertyValue('--drift')),'0px')
console.log('Passed category routes, filtering, grid/list, prices, unavailable controls, gallery, comparison, quantity, basket, responsive and reduced motion')
assert.deepEqual(errors,[])
} catch(e){console.log(errors,(await p.locator('body').innerText()).slice(0,400));throw e}finally{const v=p.video();await p.close();await v.saveAs('review/interactions.webm');await browser.close()}
