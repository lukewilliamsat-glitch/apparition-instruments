// Node 24. Use the existing isolated account controller and delayed
// synthetic provider. Never call a live auth service or place an order.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,user,session,flush,defer} from './fixture-0345.mjs';

const fields=['account-signed-in','account-recovery','account-signed-out'];
function visible(f,section){
 assert.deepEqual(fields.filter(k=>!f.id(k).hidden),[section]);
 assert.deepEqual(f.log.nav,[]);assert.equal(f.log.emails,0);
 assert.equal(f.log.creates.length+f.log.requests.length,0);
}
async function pending(){
 const f=fixture('account','?code=fixture'),gate=defer();
 f.auth.getSession=()=>gate.promise;
 f.auth.getUser=()=>({data:{user:user('latest')}});
 f.actions.orders=()=>[{reference:'FIXTURE-LATEST',createdAt:'2026-12-23',totalPence:500,status:'completed'}];
 const boot=f.start();await flush();
 return {f,gate,boot};
}
for(const event of ['SIGNED_IN','PASSWORD_RECOVERY','TOKEN_REFRESHED']){
 for(const response of ['empty','rejected','error','older']){
  test(event+' survives delayed '+response+' initial snapshot',async()=>{
   const {f,gate,boot}=await pending();
   f.fireAuth(event,user('latest'));f.drain();await flush();
   const section=event==='PASSWORD_RECOVERY'?'account-recovery':'account-signed-in';
   visible(f,section);
   const identities=[...f.log.identities];
   if(response==='rejected')gate.reject(Error('Synthetic startup failure'));
   else if(response==='error')gate.resolve({error:Error('Synthetic provider error')});
   else gate.resolve(session(response==='older'?'previous':null));
   await boot;
   visible(f,section);assert.equal(f.location.search,'');
   assert.deepEqual(f.log.identities,identities);
   if(section==='account-signed-in'){
    assert.equal(f.id('account-email').textContent,user('latest').email);
    assert.match(f.id('my-orders-list').textContent,/FIXTURE-LATEST/);
   }else assert.equal(f.id('my-orders-list').textContent,'');
   f.fireAuth('SIGNED_OUT');visible(f,'account-signed-out');
   assert.equal(f.id('account-email').textContent,'');
   assert.equal(f.id('my-orders-list').textContent,'');
  });
 }
}
for(const next of ['SIGNED_OUT','unverified','error']){
 test('newer '+next+' cannot be undone by a previous session',async()=>{
  const {f,gate,boot}=await pending();
  if(next==='SIGNED_OUT')f.fireAuth('SIGNED_OUT');
  else{
   f.auth.getUser=()=>next==='error'?{error:Error('Unavailable')}:{data:{user:user('pending',false)}};
   f.fireAuth('SIGNED_IN',user('pending',false));f.drain();await flush();
  }
  visible(f,'account-signed-out');
  f.auth.getUser=()=>({data:{user:user('previous')}});
  gate.resolve(session('previous'));await boot;
  visible(f,'account-signed-out');
  assert.equal(f.id('account-email').textContent,'');
 });
}
for(const event of ['SIGNED_IN','PASSWORD_RECOVERY']){
 for(const timing of ['queued','verifying']){
  test(event+' wins when the initial session arrives while '+timing,async()=>{
   const {f,gate,boot}=await pending(),verified=defer();
   let checks=0;
   f.auth.getUser=()=>{checks++;return verified.promise};
   f.fireAuth(event,user('latest'));
   if(timing==='verifying'){f.drain();await flush()}
   gate.resolve(session(null));await boot;
   if(timing==='queued')f.drain();
   verified.resolve({data:{user:user('latest')}});await flush();
   visible(f,event==='SIGNED_IN'?'account-signed-in':'account-recovery');
   assert.equal(checks,1);assert.equal(f.id('account-error').textContent,'');
  });
 }
}
test('old expired callback must not relabel signout after a delayed order list',async()=>{
 const f=fixture('account','?error_code=otp_expired'),wait=defer();
 f.auth.getSession=()=>session('latest');
 f.auth.getUser=()=>({data:{user:user('latest')}});
 f.actions.orders=()=>wait.promise;
 const boot=f.start();await flush();
 visible(f,'account-signed-in');f.fireAuth('SIGNED_OUT');
 wait.resolve([]);await boot;
 visible(f,'account-signed-out');assert.equal(f.id('account-error').textContent,'');
});
test('ordinary expired callback on an existing session still explains the link',async()=>{
 const f=fixture('account','?error_code=otp_expired');
 f.auth.getSession=()=>session('latest');f.auth.getUser=()=>({data:{user:user('latest')}});
 await f.start();visible(f,'account-signed-in');assert.match(f.id('account-error').textContent,/expired/);
});
// Drive the account HTML's real bootstrap as well as the controller above.
// The order transport can only see synthetic fixture identities.
for(const outcome of ['empty','error','rejected','older']){
 test('bootstrap keeps latest collection and makes one synthetic order read after '+outcome,async()=>{
  const f=fixture('account'),gate=defer();let calls=0;
  f.auth.getSession=()=>++calls===1?gate.promise:session('latest');
  f.auth.getUser=()=>({data:{user:user('latest')}});
  await f.bootAccount();assert.equal(calls,1);
  f.fireAuth('SIGNED_IN',user('latest'));f.drain();await flush();
  visible(f,'account-signed-in');assert.deepEqual(f.log.identities,['latest']);
  if(outcome==='rejected')gate.reject(Error('Fixture unavailable'));
  else if(outcome==='error')gate.resolve({error:Error('Fixture unavailable')});
  else gate.resolve(session(outcome==='older'?'previous':null));
  await flush();visible(f,'account-signed-in');
  assert.deepEqual(f.log.identities,['latest']);assert.equal(f.log.views.length,1);
  assert.equal(f.id('account-email').textContent,user('latest').email);
  f.fireAuth('SIGNED_OUT');assert.deepEqual(f.log.identities,['latest',null]);
  visible(f,'account-signed-out');
 });
}
for(const confirmed of [true,false]){
 test('provider initial event during startup, verified '+confirmed,async()=>{
  const {f,gate,boot}=await pending();
  f.auth.getUser=()=>({data:{user:user('latest',confirmed)}});
  f.fireAuth('INITIAL_SESSION',user('latest',confirmed));gate.resolve(session('latest'));await boot;
  visible(f,confirmed?'account-signed-in':'account-signed-out');
  assert.equal(f.id('account-email').textContent,confirmed?user('latest').email:'');
 });
}
test('recovery followed immediately by refresh cannot show order history',async()=>{
 const {f,gate,boot}=await pending();
 f.fireAuth('PASSWORD_RECOVERY',user('latest'));f.fireAuth('TOKEN_REFRESHED',user('latest'));
 f.drain();await flush();visible(f,'account-recovery');
 gate.resolve(session(null));await boot;visible(f,'account-recovery');
 assert.equal(f.id('my-orders-list').textContent,'');assert.equal(f.id('account-email').textContent,'');
});
test('initial lookup completing during a newer pending sign-in cannot start a second verification',async()=>{
 const {f,gate,boot}=await pending(),verification=defer();
 let checks=0;f.auth.getUser=()=>{checks++;return verification.promise};
 f.fireAuth('SIGNED_IN',user('latest'));f.drain();await flush();
 gate.resolve(session('previous'));await flush();const observed=checks;
 verification.resolve({data:{user:user('latest')}});await boot;await flush();
 assert.equal(observed,1);visible(f,'account-signed-in');
});
