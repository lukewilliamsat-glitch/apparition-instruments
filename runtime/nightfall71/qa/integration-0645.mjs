// Node 24 --experimental-vm-modules. Only adapt two inherited TEST fixtures in
// memory. The site VM reads the original shipped modules using full URL keys.
// Keep storage intact across document boundaries. No live provider or submit.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]);
const prior=name=>new URL('./'+name+'.mjs',import.meta.url).href;
const listing=prior('shop-0145'),purchase=prior('fixture-0345');
const hook=registerHooks({load(url,ctx,next){
 if(url!==listing&&url!==purchase)return next(url,ctx);
 let source=readFileSync(new URL(url),'utf8');
 const change=(from,to)=>{
  const after=source.replace(from,to);assert.notEqual(after,source,String(from));source=after;
 };
 if(url===listing){
  change(/test\('catalogue boots'[\s\S]*$/,'export {shop,healthy,rows};');
  change('return {doc,q,all','return {storage,doc,q,all');
 }else{
  change("fixture(route='checkout',suffix='')","fixture(route='checkout',suffix='',provider)");
  change("const allowed=[overlay", "const allowed=['/components/catalogue.mjs','/basket-count.mjs',overlay");
  change(/  '\/components\/catalogue.mjs':[^\n]+/, `
  '/admin/component-repository.mjs':{storefrontComponentRepository:()=>({list:provider.list})},
  '/backend/catalogue-options.mjs':{createPublicOptionRepository:()=>({list:provider.options})},
  '/admin/catalogue-options.mjs':{displayOption:(_o,_f,_k,v)=>v,findOption:()=>null,matchOption:()=>null},
  '/backend/public-read.mjs':{readPublicRows:()=>{throw Error('Unexpected route')},technicalColumns:''},
  '/backend/component-data.mjs':{componentFromRow:r=>r},`);
  change('createKitSnapshot:configuration=>({configuration,','createKitSnapshot:configuration=>({configuration,createdAt:String(++serial),');
  change('return {doc,view,auth','return {cache,doc,view,auth');
 }
 return {format:'module',source,shortCircuit:true};
}});
const {shop,healthy,rows}=await import(listing);
const {fixture,basketKey,quote,defer,flush,emit}=await import(purchase);
hook.deregister();
const image=f=>f.local.entries.get(basketKey);
const saved=f=>JSON.parse(image(f)).items;
const raw=s=>s.storage.get(basketKey);
const target=(a,path)=>assert.equal(new URL(a.href,'https://fixture.invalid').pathname,path);
const match=(s,regex)=>assert.match(s,regex);
const parts=()=>rows().filter(r=>r.stock>0);
function invoice(items){
 const lines=items.map(({sku,quantity})=>{
  const p=parts().find(r=>r.sku===sku);assert.ok(p,'unknown public SKU '+sku);
  return {name:p.name,quantity,unitMinor:p.salePrice,lineMinor:p.salePrice*quantity};
 });
 const subtotalMinor=lines.reduce((n,l)=>n+l.lineMinor,0);
 return {...quote(),lines,subtotalMinor,originalMinor:subtotalMinor};
}
function frame(route,blob,records=()=>rows()){
 const calls={lists:0,options:0};
 const f=fixture(route,'',{list:async()=>structuredClone(await records(++calls.lists)),
  options:async()=>{calls.options++;return []}});
 f.local.entries.set(basketKey,blob);
 f.actions.quote=({items})=>invoice(items);
 return Object.assign(f,{calls});
}
function quiet(...frames){
 for(const f of frames){
  assert.deepEqual(f.log.creates,[]);assert.deepEqual(f.log.nav,[]);assert.equal(f.log.emails,0);
  assert.equal(f.log.offers,0);
 }
}
async function counter(f){
 const m=readFileSync(resolve(root,'site.mjs'),'utf8').match(/from ['"](.+?basket-count\.mjs[^'"]*)['"]/);
 const {createBasketCounter}=(await f.load(new URL(m[1],'https://fixture.invalid/site.mjs').href)).namespace;
 let count;await createBasketCounter({storage:f.local,onCount:n=>count=n})();return count;
}
async function detail(id='cap-a',q=1){
 const s=await shop('/products/?id='+encodeURIComponent(id),{enhance:'after'});healthy(s);
 s.q('.product-quantity input').value=String(q);s.q('.product-purchase button.button').click();
 assert.equal(s.log.writes,1);target(s.q('.product-feedback a'),'/basket/');
 assert.equal(s.items()[0].sku,id);assert.equal(s.items()[0].quantity,q);
 return raw(s);
}
for(const route of ['basket','checkout']){
 for(const header of ['first','last']){
  test(route+' uses one catalogue and option projection, header '+header,async()=>{
   const blob=await detail(),f=frame(route,blob);
   if(header==='first')assert.equal(await counter(f),1);
   await f.start();
   if(header==='last')assert.equal(await counter(f),1);
   const catalogue=[...f.cache.keys()].filter(k=>new URL(k).pathname==='/components/catalogue.mjs');
   assert.deepEqual(f.calls,{lists:1,options:1});
   assert.equal(catalogue.length,1);assert.equal(image(f),blob);assert.equal(f.local.writes,0);quiet(f);
  });
 }
 test(route+' stays consistent if a second repository read would return an empty listing',async()=>{
  const blob=await detail(),f=frame(route,blob,n=>n===1?rows():[]);
  assert.equal(await counter(f),1);await f.start();
  assert.ok(f.q('.basket-total'),'missing basket summary');
  match(f.text,/First tone cap/);assert.ok(!f.text.includes('Reset saved basket'));
  if(route==='checkout')assert.equal(f.log.requests[0].payload.items[0].sku,'FX-cap-a');
  assert.equal(image(f),blob);quiet(f);
 });
 test(route+' missing saved item remains visible with no quote or reset',async()=>{
  const blob=await detail(),f=frame(route,blob,()=>rows().slice(1));
  await f.start();match(f.text,/temporarily unavailable/);match(f.text,/cap-a/);
  assert.ok(!f.id('checkout-submit'));assert.ok(!f.button('Reset saved basket'));
  assert.equal(f.log.requests.length,0);assert.equal(image(f),blob);quiet(f);
 });
 test(route+' catalogue failure leaves storage intact',async()=>{
  const blob=await detail(),f=frame(route,blob,async()=>{throw Error('Synthetic read failure')});
  await f.start();match(f.text,/temporarily unavailable/);assert.equal(f.local.writes,0);
  assert.equal(image(f),blob);assert.equal(f.log.requests.length,0);quiet(f);
 });
}
for(const p of parts()){
 test(p.id+' listing to basket, return link and checkout quote',async()=>{
  const s=await shop('/components/',{enhance:'before'});healthy(s);
  s.search(p.sku);assert.deepEqual(s.ids(),[p.id]);s.q('#'+p.id+' button').click();
  const blob=raw(s),b=frame('basket',blob);await b.start();
  assert.equal(saved(b).length,1);const item=saved(b)[0];assert.equal(item.sku,p.id);
  const a=b.q('.basket-actions a');target(a,'/components/');
  const back=await shop(a.href);healthy(back);assert.ok(back.ids().includes(p.id));assert.ok(back.q('#'+p.id).scrolled);
  const input=b.id('quantity-'+item.id);assert.equal(Number(input.max),p.stock);
  const q=Math.min(2,p.stock);input.value=String(q);input.fire('change');
  assert.equal(saved(b)[0].quantity,q);assert.equal(await counter(b),q);
  target(b.q('.basket-total a'),'/checkout/');
  const c=frame('checkout',image(b));await c.start();await c.enhance();c.repaint();
  assert.equal(c.log.requests.length,1);
  assert.deepEqual(c.log.requests[0].payload.items,[{product:'component',sku:p.sku,quantity:q}]);
  assert.ok(c.text.includes('Payable total£'+((p.salePrice*q+199)/100).toFixed(2)));
  assert.equal(c.local.writes,0);assert.equal(image(c),image(b));quiet(b,c);
 });
}
test('two product documents coalesce the same row and enforce remaining stock',async()=>{
 const s=await shop('/components/capacitors/');healthy(s);s.q('#cap-a button').click();
 const id=s.items()[0].id;
 const d=await shop('/products/cap-a/');healthy(d);d.storage.set(basketKey,raw(s));
 d.q('.product-quantity input').value='2';const add=d.q('.product-purchase button.button');add.click();add.click();
 assert.deepEqual(d.items(),[{...s.items()[0],quantity:3}]);assert.equal(d.log.writes,1);
 const b=frame('basket',raw(d));await b.start();assert.equal(await counter(b),3);
 const input=b.id('quantity-'+id);input.value='4';input.fire('change');assert.equal(b.local.writes,0);
 assert.equal(image(b),raw(d));match(b.text,/£9.00/);quiet(b);
});
test('another tab edits basket while first quote is delayed, then empties it',async()=>{
 const blob=await detail(),b=frame('basket',blob),c=frame('checkout',blob),d=defer();
 c.actions.quote=({items})=>items[0].quantity===1?d.promise:invoice(items);
 await b.start();await c.start();
 const copy=async()=>{c.local.entries.set(basketKey,image(b));emit(c.view,'storage',{key:basketKey});await flush()};
 const input=b.id('quantity-'+saved(b)[0].id);input.value='3';input.fire('change');await copy();
 match(c.text,/Payable total£10.99/);d.resolve(invoice(c.log.requests[0].payload.items));await flush();
 match(c.text,/Payable total£10.99/);assert.equal(c.log.requests.length,2);
 b.button('Remove item').click();await copy();match(c.text,/basket is waiting/);
 assert.ok(!c.id('checkout-submit'));assert.equal(c.local.writes,0);assert.equal(await counter(c),0);quiet(b,c);
});
async function otherPage(blob,id='cap-a',quantity=1){
 const d=await shop('/products/?id='+encodeURIComponent(id));healthy(d);
 d.storage.set(basketKey,blob);d.q('.product-quantity input').value=String(quantity);
 d.q('.product-purchase button.button').click();assert.equal(d.log.writes,1);
 return raw(d);
}
for(const action of ['quantity','remove']){
 for(const notify of [false,true]){
  test(action+' cannot clobber a later product addition '+(notify?'after':'before')+' storage notification',async()=>{
   const blob=await detail(),b=frame('basket',blob);await b.start();
   const next=await otherPage(blob),id='quantity-'+saved(b)[0].id;
   const input=b.id(id),remove=b.button('Remove item');
   input.focus();input.value='3';b.local.entries.set(basketKey,next);
   if(notify)emit(b.view,'storage',{key:basketKey});
   if(action==='quantity')input.fire('change');else remove.click();
   assert.equal(b.local.writes,0);assert.equal(image(b),next);
   assert.equal(Number(b.id(id).value),2);
   if(!notify)match(b.id('basket-status').textContent,/basket changed/i);
   const c=frame('checkout',image(b));await c.start();match(c.text,/Payable total£7.99/);quiet(b,c);
  });
 }
 test(action+' still works when only a different component changed',async()=>{
  const blob=await detail(),b=frame('basket',blob);await b.start();
  b.local.entries.set(basketKey,await otherPage(blob,'parallel'));
  if(action==='quantity'){
   const input=b.id('quantity-'+saved(b)[0].id);input.value='2';input.fire('change');
  }else b.button('Remove item').click();
  assert.equal(b.local.writes,1);
  assert.deepEqual(saved(b).map(i=>[i.sku,i.quantity]),action==='quantity'?[['cap-a',2],['parallel',1]]:[['parallel',1]]);
  const c=frame('checkout',image(b));await c.start();
  match(c.text,action==='quantity'?/Payable total£11.29/:/Payable total£5.29/);quiet(b,c);
 });
 test(action+' rejected if another tab removed the row without notification',async()=>{
  const blob=await detail(),a=frame('basket',blob),b=frame('basket',blob);
  await a.start();await b.start();const input=b.id('quantity-'+saved(b)[0].id);
  a.button('Remove item').click();b.local.entries.set(basketKey,image(a));
  if(action==='quantity'){input.value='2';input.fire('change')}else b.button('Remove item').click();
  assert.equal(b.local.writes,0);assert.equal(image(b),image(a));match(b.text,/basket is waiting/);quiet(a,b);
 });
}
// Recreate queued events by retaining a control across a document update.
// This probes handler lifetime, not a claim about browser event sequencing.
for(const action of ['rate','apply','remove']){
 test('superseded checkout '+action+' control cannot change a newer summary or quote',async()=>{
  const blob=await detail(),f=frame('checkout',blob);await f.start();
  if(action==='remove'){f.apply('fixture');await flush()}
  const stale=f.q('select'),clear=f.button('Remove code');
  const draft=f.doc.querySelectorAll('input').find(n=>n.name==='promoCode');
  const form=draft.closest('form');
  f.local.entries.set(basketKey,await otherPage(blob));emit(f.view,'storage',{key:basketKey});await flush();
  match(f.text,/Payable total£7.99/);const calls=f.log.requests.length;
  assert.ok(!stale.isConnected&&!form.isConnected);
  if(action==='rate'){stale.value='pickup';stale.fire('change')}
  else if(action==='apply'){draft.value='EXPIRED';f.submit(form)}
  else clear.click();
  await flush();assert.equal(f.log.requests.length,calls);match(f.text,/Payable total£7.99/);
  assert.equal(f.q('select').value,'standard');assert.equal(f.local.writes,0);quiet(f);
 });
}
test('current quote still responds to a new rate, pause and resume',async()=>{
 const f=frame('checkout',await detail());await f.start();
 const rate=f.q('select');rate.value='pickup';rate.fire('change');match(f.text,/Payable total£3.00/);
 for(const state of ['ORDERS_PAUSED','OPEN']){
  f.view.apparitionStoreState={state};emit(f.view,'apparition:store-status');await flush();
  assert.equal(f.id('checkout-submit').disabled,state!=='OPEN');match(f.text,/Payable total£3.00/);
 }
 assert.equal(f.log.requests.length,1);assert.equal(f.local.writes,0);quiet(f);
});
const record=wiring=>({schemaVersion:3,kitType:'les-paul',kitName:'Fixture',configuration:{wiring},
 specification:{},pricing:{currency:'GBP',lines:[{price:500}],total:500}});
const kit=wiring=>({id:'kit',product:'les-paul',quantity:1,configuration:{wiring},record:record(wiring)});
const pack={id:'pack',product:'bundle',ruleId:'aaaa1111-1234-1234-1234-123456789abc',quantity:1,name:'Fixture pack'};
const serial=item=>JSON.stringify({version:1,items:[item]});
for(const [item,replacement] of [[kit('modern'),kit('classic')],[pack,{...pack,quantity:2}]]){
 test(item.product+' stale removal rejected and confirmed removal still possible',async()=>{
  const f=frame('basket',serial(item));await f.start();
  const label=item.product==='bundle'?'Remove offer':'Remove item';
  f.local.entries.set(basketKey,serial(replacement));f.button(label).click();
  assert.equal(f.local.writes,0);assert.equal(image(f),serial(replacement));
  f.button(label).click();assert.deepEqual(saved(f),[]);assert.equal(f.local.writes,1);quiet(f);
 });
}
test('storage denial between display and quantity change preserves data and permits retry',async()=>{
 const blob=await detail(),f=frame('basket',blob);await f.start();
 const input=f.id('quantity-'+saved(f)[0].id);f.local.readFail=true;
 input.value='2';input.fire('change');assert.equal(image(f),blob);assert.equal(f.local.writes,0);
 match(f.id('basket-status').textContent,/cannot read/);
 f.local.readFail=false;input.value='2';input.fire('change');assert.equal(saved(f)[0].quantity,2);
 assert.equal(f.local.writes,1);quiet(f);
});
test('legacy kit reconstructed with new timestamp is still removable',async()=>{
 const f=frame('basket',serial({id:'kit',product:'les-paul',quantity:1,configuration:{wiring:'modern'}}));
 await f.start();match(f.text,/older basket entry/);f.button('Remove item').click();
 assert.deepEqual(saved(f),[]);quiet(f);
});
test('an empty delivery selection cannot invalidate the mounted quote',async()=>{
 const f=frame('checkout',await detail());await f.start();
 const rate=f.q('select');rate.value='';rate.fire('change');
 assert.equal(rate.value,'standard');match(f.text,/Payable total£4.99/);
 assert.equal(f.log.requests.length,1);quiet(f);
});
test('mixed basket retains its component reference, saved kit and pack on a row edit',async()=>{
 const blob=await detail();const {items}=JSON.parse(blob);
 const f=frame('basket',JSON.stringify({version:1,items:[...items,kit('modern'),pack]}));await f.start();
 const input=f.id('quantity-'+items[0].id);input.value='2';input.fire('change');
 assert.deepEqual(saved(f),[{...items[0],quantity:2},kit('modern'),pack]);
 assert.equal(await counter(f),4);quiet(f);
});
