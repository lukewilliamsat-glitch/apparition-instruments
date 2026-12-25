// Synthetic events, controls, clocks and storage. The VM can only import
// these local modules. No provider implementation or live configuration.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {Events,makeDocument} from './shop-dom-0145.mjs';
const root=resolve(process.argv[2]),origin='https://fixture.invalid';
export const basketKey='apparition.basket.v1',authKey='apparition.customer.auth.v1',marker='apparition.welcome.account.v2',qr='apparition.welcome.ref.v1';
export const part=(quantity=1,sku='demo')=>({id:'row',product:'component',quantity,sku});
export const user=(id='one',verified=true)=>({id,email:id+'@fixture.invalid',email_confirmed_at:verified?'synthetic':null});
export const session=(id='one')=>({data:{session:id?{access_token:'stub-'+id,user:user(id)}:null}});
export const defer=()=>Promise.withResolvers();
export async function flush(){await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r))}
export function emit(n,type,props={}){
 const e={type,target:n,currentTarget:n,preventDefault(){this.prevented=true},...props};n.dispatchEvent(e);return e;
}
export function quote(q=1,discount=0){
 const price=500-discount;
 return {quoteId:'b'.repeat(64),subtotalMinor:price*q,originalMinor:500*q,discountMinor:discount*q,
  lines:[{name:'Test line',quantity:q,unitMinor:price,lineMinor:price*q}],
  delivery:[{id:'standard',name:'Standard',description:'Fixture standard',price:199},{id:'pickup',name:'Collection',description:'Fixture pickup',price:0}]};
}
function store(){
 const entries=new Map();return {entries,writes:0,
  getItem(k){if(this.readFail)throw Error('denied');return entries.get(k)??null},
  setItem(k,v){if(this.writeFail)throw Error('quota');entries.set(k,String(v));this.writes++},
  removeItem(k){if(this.writeFail)throw Error('unavailable');entries.delete(k)}};
}
function markup(doc,html){
 const main=doc.querySelector('main'),nodes={};
 const make=(parent,tag,id)=>{
  const n=doc.createElement(tag);if(id){n.id=id;nodes[id]=n}parent.append(n);return n;
 };
 for(const [,tag,id] of html.matchAll(/<(\w+)[^>]*\bid="([\w-]+)"/g)){
  if(id==='main')continue;const n=make(main,tag,id);
  if(id==='account-email'){const p=make(main,'p');p.append(n)}
 }
 for(const [,id,body] of html.matchAll(/<form[^>]*id="([\w-]+)"[^>]*>([\s\S]*?)<\/form>/g)){
  const form=nodes[id];form.elements={};
  for(const [,name] of body.matchAll(/<input [^>]*name="(\w+)"/g))form.elements[name]=make(form,'input');
  const button=make(form,'button');button.selector='button[type="submit"]';button.type='submit';
  form.reset=()=>{for(const field of Object.values(form.elements))field.value=''};
 }
 for(const [,mode] of html.matchAll(/<button [^>]*data-view="(\w+)"/g)){
  const b=make(main,'button');b.selector='[data-view]';b.dataset.view=mode;
 }
}
export function fixture(route='checkout',suffix=''){
 const html=readFileSync(resolve(root,route,'index.html'),'utf8'),location=new URL('/'+route+'/'+suffix,origin);
 const log={requests:[],creates:[],nav:[],offers:0,statusReads:0,sessions:0,views:[],emails:0,identities:[],callbacks:[],imports:[]};
 location.assign=url=>log.nav.push(url);
 const view=Object.assign(new Events(),{location,apparitionStoreState:{state:'OPEN'}});
 const history={state:{test:true},replaceState(value,_,href){this.state=value;location.href=new URL(href,location).href}};
 const doc=makeDocument(html,location,view);markup(doc,html);
 const id=name=>doc.getElementById(name),q=s=>doc.querySelector(s),button=name=>doc.querySelectorAll('button').find(n=>n.textContent===name);
 const local=store(),tab=store();view.localStorage=local;view.sessionStorage=tab;
 function basket(items,notify=true){
  local.entries.set(basketKey,JSON.stringify({version:1,items}));if(notify)emit(view,'storage',{key:basketKey});
 }
 basket([part()],false);
 const timers=[],later=(fn,ms)=>{if(ms===0||ms===60000)timers.push({fn,ms});return fn};
 function drain(ms=0){for(const t of timers.splice(0))if(t.ms===ms)t.fn();else timers.push(t)}
 const auth={
  onAuthStateChange(fn){log.callbacks.push(fn)},
  getSession(){log.sessions++;return session(null)},getUser(){return {data:{user:null}}},
  signOut:()=>({}),signUp(){log.emails++;return {}},resend(){log.emails++;return {}},
  signInWithPassword:()=>session(),resetPasswordForEmail:()=>({}),updateUser:()=>({}),
  signInWithOAuth(){log.views.push('provider');return {}}
 };
 const actions={receipt:()=>({reference:'AI-000000',paymentStatus:'unpaid'}),packs:()=>[],offer:()=>false,quote:body=>quote(body.items[0].quantity),create:()=>({url:'/synthetic-handoff',totalPence:699}),orders:async()=>[]};
 const config={url:origin,publishableKey:'fixture'};
 const fakeFetch=async(url,init)=>{
  if(url.startsWith(origin+'/functions/v1/checkout-status?session_id=')){
   log.statusReads++;return {ok:true,json:actions.receipt};
  }
  if(url===origin+'/functions/v1/my-orders'||url.startsWith(origin+'/functions/v1/my-orders?')){
   assert.equal(init.cache,'no-store');assert.ok(init.headers.Authorization?.startsWith('Bearer stub-'));
   log.views.push(url);return {ok:!actions.failure,status:actions.failure,json:async()=>url.includes('?')?{order:actions.detail}:{orders:await actions.orders()}};
  }
  const payload=JSON.parse(init.body);
  if(url===origin+'/rest/v1/rpc/coronation122b_packs')return {ok:true,json:actions.packs};
  if(url===origin+'/rest/v1/rpc/welcome_offer_available'){
   log.offers++;return {ok:true,json:actions.offer};
  }
  if(url!==origin+'/functions/v1/create-checkout'||payload.action!=='quote')throw Error('Unexpected fixture request');
  log.requests.push({payload,headers:init.headers});
  const value=await actions.quote(payload);
  return {ok:!value.status,status:value.status??200,json:async()=>value};
 };
 const observers=[];
 async function enhance(){
  assert.ok(overlay);
  const make=doc.createElement;
  function extend(n){
   const matches=n.matches.bind(n);
   n.matches=sel=>sel.split(',').some(raw=>{
    const s=raw.trim();
    if(s==='input[type=number]')return n.type==='number';
    if(s==='select[aria-describedby="delivery-method-details"]')return n.localName==='select'&&n.getAttribute('aria-describedby')==='delivery-method-details';
    if(s==='span:last-child')return n.localName==='span'&&n===n.parentElement?.children.at(-1);
    if(s.startsWith('a[href*='))return n.localName==='a'&&n.href.includes(s.split('"')[1]);
    return matches(s);
   });
   Object.defineProperty(n,'lastChild',{get:()=>n.childNodes.at(-1)});
   if(n.localName==='input')n.checkValidity=()=>n.reportValidity();
   if(n.localName==='select'){
    Object.defineProperty(n,'options',{get:()=>n.children});
    Object.defineProperty(n,'selectedIndex',{get:()=>n.children.findIndex(c=>c.value===n.value),set:i=>n.value=n.children[i].value});
   }
   if(n.localName==='option'){
    Object.defineProperty(n,'index',{get:()=>n.parentElement.children.indexOf(n)});
    Object.defineProperty(n,'selected',{get:()=>n.parentElement.value===n.value});
   }
   return n;
  }
  doc.querySelectorAll('input,option,select,span,div,a').forEach(extend);
  doc.createElement=tag=>extend(make(tag));
  await load(overlay);
 }
 const repaint=()=>{for(const fn of [...observers])fn()};
 class Observer{constructor(fn){this.fn=fn}observe(n){observers.push(()=>{if(n.isConnected)this.fn()})}}
 let serial=0;
 const context=vm.createContext({Event,MutationObserver:Observer,URL,URLSearchParams,structuredClone,location,history,window:view,document:doc,CustomEvent,AbortSignal,fetch:fakeFetch,
  crypto:{randomUUID:()=>'request-'+(++serial)},setTimeout:later,clearTimeout(){},queueMicrotask});
 Object.defineProperty(context,'localStorage',{get(){return view.localStorage}});
 const validator=readFileSync(resolve(root,'les-paul-kits/snapshot-validation.mjs'),'utf8');
 const validateKitSnapshot=vm.runInContext(validator.replace('export function validateKitSnapshot','function validateKitSnapshot')+';validateKitSnapshot',context,{timeout:300});
 const mocks={
  '/account/collection.mjs':{mountCollection:(n,auth,id)=>{log.identities.push(id);return ()=>log.identities.push(null)}},
  '/account/client.mjs':{customerAuth:auth},
  '/backend/public-config.mjs':{publicBackendConfig:config},
  '/backend/order-data.mjs':{createSecureCheckoutRepository:()=>({create:(body,opts)=>{log.creates.push({body,opts});return actions.create(body,opts)}})},

  '/components/catalogue.mjs':{productById:id=>id==='demo'?{name:'Fixture part',id,sku:'DEMO',price:500,stock:8,specs:{}}:null,money:n=>'£'+(n/100).toFixed(2)},
  '/les-paul-kits/snapshot.mjs':{validateKitSnapshot,createKitSnapshot:configuration=>({configuration,pricing:{total:500},specification:{}})},
  '/les-paul-kits/config.mjs':{specLabels:{}},
  '/wiring-generator/session.mjs':{generatorURL:()=>'/fixture/',installationGuideURL:()=>'/fixture/'}
 };
 const overlay=html.match(/src="(\/visual\/convergence\/[^"]+\/journey.mjs)"/)?.[1];
 const allowed=[overlay,'/account/bootstrap.mjs','/account/order/bootstrap.mjs','/account/order/view.mjs','/account/order/model.mjs','/checkout/success/success.mjs','/operations/purchase-controls.mjs','/commercial/packs.mjs','/storefront/entry.mjs','/storefront/startup.mjs','/basket/basket.mjs','/basket-ui.mjs','/basket-storage.mjs','/commerce.mjs','/deployment.mjs',
  '/commercial/checkout-quote.mjs','/commercial/welcome.mjs','/checkout/checkout.mjs','/account/app.mjs'];
 const cache=new Map();
 function get(spec,parent){
  const url=new URL(spec,parent?.identifier??location),path=url.pathname;assert.equal(url.origin,origin);
  if(cache.has(url.href))return cache.get(url.href);
  const mock=mocks[path];assert.ok(mock||allowed.includes(path),path);
  log.imports.push(path);
  const mod=mock?new vm.SyntheticModule(Object.keys(mock),function(){for(const [key,value] of Object.entries(mock))this.setExport(key,value)},{context,identifier:url.href}):
   new vm.SourceTextModule(readFileSync(resolve(root,'.'+path),'utf8'),{context,identifier:url.href,initializeImportMeta:m=>m.url=url.href,importModuleDynamically:load});
  cache.set(url.href,mod);return mod;
 }
 async function load(spec,parent){const mod=get(spec,parent);if(mod.status==='unlinked')await mod.link(get);if(mod.status==='linked')await mod.evaluate({timeout:1500});return mod}
 let app;
 async function bootAccount(){
  const src=html.match(/src="([^"]*bootstrap.mjs[^"]*)"/)[1];
  await load(src.replaceAll('&amp;','&'));await flush();
 }
 async function start(){
  if(route==='checkout/success'){
   await load(html.match(/src="(\.\/success.mjs[^"]*)"/)[1]);
  }else if(route==='account'){
   assert.match(html,/account\/bootstrap.mjs/);
   const bootstrap=readFileSync(resolve(root,'account/bootstrap.mjs'),'utf8');
   const entry=bootstrap.match(/from '(\.\/app.mjs[^']*)'/)[1];
   const {createAccountApp}=(await load(entry)).namespace;
   app=createAccountApp({auth,document:doc,history,location,loadOrders:()=>actions.orders(),onIdentity:u=>log.identities.push(u?.id??null),setTimeoutFn:later});
   await app.start();
  }else{
   await load(html.match(/src="([^"]*storefront\/entry.mjs[^"]*)"/)[1]);assert.ok(log.imports.includes('/'+route+'/'+route+'.mjs'));
  }
  await flush();
 }
 function fireAuth(event,who){for(const fn of log.callbacks)fn(event,{user:who})}
 const submit=(form=id('checkout-submit')?.parentElement)=>{assert.ok(form);assert.ok(emit(form,'submit').prevented)};
 const apply=code=>{const field=doc.querySelectorAll('input').find(n=>n.name==='promoCode');field.value=code;submit(field.closest('form'))};
 return {doc,view,auth,location,history,log,actions,local,tab,basket,start,submit,apply,fireAuth,drain,id,q,button,load,bootAccount,enhance,repaint,get app(){return app},get text(){return doc.body.textContent}};
}
