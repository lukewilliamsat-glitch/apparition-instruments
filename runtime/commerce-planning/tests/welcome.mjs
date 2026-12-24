// Test the shipped modules directly. No network transports or provider calls.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mark,marked,storageFor,forgetOffer,matches,accountPath,callbackFlags,welcomeAccountIntent,
 completeAccountReturn,accountReturnMarker as account,qrMarker as qr} from '../../../static/commercial/welcome.mjs';
const store=()=>{
 const map=new Map();
 return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k),map};
};
const local=store(),tab=store(),newTab=store(),anotherBrowser=store();
const origin='https://apparitioninstruments.co.uk';
const blocked={get localStorage(){throw Error('denied');}};
assert.equal(storageFor(blocked,'localStorage'),undefined);
assert.equal(mark(undefined,qr),false);
assert.equal(marked(undefined,account),false);
assert.equal(matches(' apparition10 '),true);
assert.equal(matches('APPARITION101'),false);
assert.throws(()=>accountPath('//other.example/'));
assert.equal(accountPath('signin'),'/account/?welcome=signin');
assert.equal(accountPath('signup'),'/account/?welcome=signup');
for(const [key,duration] of [[qr,3600000],[account,86400000]]){
 mark(tab,key,500);assert.equal(marked(tab,key,500),true);assert.equal(marked(tab,key,duration+499),true);
 assert.equal(marked(tab,key,duration+500),false);assert.equal(tab.map.has(key),false);
 for(const bad of ['Infinity','NaN',String(duration+501),'-1','{bad}',null]){
  tab.setItem(key,bad);assert.equal(marked(tab,key,500),false);
 }
}
mark(tab,qr);mark(local,account);
const intent=(suffix,storage=local)=>welcomeAccountIntent(origin+'/account/'+suffix,storage);
assert.deepEqual(intent('?welcome=signup'),{pending:true,view:'signup'});
assert.equal(intent('?code=fixture').pending,true);
assert.equal(intent('?code=fixture',anotherBrowser).pending,false);
for(const bad of ['','?welcome=verified','?code=bad&error=failed','?code=bad#error_code=otp_expired',
 '?welcome=signin&error_description=denied','?code=bad&type=recovery','?welcome=signup#type=recovery']){
 assert.equal(intent(bad).pending,false,bad);
}
const flags=callbackFlags(origin+'/account/?code=fixture');
assert.deepEqual(flags,{code:true,failed:false,expired:false,recovery:false});
assert.equal(welcomeAccountIntent(origin+'/account/',local,flags).pending,true);
assert.equal(callbackFlags(origin+'/account/#error=access_denied&error_code=otp_expired').expired,true);
const visited=[],nav={assign:url=>visited.push(url)};
assert.equal(completeAccountReturn(local,nav,false,false,newTab),false);
assert.equal(completeAccountReturn(local,nav,true,true,newTab),false);
assert.equal(completeAccountReturn(anotherBrowser,nav,true,false,newTab),false);
assert.equal(completeAccountReturn(local,nav,true,false,newTab),true);
assert.deepEqual(visited,['/checkout/?welcome=verified']);
assert.equal(completeAccountReturn(local,nav,true,false,newTab),false);
assert.equal(marked(newTab,qr),true);
assert.deepEqual([...newTab.map.keys()],[qr]);
assert.match(newTab.map.get(qr),/^\d+$/);
assert.equal(local.map.size,0);
mark(local,account);forgetOffer(local,tab);
assert.equal(marked(tab,qr),false);
assert.equal(marked(local,account),false);
const read=file=>readFileSync('static/'+file,'utf8');
for(const [file,links] of Object.entries({
 'index.html':['welcome-ref.mjs?v=welcome3'],'commercial/welcome-ref.mjs':['welcome.mjs?v=welcome3'],
 'checkout/index.html':['checkout.css?v=welcome3','entry.mjs?build=welcome3'],
 'storefront/entry.mjs':['checkout.mjs?build=welcome3'],'checkout/checkout.mjs':['welcome.mjs?v=welcome3'],
 'account/index.html':['account.css?build=welcome3','bootstrap.mjs?build=welcome3','name="referrer" content="no-referrer"'],
 'account/bootstrap.mjs':['app.mjs?build=welcome3'],'account/app.mjs':['welcome.mjs?v=welcome3']
}))for(const link of links)assert(read(file).includes(link),file+' → '+link);
console.log('PASS WELCOME III preferences, callback flags, cross-tab return, expiry, cancellation and cache versions');
