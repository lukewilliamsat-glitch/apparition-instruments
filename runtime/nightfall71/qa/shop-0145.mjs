// node --experimental-vm-modules shop-0145.mjs WORK/site
// Exercise the shipped router, startup, metadata projection, listing, detail,
// value guide, purchase gates and component basket writer in one isolated VM.
// No live config, auth, orders, fetch, real storage or browser rendering.
import {makeDocument,Events} from './shop-dom-0145.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';

const root=resolve(process.argv[2]),base='https://fixture.invalid',dir='/visual/velocity/catalogue-67/';
const categories={capacitors:'Capacitors',potentiometers:'Potentiometers','treble-bleeds':'Treble bleeds'};
const rows=()=>[
  ['cap-a','capacitors','First tone cap',300,3,{Value:'0.022 µF',Tolerance:'±5%',Voltage:'200V',Series:'Film'}],
  ['cap-b','capacitors','Second tone cap',240,0,{Value:'22 nF',Tolerance:'10%',Voltage:'400V',Series:'Film'}],
  ['cap-c','capacitors','Other cap',350,10,{Value:'47nF',Voltage:'200V'}],
  ['pot-short','potentiometers','Control',800,6,{Resistance:'500kΩ',Type:'Standard',Shaft:'Short',Taper:'Audio'}],
  ['Pot-Long','potentiometers','Control',900,1,{Resistance:'500kΩ',Type:'Standard',Shaft:'Long',Taper:'Linear'}],
  ['parallel','treble-bleeds','Parallel network',330,7,{Capacitor:'1nF',Resistor:'150kΩ',Topology:'Parallel RC'}],
  ['cap-only','treble-bleeds','Single network',215,8,{Capacitor:'1nF',Topology:'Capacitor only'}]
].map(([id,category,name,salePrice,stock,specs])=>({id,category,name,salePrice,stock,specs,sku:'FX-'+id,
  manufacturer:'Fixture Works',individually:true,active:true}));
const tick=()=>new Promise(r=>setImmediate(r));
function deferred(){let finish;const promise=new Promise(r=>finish=r);return {promise,finish}}
const nop=()=>{},same=x=>x;
async function shop(path='/components/',opts={}){
  const location=new URL(path,base),view=new Events(),history={state:{fixture:true},replaceState(state,_,next){if(opts.blockedHistory)throw Error('History unavailable');location.href=String(next);this.state=state}};
  const htmlPath=location.pathname+'index.html';
  const markup=readFileSync(root+(existsSync(root+htmlPath)?htmlPath:'/products/index.html'),'utf8');
  const doc=makeDocument(markup,location,view);
  const observers=new Set();
  class Observer {
    constructor(fn){this.fn=fn}
    observe(node){this.target=node;observers.add(this)}
    disconnect(){observers.delete(this)}
  }
  const notify=target=>{for(const o of [...observers])if(o.target===target)o.fn()};
  const log={loads:0,images:[],events:0,writes:0,packs:0,errors:[],timers:new Map(),imports:[],guides:0};
  const storage=new Map();
  const localStorage={getItem:k=>storage.get(k),setItem(k,v){if(opts.failWrite)throw Error('Fixture quota');storage.set(k,v);log.writes++}};
  const products=opts.rows??rows();
  view.apparitionStoreState={state:opts.state||'OPEN'};view.location=location;
  view.addEventListener('apparition:basket-changed',()=>log.events++);
  const sandbox={MutationObserver:Observer,queueMicrotask,window:view,location,document:doc,history,URL,URLSearchParams,structuredClone,localStorage,
    Option:function(text,value=text){return Object.assign(doc.createElement('option'),{textContent:text,value})},
    CustomEvent,Event,matchMedia:()=>({matches:false,addEventListener:nop}),addEventListener:view.addEventListener.bind(view),
    removeEventListener:view.removeEventListener.bind(view),requestAnimationFrame:fn=>setImmediate(fn),
    setTimeout(fn,ms){log.timers.set(ms,fn);return ms},clearTimeout:id=>log.timers.delete(id)};
  const context=vm.createContext(sandbox,{codeGeneration:{strings:false,wasm:false}});
  const mock={
    '/admin/data.mjs':{categories,fieldLabels:{}},
    '/admin/images.mjs':{imageSource:same},
    '/admin/catalogue-options.mjs':{displayOption:(_o,_f,_k,v)=>v,matchOption:()=>({short_label:'FWX'}),findOption:nop},
    '/admin/component-repository.mjs':{storefrontComponentRepository:()=>{throw Error('Unexpected repository')}},
    '/backend/catalogue-options.mjs':{createPublicOptionRepository:()=>({list:async()=>[]})},
    '/backend/catalogue-image-delivery.mjs':{imageIdentity:async()=>null},
    '/backend/image-delivery-config.mjs':{imageDeliveryConfig:{enabled:false}},
    '/backend/demand-image-presentation.mjs':{isDemandImage:()=>false,mountDemandImage:nop,disposeDemandImages:nop},
    '/backend/public-config.mjs':{publicBackendConfig:{}},
    '/backend/public-read.mjs':{technicalColumns:'fixture',readPublicRows:async(_,table,filter)=>{
      assert.equal(table,'catalogue_delivery_v2');assert.match(filter,/individually=eq.true/);
      log.loads++;if(opts.loading)await opts.loading;if(opts.failLoad)throw Error('Synthetic rejection');return products;
    }},
    '/backend/component-data.mjs':{componentFromRow:same,createPublicComponentRepository:()=>({imageFor:async id=>{
      log.images.push(id);return opts.image?opts.image(id):null;
    }})},
    [dir+'part-PEKPOZ6X.mjs']:{a:{volumePot:[250,500]},b:()=>({configuration:{},responseAssumptions:{channels:{}}}),c:same,d:same,e:same,f:()=>({url:'/fixture/'})},
    [dir+'part-WVFVVLJJ.mjs']:{a:{cap:{topology:'capacitor',capacitancePf:1000,capacitor:'1nF'},duncan:{topology:'parallel-rc',capacitancePf:1000,resistanceK:150,capacitor:'1nF',resistor:'150kΩ'}},
      e:nop,f:nop,g:nop,h:nop,i:nop,j:nop,k:nop,l:{neckCap:['0.022','0.047'],bleed:['cap','duncan']},n:same,o:nop,p:nop},
    [dir+'part-5GOGW7AG.mjs']:{mountPacks:()=>{log.packs++}}
  };
  const unity='/visual/unity/3adacb86068fecc3/shop.mjs';
  const allowed=new Set([unity,'/storefront/collection-67.mjs','/storefront/startup.mjs','/components/catalogue.mjs',
    '/basket-storage.mjs','/deployment.mjs','/admin/electrical-specs.mjs','/admin/pot-specs.mjs','/admin/physical-specs.mjs',
    '/components/value-guide.mjs','/operations/purchase-controls.mjs',...['listing','detail','guide','part-JBSEKVMV','part-YSFZNLP4'].map(k=>dir+k+'.mjs')]);
  if(opts.emptyKit){
    delete mock[dir+'part-WVFVVLJJ.mjs'];
    allowed.add(dir+'part-WVFVVLJJ.mjs');
    mock['/admin/component-repository.mjs']={storefrontComponentRepository:()=>({list:async()=>[]})};
    mock['/admin/assembly-repository.mjs']={assemblyRepository:()=>({list:async()=>[]})};
    mock['/admin/assemblies.mjs']={lesPaulKitAssembly:{},lesPaulKitDefinitionId:'fixture',normaliseKitDefinition:same};
  }
  const cache=new Map();
  function link(spec,ref){
    const url=new URL(spec,ref?.identifier??base);assert.equal(url.origin,base);
    const p=url.pathname;
    if(cache.has(url.href))return cache.get(url.href);
    let mod;
    if(Object.hasOwn(mock,p)){
      mod=new vm.SyntheticModule(Object.keys(mock[p]),function(){for(const [k,v] of Object.entries(mock[p]))this.setExport(k,v)},{context,identifier:url.href});
    }else{
      assert.ok(allowed.has(p),'Unexpected module '+p);
      mod=new vm.SourceTextModule(readFileSync(root+p,'utf8'),{context,identifier:url.href,initializeImportMeta:m=>{m.url=url.href},
        async importModuleDynamically(s,ref){
          const p=new URL(s,ref.identifier).pathname;log.imports.push(p);
          if(p==='/components/value-guide.mjs'){
            if(opts.guide)await opts.guide;
            if(opts.noGuide)throw Error('Synthetic optional guide failure');
            log.guides++;
          }
          try{
            const child=link(s,ref);if(child.status==='unlinked')await child.link(link);
            await child.evaluate({timeout:1500});return child;
          }catch(e){log.errors.push(e);throw e}
        }});
    }
    cache.set(url.href,mod);return mod;
  }
  const entry=link('/storefront/collection-67.mjs');await entry.link(link);
  async function enhance(){
    assert.ok(markup.includes('src="'+unity+'"'));
    const layer=link(unity);await layer.link(link);await layer.evaluate({timeout:1500});
  }
  if(opts.enhance==='before')await enhance();
  const done=entry.evaluate({timeout:1500});
  async function settle(){await done;await tick();await tick()}
  if(!opts.pending)await settle();else await tick();
  if(opts.enhance==='after')await enhance();
  if(opts.enhance==='before')notify(doc.querySelector('main'));
  const q=s=>doc.querySelector(s),all=s=>doc.querySelectorAll(s);
  function search(value){const input=q('.tools input');input.value=value;input.fire('input')}
  function facet(name,label,checked=true){
    const group=all('.facets details').find(g=>g.querySelector('summary').textContent===name);
    const el=group.querySelectorAll('label').find(x=>x.textContent.startsWith(label+' ')).querySelector('input');
    el.checked=checked;el.fire('change');
  }
  return {doc,q,all,location,view,log,products,search,facet,settle,notify,
    items:()=>JSON.parse(storage.get('apparition.basket.v1')||'{"items":[]}').items,
    ids:()=>all('.shelf article').map(n=>n.id),
    mod:name=>[...cache.values()].find(m=>new URL(m.identifier).pathname.endsWith('/'+name+'.mjs'))?.namespace};
}
function healthy(s){
  if(s.log.errors.length)throw s.log.errors[0];
  assert.equal(s.q('main').hidden,false);assert.equal(s.log.loads,1);
  assert.ok(s.q('main').classList.contains('wc'),s.q('main').textContent.slice(0,110));
}
test('catalogue boots',async()=>{
  const s=await shop();healthy(s);assert.equal(s.ids().length,7);assert.ok(s.q('.vg-select'));
});
test('detail boots',async()=>{
  const s=await shop('/products/cap-a/');healthy(s);assert.equal(s.q('h1').textContent,'First tone cap');assert.ok(s.q('.vg-similar'));
});

test('real metadata projection rejects malformed stock and hides non-individual records',async()=>{
  const r=rows();r[0].stock=-1;
  const bad=await shop('/components/',{rows:r});
  assert.match(bad.q('main').textContent,/temporarily unavailable/);assert.equal(bad.all('[data-add]').length,0);
  const good=await shop('/components/',{rows:rows().map(item=>({...item,individually:false}))});
  healthy(good);assert.match(good.q('main').textContent,/No individual components/);
});
test('category pages restrict cards to that family',async()=>{
  for(const category of Object.keys(categories)){
    const s=await shop('/components/'+category+'/');healthy(s);
    assert.deepEqual(s.ids(),rows().filter(p=>p.category===category).map(p=>p.id));
  }
});
test('equivalent capacitance, tolerances, pot values and SKU',async()=>{
  const s=await shop();healthy(s);
  for(const [query,ids] of [
    ['.022uF',['cap-a','cap-b']],['0.022 μF',['cap-a','cap-b']],['22000 pF',['cap-a','cap-b']],
    ['22nF',['cap-a','cap-b']],['223J',['cap-a']],['223K',['cap-b']],['473',['cap-c']],
    ['500 kΩ',['pot-short','Pot-Long']],['500000 ohms',['pot-short','Pot-Long']],
    ['FX-pot-LONG',['Pot-Long']],['1nF',['parallel','cap-only']],['150k',['parallel']]
  ]){s.search(query);assert.deepEqual(s.ids(),ids,query)}
});
test('printed manufacturer short label is searchable',async()=>{
  const s=await shop();healthy(s);assert.match(s.q('.ref').textContent,/FWX/);
  s.search('fwx');assert.equal(s.ids().length,7);
});
test('SKU and short label remain searchable without the optional guide',async()=>{
  const s=await shop('/components/',{noGuide:true});healthy(s);assert.equal(s.log.guides,0);
  s.search('fx-cap-b');assert.deepEqual(s.ids(),['cap-b']);s.search('fwx');assert.equal(s.ids().length,7);
});
test('price sort, out of stock, value and availability intersection, empty reset',async()=>{
  const s=await shop('/components/?category=capacitors&nf=22');healthy(s);
  assert.deepEqual(s.ids(),['cap-a','cap-b']);const sort=s.q('.tools select');
  sort.selectedIndex=1;sort.fire('change');assert.deepEqual(s.ids(),['cap-b','cap-a']);
  const out=s.q('#cap-b');assert.ok(out.querySelector('button').disabled);assert.equal(out.querySelector('.component-stock').textContent,'Out of stock');
  s.facet('Availability','In stock only');assert.deepEqual(s.ids(),['cap-a']);
  s.search('nomatch');assert.equal(s.ids().length,0);s.q('.shelf button').click();
  assert.equal(s.ids().length,7);assert.equal(s.location.search,'');assert.equal(s.log.writes,0);
});
test('shaft, taper and network choices never substitute another variant',async()=>{
  const s=await shop();healthy(s);s.facet('Shaft','Long');s.facet('Taper','Linear');
  assert.deepEqual(s.ids(),['Pot-Long']);s.q('#Pot-Long button').click();assert.equal(s.items()[0].sku,'Pot-Long');
  s.q('.facets button').click();
  const select=s.q('.vg-select');select.value='network=duncan';select.fire('change');
  assert.deepEqual(s.ids(),['parallel']);assert.equal(s.location.searchParams.get('network'),'duncan');
  select.value='network=cap';select.fire('change');assert.deepEqual(s.ids(),['cap-only']);
});
test('a late guide cannot reapply an old value after a category change',async()=>{
  const gate=deferred(),s=await shop('/components/?category=capacitors&nf=22&ref=fixture',{guide:gate.promise});
  healthy(s);assert.equal(s.log.guides,0);
  s.all('.tabs button').find(b=>b.dataset.cat==='potentiometers').click();
  assert.deepEqual(s.ids(),['pot-short','Pot-Long']);
  gate.finish();await tick();await tick();
  assert.equal(s.log.guides,1);assert.deepEqual(s.ids(),['pot-short','Pot-Long']);
  assert.equal(s.location.searchParams.get('category'),'potentiometers');assert.ok(!s.location.searchParams.has('nf'));
  assert.equal(s.location.searchParams.get('ref'),'fixture');
});
test('late guide respects Reset even when the initial value is linked',async()=>{
  const gate=deferred(),s=await shop('/components/?category=capacitors&nf=22',{guide:gate.promise});
  s.q('.facets button').click();gate.finish();await tick();await tick();
  assert.equal(s.ids().length,7);assert.equal(s.location.search,'');
});
test('malformed fragments cannot take down a healthy listing',async()=>{
  const s=await shop('/components/?category=capacitors#%E0%A4%A');healthy(s);
  assert.deepEqual(s.ids(),['cap-a','cap-b','cap-c']);
});
test('product fragments clear incompatible searches and resolve encoded identifiers',async()=>{
  const s=await shop();s.search('cap-a');s.location.hash='#Pot%2DLong';s.view.fire('hashchange');await tick();
  assert.deepEqual(s.ids(),['pot-short','Pot-Long']);assert.ok(s.q('#Pot-Long').scrolled);
});
test('skip links preserve active filters and result count',async()=>{
  const s=await shop();s.facet('Shaft','Short');s.location.hash='#main';s.view.fire('hashchange');
  assert.deepEqual(s.ids(),['pot-short']);assert.match(s.q('#component-status').textContent,/\(1\)/);
});
test('listing gates unknown, paused, absent price, and aggregate stock cap',async()=>{
  const r=rows();r[2].salePrice=null;const s=await shop('/components/',{rows:r,state:'UNAVAILABLE'});healthy(s);
  const add=s.q('#cap-a button');assert.ok(add.disabled);
  for(const state of ['ORDERS_PAUSED','OPEN']){
    s.view.apparitionStoreState={state};s.view.fire('apparition:store-status');
    assert.equal(add.disabled,state!=='OPEN');assert.ok(s.q('#cap-c button').disabled);
  }
  for(let i=0;i<4;i++)add.click();
  assert.equal(s.items().length,1);assert.equal(s.items()[0].quantity,3);assert.equal(s.log.writes,3);assert.equal(s.log.events,3);
  assert.match(s.q('#cap-a .product-feedback').textContent,/cannot exceed/);
  s.view.apparitionStoreState={state:'ORDERS_PAUSED'};add.click();
  assert.match(s.q('#cap-a .product-feedback').textContent,/paused/);assert.equal(s.log.writes,3);
});
test('detail quantity, basket link, exact SKU and enforce total stock',async()=>{
  const s=await shop('/products/cap-a/');healthy(s);
  const input=s.q('.product-quantity input'),add=s.q('.product-purchase button.button');
  assert.equal(input.max,'3');input.value='2';add.click();
  assert.deepEqual(s.items().map(({sku,product,quantity})=>({sku,product,quantity})),[{sku:'cap-a',product:'component',quantity:2}]);
  assert.equal(s.q('.product-feedback a').href,'/basket/');add.click();
  assert.equal(s.log.events,1);assert.match(s.all('.product-purchase .product-feedback').find(p=>!p.id).textContent,/cannot exceed/);
});
test('quantity edits clear stale success and empty amounts cannot be submitted',async()=>{
  const s=await shop('/products/cap-a/');healthy(s);
  const input=s.q('.product-quantity input'),add=s.q('.product-purchase button.button');
  add.click();assert.match(s.all('.product-purchase .product-feedback').find(p=>!p.id).textContent,/Added/);
  s.all('.product-quantity button').at(-1).click();assert.equal(input.value,'2');
  assert.equal(s.all('.product-purchase .product-feedback').find(p=>!p.id).textContent,'');
  for(const value of ['','0','1.5','4']){input.value=value;input.fire('input');assert.ok(!input.reportValidity());add.click()}
  assert.equal(s.log.events,1);assert.equal(s.log.writes,1);
});
test('out-of-stock product has disabled controls and matching offer JSON',async()=>{
  const s=await shop('/products/cap-b/');healthy(s);assert.equal(s.q('.product-stock').textContent,'Out of stock');
  assert.ok(s.q('.product-quantity input').disabled&&s.q('.product-purchase button.button').disabled);
  assert.equal(JSON.parse(s.q('#catalogue-offer').textContent).offers.availability,'https://schema.org/OutOfStock');
  assert.equal(s.log.writes,0);
});
test('failed basket storage never indicates success',async()=>{
  const s=await shop('/products/cap-a/',{failWrite:true});healthy(s);s.q('.product-purchase button.button').click();
  assert.match(s.all('.product-purchase .product-feedback').find(p=>!p.id).textContent,/could not be saved/);assert.equal(s.log.writes,0);assert.equal(s.log.events,0);
});
test('legacy named paths resolve the matching metadata ID without a hardcoded fallback',async()=>{
  for(const slug of ['ai-pots-bourns-a500k','pot-long-alpha-b','sbe-600']){
    const item={...rows()[slug==='sbe-600'?0:3],id:slug.toUpperCase()};
    const s=await shop('/products/'+slug+'/',{rows:[item]});healthy(s);
    s.q('.product-purchase button.button').click();assert.equal(s.items()[0].sku,item.id);
    assert.equal(new URL(s.q('link[rel="canonical"]').href).pathname,'/products/'+slug+'/');
  }
});
test('unlisted products offer a working browse route with no purchasable fallback',async()=>{
  const s=await shop('/products/?id=not-listed');assert.ok(s.q('#product-detail').hidden);
  assert.match(s.q('#product-status').textContent,/not currently available/);
  assert.equal(s.q('#product-status a')?.href,'/components/');assert.ok(!s.q('#catalogue-offer'));assert.equal(s.log.writes,0);
});
test('metadata with no image identity needs no photo lookup',async()=>{
  const s=await shop('/products/cap-a/');healthy(s);assert.deepEqual(s.log.images,[]);assert.ok(s.q('.product-visual .drawing'));
});
test('declared photo is scoped to the product and errors fall back to the drawing',async()=>{
  const r=rows();r[0].image_identity='a'.repeat(64);
  const s=await shop('/products/cap-a/',{rows:r,image:async()=>{throw Error('missing photo')}});healthy(s);
  assert.deepEqual(s.log.images,['cap-a']);assert.ok(s.q('.product-visual .drawing'));
});
test('late photo after the startup deadline cannot mount purchase or pack listeners',async()=>{
  const gate=deferred(),r=rows();r[0].image_identity='a'.repeat(64);
  const s=await shop('/products/cap-a/',{pending:true,rows:r,image:()=>gate.promise});
  assert.ok(s.q('main').hidden);assert.equal(s.q('main').getAttribute('aria-busy'),'true');
  assert.deepEqual(s.log.images,['cap-a']);s.log.timers.get(15000)();await s.settle();
  const recovery=s.q('main');assert.match(recovery.textContent,/temporarily unavailable/);
  gate.finish(null);await tick();await tick();assert.equal(s.q('main'),recovery);
  assert.equal(s.view.handlers.get('apparition:store-status')?.size||0,0);
  assert.equal(s.log.packs,0);assert.equal(s.log.writes,0);
});
test('late metadata cannot replace recovery markup on either page',async()=>{
  for(const path of ['/components/','/products/cap-a/']){
    const gate=deferred(),s=await shop(path,{pending:true,loading:gate.promise});
    assert.equal(s.log.loads,1);s.log.timers.get(15000)();await s.settle();const old=s.q('main');
    gate.finish();await tick();await tick();assert.equal(s.q('main'),old);assert.match(old.textContent,/temporarily unavailable/);
    assert.equal(s.log.writes,0);assert.equal(s.log.packs,0);
  }
});
test('rejected metadata shows recovery and performs no local writes',async()=>{
  for(const path of ['/components/','/products/cap-a/']){
    const s=await shop(path,{failLoad:true});assert.match(s.q('main').textContent,/temporarily unavailable/);
    assert.equal(s.log.writes,0);assert.equal(s.log.loads,1);assert.ok(!s.q('[data-add]'));
  }
});

test('missing prices sort after real prices in both directions and remain unavailable',async()=>{
  const r=rows();r[1].salePrice=null;r[2].salePrice=50;
  const s=await shop('/components/capacitors/',{rows:r});healthy(s);
  const sort=s.q('.tools select');
  for(const [idx,order] of [[1,['cap-c','cap-a','cap-b']],[2,['cap-a','cap-c','cap-b']]]){
    sort.selectedIndex=idx;sort.fire('change');assert.deepEqual(s.ids(),order);
    assert.equal(s.q('#cap-b button').disabled,true);
  }
});
test('invalid price and unknown ID cannot create offers or a purchase',async()=>{
  for(const salePrice of [0,null,-3,2.5]){
    const r=rows();r[0].salePrice=salePrice;
    const s=await shop('/products/cap-a/',{rows:r});
    assert.ok(s.q('#product-detail').hidden);assert.equal(s.q('#catalogue-offer'),null);
    assert.equal(s.all('button').length,0);assert.equal(s.log.packs,0);assert.equal(s.log.writes,0);
  }
});
test('product lookup by id matches case exactly, prefers named page over query',async()=>{
  const s=await shop('/products/?id=Pot-Long');healthy(s);
  assert.equal(s.q('.product-quantity input').max,'1');assert.match(s.q('.technical-line').textContent,/Long/);
  const named=await shop('/products/cap-a/?id=cap-b');healthy(named);
  assert.equal(named.q('h1').textContent,'First tone cap');
  const missing=await shop('/products/?id=pot-long');
  assert.match(missing.q('#product-status').textContent,/not currently available/);
});
test('selection from another family clears encoded product fragment and syncs URL',async()=>{
  const s=await shop('/components/#Pot%2DLong');healthy(s);
  s.all('.tabs button').find(b=>b.dataset.cat==='capacitors').click();
  assert.equal(s.location.hash,'');assert.equal(s.location.searchParams.get('category'),'capacitors');
  assert.deepEqual(s.ids(),['cap-a','cap-b','cap-c']);
});
test('normal guide restoration, including a subsequent history navigation',async()=>{
  const gate=deferred(),s=await shop('/components/?category=capacitors&nf=22',{guide:gate.promise});
  gate.finish();await tick();await tick();assert.deepEqual(s.ids(),['cap-a','cap-b']);
  s.location.search='?category=treble-bleeds&network=duncan';s.view.fire('popstate');
  assert.deepEqual(s.ids(),['parallel']);assert.equal(s.q('.vg-select').value,'network=duncan');
});
test('without the guide, reset removes linked constraints and preserves unrelated query data',async()=>{
  const s=await shop('/components/?category=capacitors&nf=22&ref=fixture',{noGuide:true});
  s.q('.facets button').click();assert.equal(s.location.search,'?ref=fixture');assert.equal(s.ids().length,7);
});
test('category change remains current if browser history updates are blocked',async()=>{
  const gate=deferred(),s=await shop('/components/?category=capacitors&nf=22',{guide:gate.promise,blockedHistory:true});
  s.all('.tabs button').find(b=>b.dataset.cat==='treble-bleeds').click();gate.finish();await tick();await tick();
  assert.deepEqual(s.ids(),['parallel','cap-only']);
});
test('component comparison has the correct stock, price and manufacturer data, and clears',async()=>{
  const s=await shop('/products/cap-a/');healthy(s);
  const select=s.q('.product-comparison select');select.value='cap-b';select.fire('change');
  const result=s.q('.product-comparison-result');
  for(const v of ['First tone cap','Second tone cap','In stock','Out of stock','£3.00','£2.40','Fixture Works'])assert.ok(result.textContent.includes(v),v);
  assert.ok(!result.textContent.includes('FX-cap-'));select.value='';select.fire('change');assert.equal(result.textContent,'');
});
test('built-in preview, original-photo identity mismatch and photo-less fallback stay separate',async()=>{
  const s=await shop('/products/cap-a/');const {detailPhoto}=s.mod('detail');
  const preview='/visual/velocity/'+'b'.repeat(64)+'.webp';let calls=0;
  const photo=await detailPhoto({id:'cap-a',preview,hasImage:true},()=>{calls++;return '/mismatch.webp'});
  assert.equal(photo.image,preview);assert.equal(calls,0);
  assert.equal(await photo.originalPhoto(),null);assert.equal(await photo.originalPhoto(),null);assert.equal(calls,1);
  const inline=await detailPhoto({id:'cap-a',image:'/fixture.webp'},()=>{throw Error('not reached')});
  assert.equal(inline.image,'/fixture.webp');
});
test('newer detail selection wins if an older load resolves last',async()=>{
  const s=await shop('/products/cap-a/');healthy(s);
  const {startProductDetail}=s.mod('detail'),gate=deferred();
  const earlier=startProductDetail({location:new URL('/products/cap-c/',base),load:()=>gate.promise});
  const latest=await startProductDetail({location:new URL('/products/cap-b/',base)});
  assert.equal(latest.id,'cap-b');gate.finish();await earlier;await tick();
  assert.equal(s.q('h1').textContent,'Second tone cap');assert.equal(s.all('#catalogue-offer').length,1);
  assert.equal(JSON.parse(s.q('#catalogue-offer').textContent).offers.price,'2.40');
});
test('repeated mounts retire the previous product purchase binding',async()=>{
  const s=await shop('/products/cap-a/');healthy(s);
  const {startProductDetail}=s.mod('detail');
  await startProductDetail({location:new URL('/products/cap-b/',base)});
  assert.equal(s.view.handlers.get('apparition:store-status').size,1);
  await startProductDetail({location:new URL('/products/delisted/',base)});
  assert.equal(s.view.handlers.get('apparition:store-status').size,0);
});
test('image lookup failure is optional but pricing metadata failure is terminal',async()=>{
  const r=rows();r[0].image_identity='b'.repeat(64);
  const s=await shop('/products/cap-a/',{rows:r,image:async()=>'/fixture.webp'});
  healthy(s);assert.deepEqual(s.log.images,['cap-a']);assert.equal(s.q('.product-image').getAttribute('src'),'/fixture.webp');
  const bad=await shop('/products/cap-a/',{rows:r,failLoad:true});assert.deepEqual(bad.log.images,[]);
  assert.equal(bad.q('.product-purchase'),null);
});

for(const enhance of ['before','after']){
  test('shopping presentation '+enhance+' mount retains filter chips and Reset',async()=>{
    const s=await shop('/components/?category=capacitors&nf=22',{enhance});healthy(s);
    assert.equal(s.all('.u-chips').length,1);assert.match(s.q('.u-filter').textContent,/Capacitors/);
    assert.deepEqual(s.ids(),['cap-a','cap-b']);s.q('.u-filter').click();s.notify(s.q('#component-status'));await tick();
    assert.equal(s.ids().length,7);assert.equal(s.q('.u-chips').hidden,true);
    s.search('fwx');s.notify(s.q('#component-status'));s.q('.u-clear').click();
    assert.equal(s.doc.activeElement,s.q('.tools input'));assert.equal(s.q('.tools input').value,'');
  });
  test('shopping presentation '+enhance+' mount compares two variants',async()=>{
    const s=await shop('/products/pot-short/',{enhance});healthy(s);
    assert.equal(s.all('.u-jumps').length,1);
    const select=s.q('.product-comparison select');select.value='Pot-Long';select.fire('change');
    assert.ok(s.all('.u-different').length>=3);assert.match(s.q('.u-difference').textContent,/differing rows/);
    select.value='';select.fire('change');assert.equal(s.q('.u-difference').textContent,'');assert.equal(s.log.writes,0);
  });
}
test('missing prerequisite kit definition uses recovery instead of allowing a purchase',async()=>{
  for(const path of ['/components/','/products/cap-a/']){
    const s=await shop(path,{emptyKit:true});
    assert.match(s.log.errors[0]?.message||'',/Les Paul Wiring Kit Definition is unavailable/);
    assert.match(s.q('main').textContent,/temporarily unavailable/);
    assert.equal(s.log.writes,0);assert.equal(s.log.packs,0);assert.equal(s.q('.product-purchase'),null);
  }
});
test('returning from the main skip link preserves search, value and facets',async()=>{
  const s=await shop('/components/?category=capacitors&nf=22');
  s.search('film');s.facet('Availability','In stock only');assert.deepEqual(s.ids(),['cap-a']);
  s.location.hash='#main';s.view.fire('popstate');s.view.fire('hashchange');
  s.location.hash='';s.view.fire('popstate');s.view.fire('hashchange');
  assert.deepEqual(s.ids(),['cap-a']);assert.equal(s.q('.tools input').value,'film');
});
test('hash jump to the next category cannot leave a stale typed search',async()=>{
  const s=await shop('/components/');s.search('FX-cap-a');
  s.location.hash='#potentiometers';s.view.fire('popstate');s.view.fire('hashchange');await tick();
  assert.deepEqual(s.ids(),['pot-short','Pot-Long']);
  s.location.hash='';s.view.fire('hashchange');assert.equal(s.ids().length,7);
});
test('no late module errors after the recovery panel replaces a delayed listing',async()=>{
  const gate=deferred(),s=await shop('/components/',{pending:true,loading:gate.promise});
  s.log.timers.get(15000)();await s.settle();gate.finish();await tick();await tick();
  assert.equal(s.log.errors.length,0);assert.equal(s.view.handlers.get('apparition:store-status')?.size||0,0);
});
test('basket handoff does not change the product, charge amount or quantity for a disabled page',async()=>{
  const s=await shop('/products/cap-a/',{state:'ORDERS_PAUSED'});healthy(s);
  const button=s.q('.product-purchase button.button');
  assert.ok(button.disabled);button.click();assert.equal(s.log.writes,0);
  s.view.apparitionStoreState={state:'OPEN'};s.view.fire('apparition:store-status');assert.ok(!button.disabled);
  s.view.apparitionStoreState={state:'ORDERS_PAUSED'};button.click();assert.equal(s.log.writes,0);
  assert.match(s.all('.product-purchase .product-feedback').find(p=>!p.id).textContent,/paused/);
  s.view.apparitionStoreState={state:'OPEN'};s.view.fire('apparition:store-status');
  button.click();assert.equal(s.log.writes,1);assert.deepEqual(Object.keys(s.items()[0]).sort(),['id','product','quantity','sku']);
  assert.equal(s.items()[0].sku,'cap-a');assert.equal(s.items()[0].quantity,1);
});
