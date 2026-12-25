// VM exercises of shipped UI code with synthetic storage, events and responses.
import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture,quote,defer,flush,emit,part} from './fixture-0345.mjs'
import {fixture as hub} from './hub-fixture-0245.mjs'
const state=(f,value='OPEN')=>{f.view.apparitionStoreState={state:value};f.view.fire('apparition:store-status')}
const links=f=>f.q('.basket-total').querySelectorAll('a')
const promo=f=>f.doc.querySelectorAll('input').find(s=>s.name==='promoCode')
for(const route of ['basket','checkout']){
 test(route+' status refresh preserves focus on a surviving summary destination',async()=>{
  const f=fixture(route);await f.start();const a=links(f).at(-1);a.focus()
  state(f,'ORDERS_PAUSED');assert.ok(f.doc.activeElement.isConnected&&f.doc.activeElement.href===a.href)
  state(f);assert.ok(f.doc.activeElement.isConnected&&f.doc.activeElement.href===a.href)
  assert.equal(f.log.creates.length,0);assert.equal(f.local.writes,0)
 })
 test(route+' availability changes never capture unrelated focus',async()=>{
  const f=fixture(route);await f.start();const target=route==='basket'?f.id('quantity-row'):promo(f);target.focus()
  state(f,'ORDERS_PAUSED');assert.ok(target===f.doc.activeElement&&target.isConnected)
  state(f);assert.ok(target===f.doc.activeElement&&target.isConnected)
 })
}
test('basket checkout link remains keyboard accessible across open polls',async()=>{
 const f=fixture('basket');await f.start()
 const a=links(f)[0];assert.match(a.href,/checkout/);a.focus();state(f);state(f)
 assert.ok(f.doc.activeElement.isConnected&&f.doc.activeElement.href===a.href)
})
test('when checkout disappears its focus goes to the pause explanation',async()=>{
 const f=fixture('basket');await f.start();links(f)[0].focus();state(f,'ORDERS_PAUSED')
 const note=f.q('.store-pause-note')
 assert.ok(note===f.doc.activeElement&&note.tabIndex===-1);assert.ok(!links(f).some(a=>a.href.includes('checkout')))
 assert.equal(f.log.nav.length,0)
})
for(const error of [false,true])test('typing during delayed quote survives '+(error?'failure':'success')+' without applying a code',async()=>{
 const f=fixture(),wait=defer();f.actions.quote=()=>wait.promise;await f.start()
 const field=promo(f);field.focus();field.value='UNSENT';field.selectionStart=1;field.selectionEnd=4
 if(error)wait.reject(Error('no quote'));else wait.resolve(quote())
 await flush()
 assert.equal(promo(f).value,'UNSENT');assert.ok(field===promo(f)&&field===f.doc.activeElement&&field.isConnected)
 assert.equal(field.selectionStart,1);assert.equal(field.selectionEnd,4)
 assert.equal(f.log.requests.length,1);assert.ok(!f.log.requests[0].payload.code)
 assert.equal(f.log.creates.length+f.local.writes,0)
})
test('an explicitly applied and then removed code cannot reappear from an old form',async()=>{
 const f=fixture();await f.start();f.apply('sample');await flush()
 assert.equal(promo(f).value,'SAMPLE');assert.ok(f.button('Remove code'))
 f.button('Remove code').click();await flush();assert.equal(promo(f).value,'');assert.equal(f.log.creates.length,0)
})
test('manual draft is not copied to an empty or replaced basket',async()=>{
 const f=fixture();await f.start();const field=promo(f);field.focus();field.value='UNSENT'
 f.basket([]);await flush();assert.ok(!promo(f));f.basket([part(2)]);await flush()
 assert.equal(promo(f).value,'');assert.equal(f.log.creates.length,0)
})
test('delivery changes keep keyboard focus and announce the updated terms',async()=>{
 const f=fixture();await f.start()
 const select=f.q('select'),options=select.children
 assert.ok(options.length>1);select.focus();select.value=options.at(-1).value;select.fire('change')
 assert.ok(f.doc.activeElement===select&&select.isConnected)
 const note=f.id(select.getAttribute('aria-describedby'))
 assert.equal(note.getAttribute('role'),'status');assert.ok(note.textContent.length)
 assert.equal(f.log.creates.length,0)
})
async function library(n){
 const f=hub('/luthier-hub/#library',{narrow:true});await f.boot()
 const buttons=f.doc.querySelectorAll('.keep-guide')
 for(const b of buttons.slice(0,n))b.click()
 const saved=f.id('hub-saved');saved.click()
 return {...f,buttons,saved}
}
for(const [n,i,next] of [[1,0,null],[3,0,1],[3,1,2],[3,2,1]]){
 test('saved list keyboard removal at '+(i+1)+' of '+n+' keeps focus visible',async()=>{
  const f=await library(n),b=f.buttons[i];b.focus();b.click()
  assert.ok(b.closest('[hidden]'));const to=next===null?f.saved:f.buttons[next]
  assert.ok(f.doc.activeElement===to&&!to.closest('[hidden]'))
  assert.equal(b.getAttribute('aria-pressed'),'false')
 })
}
test('cross-tab removal moves focus out of a hidden guide link',async()=>{
 const f=await library(1),link=f.buttons[0].closest('[data-search]').querySelector('a');link.focus()
 f.storage.raw='[]';f.view.dispatchEvent({type:'storage',key:'apparition.hub.bookmarks.v1'})
 assert.ok(f.doc.activeElement===f.saved)
})
test('cross-tab removal never takes focus from the search field',async()=>{
 const f=await library(1),input=f.id('hub-search');input.focus()
 f.storage.raw='[]';f.view.dispatchEvent({type:'storage',key:null});assert.ok(f.doc.activeElement===input)
})
test('failed bookmark write leaves current guide visible and focused',async()=>{
 const f=await library(1),b=f.buttons[0];b.focus();f.storage.setItem=()=>{throw Error('blocked')};b.click()
 assert.ok(!b.closest('[hidden]')&&f.doc.activeElement===b);assert.match(f.id('hub-count').textContent,/cannot save/)
})
test('Hub study image failure shows its description, next successful selection restores artwork',async()=>{
 const f=hub('/luthier-hub/');await f.boot()
 const img=f.doc.querySelector('.edition-plate img'),tabs=f.doc.querySelectorAll('.study-options button')
 assert.equal(tabs.length,4)
 tabs[1].click();img.fire('error')
 const fallback=f.doc.querySelector('.study-fallback')
 assert.ok(fallback&&!fallback.hidden);assert.match(fallback.textContent,/Split-shaft potentiometer/)
 assert.match(f.id('study-article').href,/250k-vs-500k/)
 tabs[2].click();img.fire('load')
 assert.ok(fallback.hidden);assert.equal(img.alt,'Orange Drop tone capacitor');assert.equal(tabs[2].getAttribute('aria-pressed'),'true')
 assert.match(f.id('study-article').href,/022-vs-047/)
})
