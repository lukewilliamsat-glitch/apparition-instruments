import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,part,basketKey,authKey,qr,marker,quote,session,defer,flush,emit} from './fixture-0345.mjs';
const pay=f=>f.id('checkout-submit'),code='APPARITION10';
function state(f,value){f.view.apparitionStoreState={state:value};f.view.fire('apparition:store-status')}
const returned=f=>emit(f.view,'pageshow',{persisted:true});
const active=f=>{
 f.actions.offer=()=>true;f.tab.setItem(qr,Date.now()+50000);
 f.auth.getSession=()=>session();f.actions.quote=body=>quote(body.items[0].quantity,body.code===code?50:0);
 f.actions.create=()=>({totalPence:649,url:'/synthetic-handoff'});
};
test('guest checkout sends the quoted delivery and ordinary item, without a token',async()=>{
 const f=fixture();await f.start();assert.ok(!pay(f).disabled);assert.match(f.text,/Payable total£6.99/);
 f.submit();await flush();const [{body,opts}]=f.log.creates;
 assert.equal(body.items[0].sku,'DEMO');assert.equal(body.expectedDeliveryPence,199);
 assert.equal(body.deliveryMethod,'standard');assert.equal(body.code,null);assert.equal(opts.accessToken,null);
 assert.equal(f.log.nav.length,1);assert.equal(f.local.writes,0);
});
test('native method change refreshes payable total and submission uses zero delivery',async()=>{
 const f=fixture();await f.start();const select=f.q('select');select.value='pickup';select.fire('change');
 assert.match(f.text,/Payable total£5.00/);assert.match(f.text,/Fixture pickup/);
 f.actions.create=()=>({totalPence:500,url:'/synthetic-handoff'});f.submit();await flush();
 assert.equal(f.log.creates[0].body.expectedDeliveryPence,0);assert.equal(f.log.nav.length,1);
});
test('ordinary signed-in checkout uses the current session',async()=>{
 const f=fixture();f.auth.getSession=()=>session('two');await f.start();f.submit();await flush();
 assert.equal(f.log.creates[0].opts.accessToken,'stub-two');assert.equal(f.log.offers,0);
});
test('no handoff on a session error, retry is usable',async()=>{
 const f=fixture();await f.start();f.auth.getSession=()=>({error:Error('fixture')});f.submit();await flush();
 assert.equal(f.log.creates.length,0);assert.ok(!pay(f).disabled);assert.match(f.text,/session could not/);
});
test('store pause and reopen respect the existing gate',async()=>{
 const f=fixture();await f.start();state(f,'ORDERS_PAUSED');assert.ok(pay(f).disabled);f.submit();
 assert.equal(f.log.creates.length,0);state(f,'OPEN');assert.ok(!pay(f).disabled);
});
for(const event of ['basket','silent edit','empty','pause','auth','read denied']){
 test(event+' during session lookup stops the outgoing checkout request',async()=>{
  const f=fixture(),pending=defer();await f.start();f.auth.getSession=()=>pending.promise;
  f.submit();assert.ok(pay(f).disabled);
  if(event==='basket')f.basket([part(2)]);
  if(event==='silent edit')f.basket([part(2)],false);
  if(event==='empty')f.basket([]);
  if(event==='pause')state(f,'ORDERS_PAUSED');
  if(event==='auth')emit(f.view,'storage',{key:authKey});
  if(event==='read denied')f.local.readFail=true;
  pending.resolve(session());await flush();assert.equal(f.log.creates.length,0);
  assert.equal(f.log.nav.length,0);
  if(event==='basket'||event==='silent edit')assert.match(f.text,/Payable total£11.99/);
  if(event==='empty')assert.match(f.text,/basket is waiting/i);
  if(event==='read denied')assert.ok(!pay(f));
 });
}
test('duplicate submissions during preparation and while leaving are ignored',async()=>{
 const f=fixture(),pending=defer();await f.start();f.actions.create=()=>pending.promise;
 f.submit();f.submit();await flush();f.submit();assert.equal(f.log.creates.length,1);
 pending.resolve({url:'/synthetic-handoff',totalPence:699});await flush();
 f.submit();await flush();assert.equal(f.log.creates.length,1);assert.equal(f.log.nav.length,1);
});
test('return from checkout obtains a fresh ordinary quote before another submit',async()=>{
 const f=fixture();await f.start();f.submit();await flush();returned(f);await flush();
 assert.equal(f.log.requests.length,2);assert.ok(!pay(f).disabled);
 f.submit();await flush();assert.notEqual(f.log.creates[0].body.requestId,f.log.creates[1].body.requestId);
});
test('back-forward cache invalidates an ordinary quote even without prior submit',async()=>{
 const f=fixture();await f.start();const p=defer();f.actions.quote=()=>p.promise;returned(f);
 assert.ok(!pay(f));p.resolve(quote());await flush();assert.ok(!pay(f).disabled);
});
for(const event of ['basket','pause','auth','read denied','total mismatch','assignment failure','timeout']){
 test('uncertain outcome stays locked after '+event,async()=>{
  const f=fixture(),pending=defer();await f.start();f.actions.create=()=>pending.promise;
  f.submit();await flush();assert.equal(f.log.creates.length,1);
  if(event==='basket')f.basket([part(2)]);
  if(event==='pause')state(f,'ORDERS_PAUSED');
  if(event==='auth')emit(f.view,'storage',{key:authKey});
  if(event==='read denied')f.local.readFail=true;
  if(event==='assignment failure')f.location.assign=()=>{throw Error('denied')};
  if(event==='timeout')pending.reject(Object.assign(Error('late'),{name:'TimeoutError'}));
  else pending.resolve({url:'/synthetic-handoff',totalPence:event==='total mismatch'?700:699});
  await flush();assert.equal(f.log.nav.length,0);assert.ok(pay(f).disabled);assert.match(f.text,/unconfirmed/i);
  returned(f);f.submit();await flush();assert.equal(f.log.creates.length,1);
 });
}
test('explicit rejection without an ambiguous result allows retry with the same key',async()=>{
 const f=fixture();await f.start();f.actions.create=()=>{throw Error('fixture rejected')};
 f.submit();await flush();assert.ok(!pay(f).disabled);f.submit();await flush();
 assert.equal(f.log.creates.length,2);assert.equal(f.log.creates[0].body.requestId,f.log.creates[1].body.requestId);
});
for(const result of ['success','error']){
 test('older '+result+' cannot replace a newer basket quote',async()=>{
  const f=fixture(),d=defer();f.actions.quote=b=>b.items[0].quantity===1?d.promise:quote(2);
  await f.start();f.basket([part(2)]);await flush();assert.match(f.text,/Payable total£11.99/);
  if(result==='success')d.resolve(quote());else d.reject(Error('late error'));await flush();
  assert.match(f.text,/Payable total£11.99/);assert.ok(!f.text.includes('late error'));assert.equal(f.log.requests.length,2);
 });
}
test('quote arriving after silent basket change refreshes instead of hanging',async()=>{
 const f=fixture(),d=defer();f.actions.quote=b=>b.items[0].quantity===1?d.promise:quote(2);
 await f.start();f.basket([part(2)],false);d.resolve(quote());await flush();
 assert.match(f.text,/Payable total£11.99/);assert.equal(f.log.requests.length,2);
});
test('detached form cannot reuse an old quote after repricing',async()=>{
 const f=fixture();await f.start();const form=pay(f).parentElement;
 f.apply('NEW');await flush();assert.ok(!form.isConnected);f.submit(form);await flush();
 assert.equal(f.log.creates.length,0);
});
test('restoring a basket after temporary read failure retrieves a fresh quote',async()=>{
 const f=fixture();await f.start();f.local.readFail=true;f.view.fire('apparition:basket-changed');
 assert.ok(!pay(f));f.local.readFail=false;f.view.fire('apparition:basket-changed');await flush();
 assert.equal(f.log.requests.length,2);assert.ok(pay(f));
});
for(const variation of ['no delivery','negative delivery','duplicate delivery','invalid line','missing id','inconsistent subtotal']){
 test('cannot pay with '+variation,async()=>{
  const f=fixture(),v=quote();
  if(variation==='no delivery')v.delivery=[];
  if(variation==='negative delivery')v.delivery[0].price=-1;
  if(variation==='duplicate delivery')v.delivery[1].id=v.delivery[0].id;
  if(variation==='invalid line')v.lines[0].lineMinor++;
  if(variation==='missing id')delete v.quoteId;
  if(variation==='inconsistent subtotal')v.subtotalMinor++;
  f.actions.quote=()=>v;await f.start();assert.ok(!pay(f));assert.ok(f.button('Retry delivery estimate'));
  f.actions.quote=()=>quote();f.button('Retry delivery estimate').click();await flush();assert.ok(pay(f));
 });
}
test('no quote or payment for missing catalogue item, basket remains intact',async()=>{
 const f=fixture();f.basket([part(1,'missing')]);await f.start();assert.ok(!pay(f));
 assert.match(f.text,/unavailable/i);assert.equal(f.log.requests.length,0);assert.equal(f.local.writes,0);
});
test('legacy kit still requires explicit builder review',async()=>{
 const f=fixture();f.basket([{product:'les-paul',id:'old',configuration:{},quantity:1}]);await f.start();
 assert.ok(!pay(f));assert.match(f.text,/resave older/);assert.equal(f.log.creates.length,0);
});
for(const availability of [false,null]){
 test('paused or unreachable offer '+availability+' does not route to registration',async()=>{
  const f=fixture();f.actions.offer=()=>availability;f.tab.setItem(qr,Date.now()+60000);await f.start();
  assert.equal(f.log.sessions,0);assert.equal(f.log.requests.length,0);assert.ok(!pay(f));assert.ok(!f.q('.welcome-account-panel'));
  f.button('Continue without discount').click();await flush();assert.ok(pay(f));assert.equal(f.log.requests[0].payload.code,null);
 });
}
test('mock active code requires guest verification and skip remains guest',async()=>{
 const f=fixture();active(f);f.auth.getSession=()=>session(null);await f.start();
 assert.ok(!pay(f));const link=f.q('.welcome-account-panel a');assert.equal(link.href,'/account/?welcome=signup');
 link.click();assert.ok(f.local.getItem(marker));f.button('Continue without discount').click();await flush();
 assert.equal(f.local.getItem(marker),null);assert.equal(f.tab.getItem(qr),null);
 f.auth.getSession=()=>session();f.submit();await flush();assert.equal(f.log.creates[0].opts.accessToken,null);
});
test('mock active code and matching signed-in owner use the returned quote',async()=>{
 const f=fixture();active(f);await f.start();assert.match(f.text,/Savings£0.50/);assert.match(f.text,/Payable total£6.49/);
 assert.equal(f.log.requests[0].headers.Authorization,'Bearer stub-one');f.submit();await flush();
 const {body,opts}=f.log.creates[0];assert.equal(opts.accessToken,'stub-one');assert.equal(body.code,code);assert.equal(body.quoteId,quote().quoteId);
 assert.equal(f.log.nav.length,1);
});
test('changed owner before submit cannot reuse mock welcome quote',async()=>{
 const f=fixture();active(f);await f.start();f.auth.getSession=()=>session('two');f.submit();await flush();
 assert.equal(f.log.creates.length,0);assert.equal(f.log.requests.length,2);assert.equal(f.log.requests[1].headers.Authorization,'Bearer stub-two');
});
test('stale availability cannot apply a removed code',async()=>{
 const f=fixture(),d=defer();active(f);f.actions.offer=()=>d.promise;await f.start();
 f.button('Remove code').click();await flush();d.resolve(true);await flush();
 assert.equal(f.log.sessions,0);assert.equal(f.log.requests.length,1);assert.equal(f.log.requests[0].payload.code,null);
});
test('server rejection for a bundle plus mock code is respected without stacking',async()=>{
 const f=fixture();active(f);f.basket([{id:'pack',product:'bundle',ruleId:'aaaa1111-1234-1234-1234-123456789abc',name:'Test pack',quantity:1}]);
 f.actions.quote=body=>body.code?{status:409,message:'cannot combine'}:quote();await f.start();
 assert.ok(!pay(f));assert.match(f.text,/code is unavailable/);f.button('Remove code').click();await flush();
 assert.equal(f.log.requests[1].payload.code,null);assert.equal(f.log.requests[1].payload.items[0].product,'bundle');
 assert.match(f.text,/Payable total£6.99/);assert.equal(f.log.creates.length,0);
});
test('a second code replaces the first without accumulating discounts',async()=>{
 const f=fixture();active(f);await f.start();f.apply(' another ');await flush();
 assert.deepEqual(f.log.requests.map(r=>r.payload.code),[code,'ANOTHER']);assert.ok(!f.text.includes('Savings'));
});
test('zero discount does not acknowledge a mock welcome code',async()=>{
 const f=fixture();active(f);f.actions.quote=()=>quote();await f.start();assert.ok(!pay(f));assert.ok(f.button('Remove code'));
});
test('auth rejection routes to verification, no checkout',async()=>{
 const f=fixture();active(f);f.actions.quote=()=>({status:401,message:'fixture'});await f.start();
 assert.ok(f.q('.welcome-account-panel'));assert.ok(!pay(f));assert.equal(f.log.creates.length,0);
});
test('public verified query does not grant eligibility',async()=>{
 const f=fixture('checkout','?welcome=verified&other=yes');await f.start();
 assert.equal(f.log.requests[0].payload.code,null);assert.equal(f.location.search,'?other=yes');assert.equal(f.log.offers,0);
});
test('manual entry hint survives unavailable history',async()=>{
 const f=fixture('checkout','?welcome=manual');f.history.replaceState=()=>{throw Error('blocked')};await f.start();
 assert.match(f.text,/Enter APPARITION10/);assert.ok(pay(f));assert.equal(f.log.requests[0].payload.code,null);
});
test('enhanced delivery cards mirror selection, total and disabled controls',async()=>{
 const f=fixture();await f.start();await f.enhance();
 const rates=f.doc.querySelectorAll('.cv-rate');assert.equal(rates.length,2);
 rates[1].click();f.repaint();assert.equal(f.q('select').value,'pickup');
 assert.equal(rates[1].getAttribute('aria-pressed'),'true');assert.match(f.q('.cv-due').textContent,/£5.00/);
 const pending=defer();f.actions.create=()=>pending.promise;f.submit();f.repaint();assert.ok(rates.every(r=>r.disabled));
 rates[0].click();assert.equal(f.q('select').value,'pickup');pending.resolve({totalPence:500,url:'/mock'});await flush();
 assert.equal(f.log.creates[0].body.deliveryMethod,'pickup');
});
test('an unreadable basket discovered at submission retires the displayed payment form',async()=>{
 const f=fixture();await f.start();f.local.entries.set(basketKey,'{');f.submit();await flush();
 assert.equal(f.log.creates.length,0);assert.ok(!pay(f));assert.ok(f.button('Reset saved basket'));
});
test('legacy kits do not request a quote for a snapshot that must be resaved',async()=>{
 const f=fixture();f.basket([{product:'les-paul',id:'old',configuration:{},quantity:1}]);await f.start();
 assert.equal(f.log.requests.length,0);assert.match(f.text,/resave older/);
});
test('unchanged saved kit record passes through quote and checkout unchanged',async()=>{
 const f=fixture(),record={schemaVersion:3,kitType:'les-paul',kitName:'Fixture',configuration:{wiring:'modern'},specification:{},pricing:{currency:'GBP',lines:[{price:500}],total:500}};
 const basket=[{product:'les-paul',id:'saved',record,quantity:1}];f.basket(basket);await f.start();
 f.submit();await flush();assert.deepEqual(f.log.requests[0].payload.items[0].record,record);
 assert.deepEqual(f.log.creates[0].body.items[0].record,record);assert.equal(f.local.writes,0);
});
test('recovered account return and mock code are rechecked before creating a checkout',async()=>{
 const start=fixture();active(start);start.auth.getSession=()=>session(null);await start.start();
 start.q('.welcome-account-panel a').click();
 const a=fixture('account','?welcome=signup');a.local.entries.set(marker,start.local.getItem(marker));a.auth.getSession=()=>session();
 a.auth.getUser=()=>({data:{user:session().data.session.user}});await a.start();
 assert.deepEqual(a.log.nav,['/checkout/?welcome=verified']);assert.equal(a.local.getItem(marker),null);
 const next=fixture('checkout',new URL(a.log.nav[0],a.location).search);
 next.tab.entries.set(qr,a.tab.getItem(qr));next.actions.offer=()=>false;await next.start();
 assert.equal(next.log.offers,1);assert.equal(next.log.creates.length,0);assert.ok(!pay(next));
 assert.equal(next.local.getItem(basketKey),start.local.getItem(basketKey));
});
test('failed verification storage prevents automatic navigation',async()=>{
 const f=fixture();active(f);f.auth.getSession=()=>session(null);await f.start();f.local.writeFail=true;
 assert.ok(emit(f.q('.welcome-account-panel a'),'click').prevented);assert.match(f.text,/Allow site storage/);
});
test('expired preference on cached return removes the code and obtains ordinary pricing',async()=>{
 const f=fixture();active(f);await f.start();f.tab.setItem(qr,Date.now()-5);returned(f);await flush();
 assert.equal(f.log.requests.at(-1).payload.code,null);assert.ok(!f.text.includes('Savings'));assert.match(f.text,/Payable total£6.99/);
});
test('auth change while checking an offer discards the previous owner result',async()=>{
 const f=fixture();active(f);const p=defer();let n=0;f.actions.quote=()=>++n===1?p.promise:quote(1,40);
 await f.start();f.auth.getSession=()=>session('two');emit(f.view,'storage',{key:authKey});await flush();
 p.resolve(quote(1,50));await flush();assert.match(f.text,/Savings£0.40/);assert.ok(!f.text.includes('£0.50'));
 assert.equal(f.log.requests.at(-1).headers.Authorization,'Bearer stub-two');
});
test('unrelated storage events do not repeat the current quote',async()=>{
 const f=fixture();await f.start();emit(f.view,'storage',{key:'other'});await flush();assert.equal(f.log.requests.length,1);
});
test('cancel and success query text cannot mark any order paid or erase a basket',async()=>{
 for(const outcome of ['success','cancel']){
  const f=fixture('checkout','?checkout='+outcome);await f.start();
  assert.equal(f.log.creates.length,0);assert.equal(f.local.writes,0);assert.match(f.text,/not marked Paid|Pending and Unpaid/);
 }
});
const syntheticReference=['cs','live','SyntheticOnly'].join('_');
for(const result of ['unpaid','paid','refunded','partially_refunded','unavailable','malformed']){
 test('offline status display '+result+' preserves the basket and handles preference markers',async()=>{
  const f=fixture('checkout/success','?session_id='+syntheticReference);
  f.local.setItem(marker,'fixture');f.tab.setItem(qr,'fixture');const saved=f.local.getItem(basketKey);
  f.actions.receipt=()=>{if(result==='unavailable')throw Error('offline');return {paymentStatus:result,reference:result==='malformed'?'invalid':'AI-000000'}};
  await f.start();assert.equal(f.log.statusReads,1);assert.equal(f.log.creates.length,0);
  assert.equal(f.local.getItem(basketKey),saved);const terminal=['paid','refunded','partially_refunded'].includes(result);
  assert.equal(f.local.getItem(marker)===null,terminal);assert.equal(f.tab.getItem(qr)===null,terminal);
  assert.equal(f.id('order-heading').textContent==='ORDER CONFIRMED',result==='paid');
 });
}
test('invalid success callback never initiates a status check',async()=>{
 const f=fixture('checkout/success','?session_id=bad');await f.start();assert.equal(f.log.statusReads,0);assert.match(f.text,/not been confirmed/);
});
test('inconsistent saved kit never silently recalculates or starts a quote',async()=>{
 const f=fixture();const record={schemaVersion:3,kitType:'les-paul',configuration:{},specification:{},pricing:{currency:'GBP',total:500,lines:[{price:400}]}};
 f.basket([{id:'test',product:'les-paul',quantity:1,record}]);await f.start();
 assert.match(f.text,/not been recalculated/);assert.equal(f.local.writes,0);assert.equal(f.log.requests.length,0);
});
for(const variant of ['changed price','removed','different basket']){
 test('cached return on '+variant+' uses only a current matching delivery option',async()=>{
  const f=fixture();await f.start();const select=f.q('select');select.value='pickup';select.fire('change');
  const next=quote(variant==='different basket'?2:1);next.delivery[1].price=119;
  if(variant==='different basket')f.basket([part(2)],false);
  if(variant==='removed')next.delivery.pop();
  f.actions.quote=()=>next;returned(f);await flush();
  assert.equal(f.q('select').value,variant==='changed price'?'pickup':'standard');
  assert.ok(f.text.includes('Payable total£'+({'changed price':'6.19',removed:'6.99','different basket':'11.99'})[variant]));
 });
}
