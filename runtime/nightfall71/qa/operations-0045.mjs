// Run with node --experimental-vm-modules operations-0045.mjs WORK/site
// The public UI, store model, handoff and news renderer run in a fresh context.
// No real configuration, browser storage, repository, fetch, session or timers.
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const root=resolve(process.argv[2]);
const open={desired_state:'OPEN',state:'OPEN',observed_at:'2026-12-25T00:45:00Z'};
const pause={...open,desired_state:'ORDERS_PAUSED',state:'ORDERS_PAUSED',updated_at:'fixture',
  customer_title:'Synthetic pause',customer_message:'On hold',pause_from:'2026-12-24T00:00:00Z'};
const notice={id:'fixture',title:'Sample',message:'Testing',dismissible:true};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const listing={scope:'PRODUCT',scope_key:'sample',destination_type:'EBAY',url:'https://example.invalid/fixture',enabled:true};
const deferred=()=>{let finish;const promise=new Promise(r=>{finish=r});return {promise,finish}};
function events(obj={}){
  const handlers=new Map();
  return Object.assign(obj,{
    addEventListener:(name,fn)=>handlers.set(name,fn),
    removeEventListener:(name,fn)=>{if(handlers.get(name)===fn)handlers.delete(name)},
    emit:(name,ev={})=>handlers.get(name)?.(ev),
    has:name=>handlers.has(name)
  });
}
function el(tag){
  const attrs={},style=new Map();
  return events({tag,children:[],dataset:{},attrs,
    setAttribute:(k,v)=>attrs[k]=v,
    style:{setProperty:(k,v)=>style.set(k,v),removeProperty:k=>style.delete(k)},
    classList:{add(){},remove(){}},
    append(...items){this.children.push(...items)},
    getBoundingClientRect(){return {height:24}},
    remove(){this.removed=true}
  });
}
async function setup({pathname='/',blocked=false,destinations=[],fail=false,wait,productId='sample',snapshot}={}){
  const record={storage:0,reads:0,config:0,imports:0,list:[],status:[],timers:new Map()};
  // A real throwing property on the window stub avoids VM global-proxy exception masking.
  const context=vm.createContext({URL,globalThis:{}});
  const memory=new Map();
  Object.defineProperty(context.globalThis,'localStorage',{get(){
    record.storage++;if(blocked)throw Error('Synthetic storage access denied');
    return {getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
  }});
  const mocks={
    '/backend/site-operations.mjs':{readOperationsPresentation:undefined,readCurrentStore:undefined,readPublicAnnouncements:undefined},
    '/commercial/destinations.mjs':{
      readCommercialDestinations:async()=>{record.config++;return {version:2,destinations}},
      commercialDestinations:{version:2,destinations:[]},ebayURL:v=>v===listing.url?v:null
    },
    '/backend/component-data.mjs':{createPublicComponentRepository:({includeImages})=>({async list(id){
      record.list.push([includeImages,id]);if(wait)await wait;
      return [{id:'other'},{id:'sample'}];
    }})}
  };
  const loaded=new Map();
  const allowed=['/operations/public.mjs','/operations/model.mjs','/operations/news-render.mjs','/commercial/handoff.mjs'];
  if(snapshot){
    // Exercise just the static JSON reader. All other reads remain injected.
    delete mocks['/backend/site-operations.mjs'];
    mocks['/backend/public-config.mjs']={publicBackendConfig:{}};
    allowed.push('/backend/site-operations.mjs');
    context.globalThis.fetch=snapshot.fetch;
    context.AbortSignal=context.globalThis.AbortSignal=snapshot.AbortSignal;
  }
  function get(spec,ref){
    const url=new URL(spec,ref?.identifier||'https://offline.invalid/');
    assert.equal(url.origin,'https://offline.invalid');
    const p=url.pathname;
    if(loaded.has(url.href))return loaded.get(url.href);
    let mod;
    if(p==='/backend/component-data.mjs'){
      record.imports++;
      if(fail)throw Error('Synthetic repository module failure');
    }
    if(Object.hasOwn(mocks,p)){
      mod=new vm.SyntheticModule(Object.keys(mocks[p]),function(){
        for(const [k,v] of Object.entries(mocks[p]))this.setExport(k,v);
      },{context,identifier:url.href});
    }else{
      assert.ok(allowed.includes(p),'Unexpected dependency '+p);
      mod=new vm.SourceTextModule(readFileSync(root+p,'utf8'),{context,identifier:url.href,initializeImportMeta:m=>{m.url=url.href},
        async importModuleDynamically(spec,owner){
          const dep=get(spec,owner);
          if(dep.status==='unlinked')await dep.link(get);
          await dep.evaluate();return dep;
        }});
    }
    loaded.set(url.href,mod);return mod;
  }
  const app=get('/operations/public.mjs');
  await app.link(get);await app.evaluate({timeout:1000});
  const ui=app.namespace, header=el('header'),main=el('main'),bars=[];
  header.before=bar=>bars.push(bar);
  let timer=0;
  const view=events({
    CustomEvent:class{constructor(name,{detail}){this.type=name;this.detail=detail}},
    dispatchEvent:e=>{assert.equal(e.type,'apparition:store-status');record.status.push(e.detail.state)},
    setTimeout:(fn,delay)=>{record.timers.set(++timer,{fn,delay});return timer},
    clearTimeout:id=>record.timers.delete(id)
  });
  const active=()=>bars.find(x=>!x.removed);
  const link=()=>main.children.find(x=>!x.removed);
  const doc=events({defaultView:view,location:{pathname},visibilityState:'visible',body:el('body'),createElement:el,
    querySelector:q=>({'.site-header':header,'[data-site-announcement]':active(),'[data-commercial-handoff]':link(),
      '[data-component-id]':productId?{dataset:{componentId:productId}}:null,'main':main})[q]||null});
  async function boot(store=open,overrides={}){
    const result=await ui.bootOperations(doc,{readPresentation:async()=>({store,news:[]}),
      readStore:async()=>{record.reads++;return store},readAnnouncements:async()=>[],...overrides});
    await tick();return result;
  }
  return {ui,doc,record,view,boot,active,link,bars,memory};
}

test('blocked storage cannot abort store startup or pause notices',async()=>{
  const {boot,view,active,doc,record}=await setup({blocked:true});
  const run=await boot(pause);
  assert.equal(active().children[0].children[0].textContent,pause.customer_title);
  assert.equal(active().children.some(el=>el.tag==='button'),false);
  assert.equal(record.storage,0);
  assert.deepEqual(record.status,['ORDERS_PAUSED']);
  assert.ok(view.has('pageshow')&&doc.has('visibilitychange'));
  assert.equal(record.timers.size,1);
  const again=run.refresh();assert.equal(again,run.refresh());await again;
  assert.equal(record.reads,2);
  run.stop();assert.equal(record.timers.size,0);
  assert.ok(!view.has('pageshow')&&!doc.has('visibilitychange'));
});
test('no notice and an unavailable store need no storage',async()=>{
  const {record,boot,active}=await setup({blocked:true});
  const run=await boot(open,{readPresentation:async()=>{throw Error('offline')},readStore:async()=>{throw Error('fixture')}});
  assert.deepEqual(record.status,['UNAVAILABLE']);assert.equal(active(),undefined);
  assert.equal(record.storage,0);run.stop();
});
test('dismissible notice survives denied getter and closes in memory',async()=>{
  const {ui,doc,active,view}=await setup({blocked:true});
  ui.mountAnnouncement(doc,notice);const bar=active();
  const close=bar.children.find(x=>x.tag==='button');
  close.emit('click');assert.ok(bar.removed&&!view.has('resize'));
  ui.mountAnnouncement(doc,notice);assert.ok(active());
  ui.mountAnnouncement(doc,null);assert.equal(active(),undefined);
});
test('normal dismissal persists, null and custom storage remain independent',async()=>{
  const {ui,doc,memory,active,record}=await setup();
  ui.mountAnnouncement(doc,notice);
  active().children.find(x=>x.tag==='button').emit('click');
  assert.equal(memory.get('apparition.notice.fixture'),'dismissed');
  ui.mountAnnouncement(doc,notice);assert.equal(active(),undefined);
  const previous=record.storage;
  ui.mountAnnouncement(doc,notice,null);assert.ok(active());
  ui.mountAnnouncement(doc,notice,{getItem(){throw Error('read')},setItem(){throw Error('write')}});
  active().children.find(x=>x.tag==='button').emit('click');assert.equal(active(),undefined);
  assert.equal(record.storage,previous);
});
test('hidden poll skips reads, visibility and persisted pageshow resume, stop cancels',async()=>{
  const {doc,view,record,boot}=await setup();
  const run=await boot();
  const [id,{fn,delay}]=[...record.timers][0];assert.equal(delay,60000);
  doc.visibilityState='hidden';record.timers.delete(id);fn();assert.equal(record.reads,1);
  doc.visibilityState='visible';doc.emit('visibilitychange');await tick();assert.equal(record.reads,2);
  view.emit('pageshow',{persisted:true});await tick();assert.equal(record.reads,3);
  run.stop();await run.refresh();assert.equal(record.reads,3);
});
for(const [pathname,expected] of [['/',0],['/admin/',0],['/components/',1],['/products/sample/',1]]){
  test(pathname+' skips the optional handoff repository with no destinations',async()=>{
    const {boot,record}=await setup({pathname});const run=await boot();
    assert.equal(record.imports,0);assert.equal(record.config,expected);assert.deepEqual(record.list,[]);
    if(pathname==='/admin/')assert.equal(run,undefined);
    else run.stop();
  });
}
test('category destination is rendered without a component request',async()=>{
  const {boot,link,record}=await setup({pathname:'/components/',destinations:[{...listing,scope:'CATEGORY',scope_key:'/components/'}]});
  const run=await boot();assert.equal(link().children[0].href,listing.url);
  assert.equal(record.imports,0);assert.deepEqual(record.list,[]);run.stop();
});
test('product destination still receives the scoped id and no images',async()=>{
  const {boot,link,record}=await setup({pathname:'/products/sample/',destinations:[listing]});
  const run=await boot(pause);assert.equal(record.imports,1);
  assert.deepEqual(record.list,[[false,'sample']]);assert.equal(link().children[0].href,listing.url);
  assert.deepEqual(record.status,['ORDERS_PAUSED']);run.stop();
});
test('a stalled lookup never substitutes a generic destination before the scoped one',async()=>{
  const gate=deferred();
  const {boot,link,record}=await setup({pathname:'/products/sample/',wait:gate.promise,
    destinations:[listing,{...listing,scope:'STOREFRONT',scope_key:'*',label:'Generic'}]});
  const run=await boot();assert.ok(!link());assert.deepEqual(record.status,['OPEN']);
  gate.finish();await tick();assert.equal(link().children[0].textContent,'Available on eBay (external marketplace)');run.stop();
});
test('an optional import failure leaves status polling intact and no fallback link',async()=>{
  const {boot,link,record}=await setup({pathname:'/products/sample/',fail:true,destinations:[listing]});
  const run=await boot();await run.refresh();assert.equal(link(),undefined);
  assert.equal(record.imports,1);assert.deepEqual(record.list,[]);assert.deepEqual(record.status,['OPEN','OPEN']);run.stop();
});
test('stopped pages are not repainted by late product responses',async()=>{
  const gate=deferred();
  const {boot,link,record}=await setup({pathname:'/products/sample/',wait:gate.promise,destinations:[listing]});
  const run=await boot();run.stop();gate.finish();await tick();
  assert.equal(link(),undefined);assert.equal(record.timers.size,0);
});

test('a stalled static snapshot releases the live refresh, then can be retried',async()=>{
  const calls=[],deadlines=[];
  const snapshot={AbortSignal:{timeout(ms){
    const controller=new AbortController();deadlines.push({controller,ms});return controller.signal;
  }},fetch(url,options){
    calls.push({url,options});
    if(calls.length>1)return Promise.resolve({ok:true,json:async()=>({store:open,news:[]})});
    return new Promise((_,reject)=>options.signal?.addEventListener('abort',()=>reject(Error('synthetic timeout'))));
  }};
  const {boot,record,active}=await setup({snapshot});
  const pending=boot(pause,{readPresentation:undefined});await tick();
  assert.equal(record.reads,0);
  assert.equal(calls.length,1);assert.equal(calls[0].url.href,'https://offline.invalid/operations/snapshot.json');
  assert.equal(calls[0].options.cache,'no-cache');
  assert.equal(deadlines.length,1,'stalled JSON must have an abort deadline');
  assert.equal(deadlines[0].ms,15000);deadlines[0].controller.abort();
  const first=await pending;
  assert.deepEqual(record.status,['ORDERS_PAUSED']);assert.equal(active().children[0].children[0].textContent,pause.customer_title);
  first.stop();
  const retry=await boot(open,{readPresentation:undefined});retry.stop();
  assert.equal(calls.length,2);assert.deepEqual(record.status,['ORDERS_PAUSED','OPEN']);
  const cached=await boot(open,{readPresentation:undefined});cached.stop();assert.equal(calls.length,2);
});
test('static snapshot still works without AbortSignal.timeout',async()=>{
  let count=0;
  const {boot,record}=await setup({snapshot:{fetch:async()=>{count++;return {ok:true,json:async()=>({store:open})}}}});
  const run=await boot(open,{readPresentation:undefined});assert.equal(count,1);
  assert.deepEqual(record.status,['OPEN']);run.stop();
});
