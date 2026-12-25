import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,user,session,marker,qr,flush,defer} from './fixture-0345.mjs';
const account=(path='')=>fixture('account',path);
const signed=(f,id='one',verified=true)=>{
 f.auth.getSession=()=>session(id);f.auth.getUser=()=>({data:{user:user(id,verified)}});
};
function mark(f){f.local.setItem(marker,Date.now()+50000)}
function fill(f,id='signin-form'){
 const form=f.id(id);for(const [k,field] of Object.entries(form.elements))field.value=k==='email'?user().email:'synthetic';
 return form;
}
const rows=[{reference:'TEST-ROW',createdAt:'2026-01-01',totalPence:500,status:'completed'}];
test('guest start and verified account view',async()=>{
 const f=account();await f.start();assert.ok(!f.id('account-signed-out').hidden);
 signed(f);f.actions.orders=async()=>rows;await f.app.refreshIdentity();
 assert.match(f.text,/TEST-ROW/);assert.equal(f.id('account-email').textContent,user().email);assert.ok(!f.id('account-signed-in').hidden);
});
test('unconfirmed account cannot return to checkout or load orders',async()=>{
 const f=account('?welcome=signin');signed(f,'one',false);mark(f);let n=0;f.actions.orders=()=>{n++;return []};
 await f.start();assert.equal(f.log.nav.length,0);assert.equal(n,0);assert.match(f.text,/Confirm your email/);
});
for(const suffix of ['?error_code=otp_expired','#error=access_denied&error_code=otp_expired','?code=fixture','?error=denied']){
 test('guest callback '+suffix+' is explained and cleared',async()=>{
  const f=account(suffix);await f.start();assert.ok(!f.id('account-error').hidden);
  if(suffix.includes('expired')){assert.match(f.text,/expired/);assert.ok(!f.id('confirmation-help').hidden)}
  assert.equal(f.location.hash+f.location.search,'');assert.equal(f.log.nav.length,0);
 });
}
test('expired link does not silently redirect an existing signed-in user',async()=>{
 const f=account('?error_code=otp_expired');signed(f);mark(f);await f.start();
 assert.match(f.text,/expired.*already signed in/);assert.equal(f.log.nav.length,0);
});
test('expired callback remains usable when history cleanup is blocked',async()=>{
 const f=account('#error_code=otp_expired');f.history.replaceState=()=>{throw Error('blocked')};
 await f.start();assert.match(f.text,/expired/);assert.ok(!f.id('account-signed-out').hidden);
});
test('callback cleanup keeps unrelated history state',async()=>{
 const f=account('?code=fixture');await f.start();assert.equal(f.history.state?.test,true);
});
test('verified callback restores short-lived preference once, ignores caller destination',async()=>{
 const f=account('?code=demo&next=/other/');mark(f);signed(f);await f.start();await f.app.refreshIdentity();
 assert.deepEqual(f.log.nav,['/checkout/?welcome=verified']);assert.equal(f.local.getItem(marker),null);assert.ok(f.tab.getItem(qr));
});
test('verified return falls back to manual when tab storage is blocked',async()=>{
 const f=account('?welcome=signin');mark(f);signed(f);f.tab.writeFail=true;await f.start();
 assert.deepEqual(f.log.nav,['/checkout/?welcome=manual']);assert.equal(f.tab.getItem(qr),null);
});
test('expired return preference never redirects',async()=>{
 const f=account('?welcome=signin');signed(f);f.local.setItem(marker,Date.now()-10);await f.start();
 assert.equal(f.log.nav.length,0);assert.equal(f.local.getItem(marker),null);
});
test('recovery callback cannot resume welcome offer',async()=>{
 const f=account('?code=fixture&type=recovery');mark(f);signed(f);await f.start();assert.equal(f.log.nav.length,0);assert.equal(f.tab.getItem(qr),null);
});
test('blocked local storage leaves a manual account path',async()=>{
 const f=account('?welcome=signup');Object.defineProperty(f.view,'localStorage',{get(){throw Error('denied')}});
 await f.start();assert.equal(f.log.nav.length,0);assert.match(f.text,/automatic return has ended/);
});
test('order response after signout stays cleared',async()=>{
 const f=account(),d=defer();await f.start();signed(f);f.actions.orders=()=>d.promise;
 const run=f.app.refreshIdentity();await flush();f.fireAuth('SIGNED_OUT');d.resolve(rows);await run;
 assert.ok(!f.text.includes('TEST-ROW'));assert.equal(f.id('account-email').textContent,'');
});
for(const event of ['SIGNED_IN','PASSWORD_RECOVERY']){
 test('order response in the gap before deferred '+event+' cannot render',async()=>{
  const f=account(),d=defer();await f.start();signed(f);f.actions.orders=()=>d.promise;
  const run=f.app.refreshIdentity();await flush();f.fireAuth(event,user('other'));d.resolve(rows);await run;
  assert.ok(!f.text.includes('TEST-ROW'));assert.equal(f.id('account-email').textContent,'');
 });
}
test('previous order history is cleared if verification later fails',async()=>{
 const f=account();signed(f);f.actions.orders=async()=>rows;await f.start();assert.match(f.text,/TEST-ROW/);
 f.auth.getUser=()=>({error:Error('unavailable')});await f.app.refreshIdentity();
 assert.ok(!f.text.includes('TEST-ROW'));assert.equal(f.id('account-email').textContent,'');assert.ok(!f.id('account-signed-out').hidden);
});
test('a queued identity check cannot undo a later signout',async()=>{
 const f=account();await f.start();signed(f);f.fireAuth('SIGNED_IN',user());f.fireAuth('SIGNED_OUT');f.drain();await flush();
 assert.ok(f.id('account-signed-in').hidden);assert.equal(f.id('account-email').textContent,'');
});
test('rapid identity events show only the latest account',async()=>{
 const f=account();await f.start();signed(f,'two');let reads=0;f.actions.orders=async()=>{reads++;return rows};
 f.fireAuth('SIGNED_IN',user());f.fireAuth('SIGNED_IN',user('two'));f.drain();await flush();
 assert.equal(f.id('account-email').textContent,user('two').email);assert.equal(reads,1);
});
test('sign-in form ignores duplicate submit and clears fields on success',async()=>{
 const f=account();await f.start();signed(f);const d=defer();let count=0;
 f.auth.signInWithPassword=()=>{count++;return d.promise};const form=fill(f);
 f.submit(form);f.submit(form);assert.equal(count,1);d.resolve(session());await flush();
 assert.equal(form.elements.password.value,'');assert.ok(!f.id('account-signed-in').hidden);
});
test('signup and confirmation resend are single-flight and respect cooldown',async()=>{
 const f=account('?welcome=signup');mark(f);await f.start();const form=fill(f,'signup-form');
 f.submit(form);f.submit(form);await flush();assert.equal(f.log.emails,1);assert.ok(!f.id('account-confirmation').hidden);
 f.id('resend-confirmation').click();assert.equal(f.log.emails,1);
 signed(f);f.fireAuth('SIGNED_IN',user());f.drain();await flush();assert.equal(f.log.nav.length,0);
});
test('unconfirmed sign-in offers resend without exposing provider details',async()=>{
 const f=account();await f.start();f.auth.signInWithPassword=()=>({error:{code:'email_not_confirmed',message:'fixture detail'}});
 f.submit(fill(f));await flush();assert.ok(!f.id('confirmation-help').hidden);assert.ok(!f.text.includes('fixture detail'));
 assert.equal(f.id('confirmation-link-form').elements.email.value,user().email);
});
test('matching password and minimum length are still required',async()=>{
 const f=account();await f.start();const form=fill(f,'signup-form');form.elements.confirm.value='different';
 f.submit(form);await flush();assert.match(f.text,/do not match/);form.elements.password.value='x';f.submit(form);await flush();
 assert.match(f.text,/at least 8/);assert.equal(f.log.emails,0);
});
test('account guest link drops only preference markers',async()=>{
 const f=account('?welcome=signup');mark(f);f.tab.setItem(qr,Date.now()+50000);await f.start();f.id('welcome-guest').click();
 assert.equal(f.local.getItem(marker),null);assert.equal(f.tab.getItem(qr),null);assert.equal(f.local.entries.size,1);
});
for(const hash of ['#my-orders-title','#instrument-collection']){
 test('normal account anchor '+hash+' survives startup',async()=>{
  const f=account(hash);signed(f);await f.start();assert.equal(f.location.hash,hash);
 });
}
test('initial session lookup cannot undo a signout that finished first',async()=>{
 const f=account();signed(f);const d=defer();f.auth.getSession=()=>d.promise;
 const pending=f.start();await flush();f.fireAuth('SIGNED_OUT');d.resolve(session());await pending;
 assert.equal(f.id('account-email').textContent,'');assert.ok(f.id('account-signed-in').hidden);
});
test('account bootstrap opens collection only for verified users and releases it on signout',async()=>{
 const f=account();signed(f);f.actions.orders=async()=>rows;await f.bootAccount();
 assert.deepEqual(f.log.identities,['one']);assert.match(f.text,/TEST-ROW/);
 f.fireAuth('SIGNED_OUT');assert.deepEqual(f.log.identities,['one',null]);assert.ok(!f.text.includes('TEST-ROW'));
});
test('bootstrap captures an expired callback and leaves collection dormant',async()=>{
 const f=account('?error_code=otp_expired');await f.bootAccount();assert.match(f.text,/expired/);
 assert.equal(f.log.identities.length,0);assert.equal(f.log.views.length,0);
});
test('verified checkout callback completes before collection or order reads',async()=>{
 const f=account('?code=demo');mark(f);signed(f);await f.bootAccount();
 assert.deepEqual(f.log.nav,['/checkout/?welcome=verified']);assert.equal(f.log.views.length,0);assert.equal(f.log.identities.length,0);
});
test('order link uses a synthetic reference and opens the shipped summary and invoice link',async()=>{
 const f=account();signed(f);const row={...rows[0],reference:'AI-000000',pricing:{subtotal:500,delivery:199,total:699}};
 f.actions.orders=async()=>[row];await f.bootAccount();
 const next=new URL(f.id('my-orders-list').querySelector('a').href,f.location);assert.equal(next.pathname,'/account/order/');
 const g=fixture('account/order',next.search);signed(g);g.actions.detail=row;await g.bootAccount();
 assert.match(g.text,/£6.99/);assert.match(g.text,/Fulfilment complete/i);
 assert.equal(g.id('order-detail').querySelector('a').href,'/account/order/invoice/?reference=AI-000000');
});
for(const mode of ['guest','invalid','401','404']){
 test('order detail '+mode+' remains unavailable',async()=>{
  const f=fixture('account/order',mode==='invalid'?'?reference=unknown':'?reference=AI-000000');
  if(mode!=='guest')signed(f);f.actions.failure=Number(mode);await f.bootAccount();
  assert.match(f.id('order-status').textContent,/Sign in|not found/i);
  assert.equal(f.log.views.length,['401','404'].includes(mode)?1:0);assert.ok(!f.text.includes('Order summary'));
 });
}
