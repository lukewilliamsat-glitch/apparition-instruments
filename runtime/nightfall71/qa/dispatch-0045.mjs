// Execute only the shipped storefront router and startup boundary. Dynamic child
// modules, focus, reload, DOM and timers are synthetic. No backing services.
import vm from 'node:vm';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const root=resolve(process.argv[2]);
const origin='https://offline.invalid';
const work=[];
for(const p of readdirSync(root,{recursive:true}).filter(p=>p.endsWith('.html')).sort()){
  const html=readFileSync(resolve(root,p),'utf8');
  const src=html.match(/<script\b[^>]*\bsrc="([^"]*storefront\/(?:collection-67|entry)\.mjs[^"]*)"/)?.[1];
  if(!src)continue;
  const entry=new URL(src,origin+'/'+p);
  const ids=new Set(Array.from(html.matchAll(/\sid="([^"]+)"/g),m=>m[1]));
  const id=html.match(/\sdata-component-id="([^"]+)"/)?.[1];
  const preloads=Array.from(html.matchAll(/<link rel="modulepreload" href="([^"]+)"/g),m=>new URL(m[1],origin+'/'+p).href);
  const route=p.split('/')[0];
  work.push({p,entry,ids,id,preloads,route});
}
const pause=()=>new Promise(resolve=>setImmediate(resolve));
async function run(page,mode='ok'){
  const {entry,ids,id}=page;
  const loads=[],timers=new Map();
  let reloads=0,release,replacement,loading,focus;
  function node(tag){
    return {tag,children:[],attrs:{},handlers:{},setAttribute(k,v){this.attrs[k]=v},
      getAttribute(k){return this.attrs[k]??null},removeAttribute(k){delete this.attrs[k]},
      append(...items){this.children.push(...items)},before(n){loading=n},remove(){this.removed=true},
      replaceWith(n){replacement=n},contains(n){return n===focus},focus(){focus=this},
      addEventListener(k,v){this.handlers[k]=v}};
  }
  const main=node('main');main.id='main';main.className='fixture';
  if(id)main.setAttribute('data-component-id',id);
  const document={getElementById:k=>ids.has(k)?{id:k}:null,querySelector:k=>k==='main'?main:null,
    activeElement:main,body:node('body'),createElement:node,createTextNode:s=>({textContent:s}),
    defaultView:{location:{reload:()=>reloads++}}};
  focus=main;
  const context=vm.createContext({document,URL,
    setTimeout:(fn,ms)=>{timers.set(1,{fn,ms});return 1},clearTimeout:k=>timers.delete(k)});
  function load(url){
    assert.equal(url.origin,origin);
    assert.match(url.pathname,/^\/storefront\/(?:collection-67|entry|startup)\.mjs$/);
    return new vm.SourceTextModule(readFileSync(root+url.pathname,'utf8'),{context,
      identifier:url.href,initializeImportMeta:m=>{m.url=url.href},
      async importModuleDynamically(spec,ref){
        loads.push(new URL(spec,ref.identifier).href);
        if(mode==='reject')throw Error('Fixture missing');
        if(mode==='timeout')await new Promise(r=>{release=r});
        const mock=new vm.SyntheticModule([],()=>{},{context});
        await mock.link(()=>{});await mock.evaluate();return mock;
      }});
  }
  const boot=load(entry);
  await boot.link((spec,m)=>load(new URL(spec,m.identifier)));
  const ready=boot.evaluate({timeout:1500});
  if(mode==='timeout'){
    await pause();assert.equal(main.hidden,true);assert.equal(main.attrs['aria-busy'],'true');
    assert.equal(loading.attrs.role,'status');assert.equal(timers.get(1).ms,15000);
    timers.get(1).fn();
  }
  await ready;
  assert.equal(loads.length,1);assert.equal(timers.size,0);assert.ok(loading.removed);
  if(mode==='ok'){
    assert.equal(main.hidden,false);assert.equal(main.attrs['aria-busy'],undefined);
    assert.equal(replacement,undefined);assert.equal(reloads,0);
  }else{
    assert.equal(replacement.tag,'main');assert.equal(replacement.id,'main');
    assert.equal(replacement.attrs['data-component-id'],id);
    assert.equal(replacement.children[0].children[1].attrs.role,'alert');
    assert.equal(focus.tag,'h1');
    const old=replacement;
    if(release){release();await pause();assert.equal(replacement,old);assert.equal(main.hidden,true)}
    const [retry,,help,,contact]=replacement.children.at(-1).children;
    assert.equal(help.href,origin+'/faq/');assert.equal(contact.href,origin+'/contact/');
    assert.equal(reloads,0);retry.handlers.click();retry.handlers.click();assert.equal(reloads,1);
  }
  return loads[0];
}
test('all release storefront dispatchers located',()=>{
  assert.deepEqual(['components','products','basket','checkout'].map(r=>work.filter(p=>p.route===r).length),[4,14,1,1]);
});
for(const page of work){
  test(page.p+' selects one module and any shopping hint targets it',async()=>{
    const selected=await run(page);
    const route={components:'listing',products:'detail'}[page.route];
    if(route){
      assert.equal(new URL(selected).pathname,'/visual/velocity/catalogue-67/'+route+'.mjs');
      assert.equal(page.preloads.filter(x=>x===selected).length,1);
    }else assert.equal(new URL(selected).pathname,'/'+page.route+'/'+page.route+'.mjs');
  });
}
for(const p of ['components/index.html','products/cde-022/index.html','basket/index.html','checkout/index.html']){
  for(const mode of ['reject','timeout'])test(p+' '+mode+' provides one safe reload',async()=>{await run(work.find(row=>row.p===p),mode)});
}
