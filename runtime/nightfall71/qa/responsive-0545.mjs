// Source-level checks only. Match selected declarations and width conditions.
// This does not compute layout, inherited values, specificity or rendered colours.
import assert from 'node:assert/strict'
import test from 'node:test'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {Events,makeDocument} from './shop-dom-0145.mjs'
const read=file=>readFileSync(resolve(process.argv[2],file),'utf8')
const viewports=[320,390,768,1440]
const html=page=>read(page+'index.html')
const store=read('visual/velocity/c1fd2a83359df41a.css'),product=read('visual/unity/3adacb86068fecc3/shop.css')
const journey=read('visual/convergence/f902988e4bbf420a/journey.css'),hub=read('luthier-hub/edition.css')
const account=read('account/workshop.css'),forge=read('circuit-forge/ii/stage.css')
const shell=read('admin/application.css'),catalogue=read('admin/catalogue.css')
const desk=html('admin/newsletters/').split('<style>')[1].split('</style>')[0]
const stock=read('admin/ironclad/armoury.css')
function active(css,w,c=w){
 const blocks=[true],rules=[]
 const clean=css.replace(/\/\*[\s\S]*?\*\//g,'').replace(/url\("(?:[^"\\]|\\.)*"\)/g,'url(asset)')
 for(const [,raw,brace] of clean.matchAll(/([^{}]*)([{}])/g)){
  const text=raw.trim()
  if(brace==='{'){
   if(text.startsWith('@')){
    const width=text.startsWith('@container')?c:w
    blocks.push(blocks.at(-1)&&!/print|forced-colors|max-height|prefers-reduced/.test(text)&&
     [...text.matchAll(/(min|max)-width:\s*(\d+)px/g)].every(([,kind,num])=>kind==='min'?width>=+num:width<=+num))
   }else blocks.push(text)
  }else{
   const selector=blocks.pop()
   if(typeof selector==='string'&&blocks.at(-1)===true)rules.push([selector,text])
  }
 }
 assert.equal(blocks.length,1)
 return (selector,key)=>{
  let v
  for(const [name,body] of rules)if(name===selector||name.split(',').map(s=>s.trim()).includes(selector)){
   for(const d of body.split(';'))if(d.split(':')[0].trim()===key)v=d.slice(d.indexOf(':')+1).trim()
  }
  return v
 }
}
function light(hex){
 const [r,g,b]=hex.match(/[0-9a-f]{2}/gi).map(t=>parseInt(t,16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
 return .2126*r+.7152*g+.0722*b
}
function ratio(a,b){const x=light(a),y=light(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
for(const path of ['','components/','products/bleed-cap/','circuit-forge/','luthier-hub/','account/','basket/','checkout/','newsletter/','admin/','admin/newsletters/','admin/ironclad/']){
 test('viewport supports zoom at /'+path,()=>{
  const tag=html(path).match(/<meta [^>]*name="viewport"[^>]*>/)[0]
  assert.match(tag,/width=device-width/);assert.doesNotMatch(tag,/maximum-scale|user-scalable\s*=\s*(?:no|0)/)
 })
}
test('reachable styles and source order',()=>{
 for(const [page,name] of [['components/','c1fd2a83359df41a.css'],['circuit-forge/','ii/stage.css'],['luthier-hub/','edition.css'],['account/','workshop.css'],['basket/','journey.css'],['checkout/','journey.css'],['admin/','catalogue.css'],['admin/ironclad/','armoury.css']])assert.ok(html(page).includes(name),page)
 const detail=html('products/bleed-cap/')
 assert.ok(detail.includes('collection/design.css')&&detail.indexOf('shop.css')>detail.indexOf('collection/design.css'))
 assert.ok(read('admin/application.mjs').includes('application.css'))
})
for(const w of viewports){
 test(w+' storefront comparison table wraps rather than forcing a 510px minimum',()=>{
  for(const css of [store,read('collection/design.css')+'\n'+product]){
   const value=active(css,w)
   assert.equal(value('#main.wc .product-comparison-result table','min-width'),'0')
   assert.equal(value('#main.wc .product-comparison-result','overflow'),'auto')
   assert.equal(value('#main.wc .product-comparison-result :is(th,td)','overflow-wrap'),'anywhere')
   assert.equal(value('#main.wc #compare select','min-height'),'44px')
  }
 })
 test(w+' account, basket and checkout sizing rules',()=>{
  const j=active(journey,w),a=active(account,w)
  assert.equal(j('#main :is(.basket-layout,#checkout-content:has(.basket-layout))','display'),w<=790?'flex':'grid')
  assert.equal(j('#main .basket-actions .cv-step','width'),w<=790?'36px':'44px')
  assert.equal(j('#main .basket-actions .cv-step','min-height'),'42px')
  assert.equal(j('#main .cv-delivery .cv-rate','overflow-wrap'),'anywhere')
  assert.equal(j('#main #checkout-content form input','min-height'),'44px')
  assert.equal(a('#main #instrument-collection .gc-grid','display'),w<=1050?'block':'grid')
 })
 test(w+' Hub study buttons, navigation and disclosure layout',()=>{
  const h=active(hub,w)
  assert.equal(h('#main button.keep-guide','min-height'),'44px')
  assert.equal(h('#main .study-options button','min-height'),'44px')
  if(w<=1000)assert.equal(h('#main #hub-stations .edition-wrap','grid-template-columns'),w<=380?'repeat(2,1fr)':'repeat(3,1fr)')
  assert.ok(html('luthier-hub/').includes('workshop/edition.css')&&read('workshop/edition.css').includes('#main.workshop [hidden]{display:none!important}'))
 })
 test(w+' Forge workspace and keyboard-visible controls',()=>{
  const v=active(forge,w)
  assert.equal(v('#main #sf-instrument','grid-template-areas'),w<=900?'"image" "desk" "graph"':'"image desk" "graph desk"')
  assert.ok(v('#main #sf-instrument .sf-probe:focus-within','outline'))
  assert.match(html('circuit-forge/'),/id="forge-viewport" tabindex="0" aria-label="[^"]+"/)
  assert.match(forge,/@media\(forced-colors:active\)/)
 })
 test(w+' monitoring and inventory have bounded scrolling and responsive columns',()=>{
  const d=active(desk,w)
  assert.equal(d('.compose','grid-template-columns'),w<=760?'1fr':'repeat(2,minmax(0,1fr))')
  assert.equal(d('.letters #members','overflow'),'auto');assert.equal(d('.letters article div','min-width'),'0')
  assert.equal(active(stock,w)('.armoury .table-wrap','overflow'),'auto')
  if(w<=1050)assert.equal(active(shell,w)('[data-admin-app=command] .admin-icon-button','min-height'),'44px')
 })
 if(w<=768){
  test(w+' Signal Forge pickup and response selectors meet the 16px mobile type target',()=>{
   const v=active(forge,w,Math.min(500,w))
   for(const s of ['#main #sf-instrument .sf-pickups select','#main #forge-response-lab .forge-response-components select']){
    assert.equal(v(s,'font-size'),'16px');assert.equal(v(s,'min-height'),'44px')
   }
   if(w<=480)assert.equal(v('#main #sf-instrument .sf-pickups','flex-direction'),'column')
  })
  test(w+' catalogue filter controls have 44px height and 16px type',()=>{
   const v=active(catalogue,w,w-32),s='body[data-admin-app] #main.cc .cc-filters :is(input,select)'
   assert.equal(v(s,'font-size'),'16px');assert.equal(v(s,'min-height'),'44px')
   if(w<=390)assert.equal(v('#main.cc .cc-filters','grid-template-columns'),'minmax(0,1fr)')
  })
  if(w<=390)test(w+' status selector has its own row above both actions',()=>{
   assert.equal(active(desk,w)('.letters #find select','flex'),'1 1 100%')
  })
 }
}
test('catalogue filter edges contrast against both field and tools panel',()=>{
 const value=active(catalogue,390)
 const hex=value('body[data-admin-app] #main.cc .cc-filters :is(input,select)','border-color')||catalogue.match(/border:1px solid (#[a-f0-9]+);border-radius:5px;background:#111214/)[1]
 assert.match(catalogue,/--plate:#18191b/)
 for(const bg of ['#18191b','#111214'])assert.ok(ratio(hex,bg)>=3,hex+' '+bg+' '+ratio(hex,bg).toFixed(2))
})
test('subscriber search boundaries contrast against input and panel',()=>{
 const value=active(desk,390)
 const hex=value('.letters #find :is(input,select)','border-color')||desk.match(/border:1px solid (#[a-f0-9]+);padding:10px 13px/)[1]
 assert.ok(shell.includes('--admin-surface:#191c20'))
 for(const bg of ['#191c20','#101315'])assert.ok(ratio(hex,bg)>=3,hex+' '+bg+' '+ratio(hex,bg).toFixed(2))
})
test('sampled solid foreground and surface colour pairs',()=>{
 for(const [css,fg,bg] of [[desk,'#c0c3c0','#191c20'],[desk,'#ebca92','#191c20'],[catalogue,'#b4b4ad','#18191b'],[forge,'#f8f1e3','#151511'],[journey,'#f9f3e7','#10110e']]){
  assert.ok(css.includes(fg)&&(css.includes(bg)||shell.includes(bg)))
  assert.ok(ratio(fg,bg)>=4.5)
 }
})
test('changing the motion preference stops and restores a visible parallax layer',()=>{
 const code=read('site.mjs'),w=new Events(),mq=Object.assign(new Events(),{matches:false})
 const doc=makeDocument('<main class="fixture"></main>',new URL('https://fixture.invalid/'),w)
 w.matchMedia=()=>mq;w.innerHeight=720
 const layer=doc.createElement('div');layer.className='parallax';layer.dataset.speed='.1';doc.body.append(layer)
 doc.body.getBoundingClientRect=()=>({top:100,height:100,bottom:200})
 const start=code.indexOf('const motionQuery='),end=code.indexOf('const dropdowns=',start)
 assert.ok(start>=0&&end>start)
 vm.runInNewContext(code.slice(start,end),{window:w,document:doc})
 assert.match(layer.style.transform,/translate3d/);mq.dispatchEvent({type:'change',matches:true})
 assert.equal(layer.style.transform,'none');mq.dispatchEvent({type:'change',matches:false})
 assert.match(layer.style.transform,/translate3d/)
})
test('basket, packs and checkout share one helper URL, including its query string',()=>{
 const ids=['basket/basket.mjs','commercial/packs.mjs','checkout/checkout.mjs'].map(file=>{
  const spec=read(file).match(/from '([^']+basket-ui\.mjs[^']*)'/)[1]
  return new URL(spec,'https://fixture.invalid/'+file).href
 })
 assert.equal(new Set(ids).size,1)
})
