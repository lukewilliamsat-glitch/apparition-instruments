// Node DOM doubles. Markup parsed from the actual routes, viewport changes simulated.
// No navigation, authentication, network, customer state or browser rendering.
import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {dom,section,src} from './command-fixture-0445.mjs'
import {Events} from './shop-dom-0145.mjs'
const widths=[320,390,768,1440]
const media=matches=>Object.assign(new Events(),{matches,set(value){this.matches=value;this.dispatchEvent({type:'change',matches:value})}})
const key=(n,key,shiftKey=false)=>{
 const e={type:'keydown',key,target:n,shiftKey,preventDefault(){this.prevented=true},stopPropagation(){this.stopped=true}}
 n.dispatchEvent(e);return e
}
function storefront(page='basket/',width=390){
 const file='../'+page+'index.html',env=dom(file),{document:d,window:w}=env
 assert.match(src(file),/src="[^"]*site\.mjs/)
 const menu=d.querySelector('.menu-button'),panel=env.$('mobile-nav'),desk=d.querySelector('.site-header nav')
 // The structural fixture skips text nodes. Read the initial glyph from this page.
 menu.querySelector('span').textContent=src(file).match(/class="menu-button"[^>]*>[^<]*<span[^>]*>([^<]*)/)[1]
 const desktop=media(width>=1181),hover=media(false),motion=media(false)
 const matchMedia=q=>q.includes('hover')?hover:q.includes('motion')?motion:desktop
 w.matchMedia=matchMedia
 const js=src('../site.mjs')
 const body=section(js,'const menu=document.querySelector','document.querySelectorAll(\'[data-year]')+
 section(js,'const dropdowns=', '// Preserve open design work.')
 vm.runInNewContext(body,{...env,matchMedia,queueMicrotask,bootOperations(){},deploymentPath:v=>v})
 const focus=n=>{n.focus();d.dispatchEvent({type:'focusin',target:n})}
 const closed=()=>{
  assert.ok(panel.hidden);assert.equal(menu.getAttribute('aria-expanded'),'false')
  assert.equal(menu.querySelector('span').textContent,'+')
 }
 return {d,w,menu,panel,desktop,hover,desk,focus,closed}
}
for(const page of ['','components/','luthier-hub/','circuit-forge/','account/','basket/','checkout/','newsletter/']){
 test('menu opens, nested arrows wrap and Escape returns focus on /'+page,()=>{
  const {d,menu,panel,focus,closed}=storefront(page);assert.ok(panel.hidden);focus(menu);menu.click()
  assert.ok(!panel.hidden);assert.equal(menu.getAttribute('aria-controls'),panel.id)
  const details=panel.querySelector('details'),summary=details.querySelector('summary'),links=details.querySelectorAll('a')
  focus(summary);assert.ok(key(details,'ArrowUp').prevented);assert.ok(d.activeElement===links.at(-1))
  key(details,'ArrowDown');assert.ok(d.activeElement===links[0])
  assert.ok(key(details,'Escape').stopped);assert.ok(!details.open&&d.activeElement===summary)
  key(d,'Escape');closed();assert.ok(d.activeElement===menu)
 })
}
for(const width of widths.slice(0,3)){
 test('Tab beyond mobile links dismisses panel without reclaiming focus at '+width,()=>{
  const {menu,panel,d,focus,closed}=storefront('components/',width)
  menu.click();focus(panel.querySelector('summary'));assert.ok(!panel.hidden)
  const other=d.querySelector('.basket-link');focus(other);closed();assert.ok(d.activeElement===other)
 })
}
test('closing the menu resets the inner disclosure for the next visit',()=>{
 const {menu,panel,closed}=storefront();menu.click()
 const item=panel.querySelector('details');item.open=true
 menu.click();closed();assert.ok(!item.open);menu.click();assert.ok(!item.open)
})
test('an outside click dismisses the panel, an inside click keeps it',()=>{
 const {menu,panel,d,closed}=storefront();menu.click()
 d.dispatchEvent({type:'click',target:menu.querySelector('span')});assert.ok(!panel.hidden)
 d.dispatchEvent({type:'click',target:panel.querySelector('summary')});assert.ok(!panel.hidden)
 d.dispatchEvent({type:'click',target:d.body});closed()
})
test('new-tab mobile link leaves focus on the opener',()=>{
 const {menu,panel,d,focus,closed}=storefront('circuit-forge/');menu.click()
 const link=panel.querySelectorAll('a').at(-1);link.target='_blank';focus(link);link.click()
 closed();assert.ok(d.activeElement===menu)
})
test('at 1440 a focused mobile link moves to a visible desktop control',()=>{
 const {menu,panel,desktop,d,focus,closed}=storefront();menu.click()
 focus(panel.querySelector('a'));desktop.set(true);closed()
 assert.ok(d.querySelector('.site-header').contains(d.activeElement)&&d.activeElement!==menu)
})
test('narrowing while inside desktop dropdown transfers focus to mobile trigger',()=>{
 const {desk,desktop,d,menu,focus,closed}=storefront('account/',1440)
 const detail=desk.querySelector('details');detail.open=true;focus(detail.querySelector('a'));desktop.set(false)
 assert.ok(!detail.open);closed();assert.ok(d.activeElement===menu)
})
test('breakpoint transitions never capture unrelated focus',()=>{
 const {desktop,d,focus}=storefront();const outside=d.querySelector('main')
 focus(outside);desktop.set(true);desktop.set(false);assert.ok(d.activeElement===outside)
})
test('desktop pointer leave does not close a keyboard-focused disclosure',()=>{
 const {desk,hover,focus}=storefront('components/',1440)
 const item=desk.querySelector('details');hover.set(true);item.fire('pointerenter');assert.ok(item.open)
 focus(item.querySelector('a'));item.fire('pointerleave');assert.ok(item.open)
})
function command(width){
 const {document:d,window:w}=dom('newsletters/index.html'),narrow=media(width<=1050)
 d.body.toggleAttribute=(k,v)=>v?d.body.setAttribute(k,''):d.body.removeAttribute(k)
 w.matchMedia=()=>narrow
 const append=(node,tag)=>{const e=d.createElement(tag);node.append(e);return e}
 const main=d.querySelector('main'),top=append(d.body,'header'),toggle=append(top,'button'),brand=append(top,'a'),session=append(top,'div')
 const sidebar=append(d.body,'aside'),nav=append(sidebar,'nav'),backdrop=append(d.body,'button')
 const links=[append(nav,'a'),append(nav,'a'),append(sidebar,'a')]
 links.forEach(a=>a.setAttribute('href','#fixture'))
 const select=sidebar.querySelectorAll.bind(sidebar)
 sidebar.querySelectorAll=s=>s==='a[href],button:not([disabled])'?links:select(s)
 const code=src('application.mjs')
 assert.ok(code.includes('top.append(toggle,brand,session)'))
 vm.runInNewContext(section(code,' const narrow=d.defaultView.matchMedia',' const size=()=>'),{d,main,chrome:main,toggle,brand,session,sidebar,nav,backdrop})
 return {d,main,toggle,brand,session,sidebar,nav,backdrop,narrow,links}
}
for(const width of widths.slice(0,3))test('COMMAND drawer isolates content and keyboard wraps at '+width,()=>{
 const {d,main,toggle,brand,session,sidebar,links}=command(width)
 assert.ok(sidebar.inert);toggle.click()
 assert.ok(main.inert&&session.inert&&!sidebar.inert);assert.equal(sidebar.getAttribute('aria-modal'),'true')
 assert.ok(d.activeElement===links[0]);assert.ok(brand.inert,'top brand should not interrupt drawer Tab order')
 links.at(-1).focus();assert.ok(key(d,'Tab').prevented&&d.activeElement===toggle)
 assert.ok(key(d,'Tab',true).prevented&&d.activeElement===links.at(-1))
 key(d,'Escape');assert.ok(d.activeElement===toggle&&sidebar.inert&&!main.inert&&!session.inert&&!brand.inert)
})
test('COMMAND closing by backdrop returns focus',()=>{
 const c=command(320);c.toggle.click();c.backdrop.click()
 assert.ok(c.d.activeElement===c.toggle&&c.sidebar.inert)
})
test('COMMAND narrowing never strands focus inside inert navigation',()=>{
 const c=command(1440);c.links[0].focus();c.narrow.set(true)
 assert.ok(c.sidebar.inert&&c.d.activeElement===c.toggle)
})
test('COMMAND widening from focused Menu transfers to first workspace link',()=>{
 const c=command(390);c.toggle.focus();c.narrow.set(false)
 assert.ok(!c.sidebar.inert&&c.d.activeElement===c.links[0])
})
