import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,part,basketKey,authKey,flush,emit} from './fixture-0345.mjs';
const saved=f=>JSON.parse(f.local.getItem(basketKey)).items;
for(const route of ['basket','checkout']){
 for(const mode of ['getter','read']){
  test(route+' '+mode+' failure offers a non-destructive retry',async()=>{
   const f=fixture(route);
   if(mode==='getter')Object.defineProperty(f.view,'localStorage',{configurable:true,get(){throw Error('blocked getter')}});
   else f.local.readFail=true;
   await f.start();assert.match(f.text,/cannot read your basket/);assert.ok(!f.button('Reset saved basket'));
   assert.ok(f.button('Retry basket'));f.button('Retry basket').click();assert.equal(f.local.writes,0);
   Object.defineProperty(f.view,'localStorage',{value:f.local});f.local.readFail=false;
   f.button('Retry basket').click();await flush();assert.equal(f.local.writes,0);assert.deepEqual(saved(f),[part()]);
   assert.ok(f.id(route==='basket'?'quantity-row':'checkout-submit'));
  });
 }
 test(route+' corrupted envelope requires deliberate reset',async()=>{
  const f=fixture(route);f.local.entries.set(basketKey,'{');await f.start();
  assert.equal(f.local.writes,0);f.button('Reset saved basket').click();await flush();
  assert.deepEqual(saved(f),[]);assert.match(f.text,/basket is waiting/);
 });
 test(route+' stale reset cannot erase a newly restored basket',async()=>{
  const f=fixture(route);f.local.entries.set(basketKey,'{');await f.start();
  f.basket([part(2)],false);f.button('Reset saved basket').click();await flush();
  assert.equal(f.local.writes,0);assert.deepEqual(saved(f),[part(2)]);
 });
 test(route+' reset stops when storage becomes unreadable',async()=>{
  const f=fixture(route);f.local.entries.set(basketKey,'{');await f.start();
  f.local.readFail=true;f.button('Reset saved basket').click();assert.equal(f.local.writes,0);
 });
 test(route+' opening and refreshing leaves stored data untouched',async()=>{
  const f=fixture(route);await f.start();emit(f.view,'pageshow',{persisted:true});await flush();
  assert.equal(f.local.writes,0);assert.deepEqual(saved(f),[part()]);
 });
}
test('unrelated storage events preserve quantity field editing',async()=>{
 const f=fixture('basket');await f.start();
 const input=f.id('quantity-row');input.focus();input.value='4';emit(f.view,'storage',{key:authKey});
 assert.ok(input.isConnected);assert.equal(f.id('quantity-row').value,'4');assert.equal(f.local.writes,0);
});
test('external basket changes and storage clear update the basket',async()=>{
 const f=fixture('basket');await f.start();f.basket([part(4)]);
 assert.equal(Number(f.id('quantity-row').value),4);
 f.local.entries.clear();emit(f.view,'storage',{key:null});assert.match(f.text,/basket is waiting/);
});
test('valid quantity survives the transition into checkout',async()=>{
 const f=fixture('basket');await f.start();const input=f.id('quantity-row');input.focus();input.value='3';input.fire('change');
 assert.equal(f.local.writes,1);assert.equal(saved(f)[0].quantity,3);assert.ok(f.id('quantity-row')===f.doc.activeElement);
 const other=fixture();other.basket(saved(f));await other.start();
 assert.equal(other.log.requests[0].payload.items[0].quantity,3);assert.match(other.text,/Payable total£16.99/);
 assert.equal(other.local.writes,0);f.button('Remove item').click();assert.deepEqual(saved(f),[]);
});
for(const value of ['0','-1','1.5','9','100','']){
 test('invalid or over-stock input '+JSON.stringify(value)+' never saves',async()=>{
  const f=fixture('basket');await f.start();const input=f.id('quantity-row');input.value=value;input.fire('change');
  assert.equal(Number(input.value),1);assert.equal(f.local.writes,0);assert.ok(f.id('basket-status').textContent);
 });
}
test('write quota failure preserves quantity and reports the error',async()=>{
 const f=fixture('basket');await f.start();f.local.writeFail=true;
 const input=f.id('quantity-row');input.value='3';input.fire('change');
 assert.match(f.text,/could not be saved/);assert.equal(saved(f)[0].quantity,1);assert.equal(Number(input.value),1);
});
test('unknown component retained until explicit removal',async()=>{
 const f=fixture('basket');f.basket([part(2,'retired')]);await f.start();assert.match(f.text,/Unavailable component/);
 assert.equal(f.local.writes,0);assert.ok(!f.text.includes('Review checkout'));f.button('Remove unavailable item').click();
 assert.deepEqual(saved(f),[]);
});
test('duplicate and invalid rows never enter a checkout request',async()=>{
 const f=fixture();f.basket([part(),part(5),{...part(0),id:'other'},null]);await f.start();
 assert.equal(f.log.requests[0].payload.items.length,1);assert.equal(f.local.writes,0);
});
test('empty checkout does not start a quote',async()=>{
 const f=fixture();f.basket([]);await f.start();assert.equal(f.log.requests.length,0);assert.match(f.text,/basket is waiting/);
});
const pack={kind:'bundle',name:'Synthetic bundle',price:400,available:2,id:'aaaa1111-1234-1234-1234-123456789abc'};
test('store heartbeat preserves in-progress edits while gating checkout and bundles',async()=>{
 const f=fixture('basket');f.actions.packs=()=>[pack];await f.start();
 const input=f.id('quantity-row');input.focus();input.value='5';
 f.view.apparitionStoreState={state:'ORDERS_PAUSED'};f.view.fire('apparition:store-status');await flush();
 assert.ok(input.isConnected);assert.equal(f.id('quantity-row').value,'5');assert.ok(!f.text.includes('Review checkout'));
 assert.ok(f.button('Add bundle').disabled);assert.equal(f.local.writes,0);
 f.view.apparitionStoreState={state:'OPEN'};f.view.fire('apparition:store-status');await flush();
 assert.ok(!f.button('Add bundle').disabled);assert.match(f.text,/Review checkout/);
});
test('rebuilding offer rows releases detached purchase-control listeners',async()=>{
 const f=fixture('basket');f.actions.packs=()=>[pack];await f.start();
 const count=()=>f.view.handlers.get('apparition:store-status').size;
 const initial=count();assert.equal(initial,2);
 for(let i=2;i<7;i++){f.basket([part(i)]);await flush()}
 assert.equal(count(),initial);assert.ok(f.button('Add bundle'));
});
test('stale bundle control cannot add a second copy',async()=>{
 const f=fixture('basket');f.actions.packs=()=>[pack];await f.start();const button=f.button('Add bundle');
 button.click();button.click();await flush();assert.equal(saved(f).length,2);assert.equal(saved(f)[1].quantity,1);
});
test('add-on converts exactly one selected component while preserving other units',async()=>{
 const f=fixture('basket');f.basket([part(3)]);
 f.actions.packs=()=>[{...pack,kind:'addon',products:['demo']}];await f.start();
 f.button('Apply to one Fixture part').click();await flush();
 const [base,extra]=saved(f);assert.equal(base.quantity,2);assert.equal(extra.quantity,1);
 assert.equal(extra.product,'addon');assert.equal(extra.baseProductId,'demo');
});
test('shipped stepper increments through native change and restores focus',async()=>{
 const f=fixture('basket');await f.start();await f.enhance();
 const plus=f.doc.querySelectorAll('.cv-step')[1];plus.click();f.repaint();await flush();
 assert.equal(saved(f)[0].quantity,2);assert.ok(f.doc.activeElement===f.doc.querySelectorAll('.cv-step')[1]);
});
