// Node 24. Local handler checks on the shipped Signal Forge bundle, with synthetic
// events, storage and circuits. No app bootstrap, cloud modules, rendering or HTTP.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {Events,makeDocument} from './shop-dom-0145.mjs';
const read=p=>readFileSync(resolve(process.argv[2],p),'utf8');
const id='visual/velocity/signal-67/circuit-forge/app.mjs',src=read(id);
const markup=read('circuit-forge/index.html');
function part(start,end){
 const i=src.indexOf(start),j=src.indexOf(end,i+1);
 assert.ok(i>=0&&j>i&&src.lastIndexOf(start)===i,start);
 return src.slice(i,j);
}
const projects=part('function Tn(','function xi(')+part('function In(','function Nn(')+part('function Rn(','function Si(');
const touch=part('function Un(','var Ai=');
test('shipped Forge entry, matching preload and active handlers',()=>{
 const targets=[...markup.matchAll(/(?:src|href)="([^"]+)"/g)].map(m=>m[1]).filter(url=>url.split('?')[0]==='/'+id);
 assert.equal(targets.length,2);assert.equal(targets[0],targets[1]);
 for(const fn of ['Un','In','Rn'])assert.ok(src.split(fn+'(').length>=3);
});
const project={name:'Synthetic',electronics:{version:1}};
const item={id:'sample',project};
function start(entries=[item]){
 const view=new Events(),doc=makeDocument('<main class="fixture"></main>',new URL('https://fixture.invalid/'),view);
 const root=doc.createElement('section');doc.body.append(root);
 const make=doc.createElement;doc.createElement=tag=>Object.assign(make(tag),{select(){this.selected=true}});
 const data={raw:JSON.stringify({version:1,entries}),writes:0,getItem(){return this.raw},
 setItem(k,v){this.writes++;this.raw=v},removeItem(){this.writes++;this.raw=null}};
 const fake={crypto:{randomUUID:()=> 'mock-id'},localStorage:data,sessionStorage:null};
 const ctx=vm.createContext({globalThis:fake,structuredClone,URL,ho:'synthetic',gt:x=>x,be:x=>{
  if(!x?.electronics)throw Error('Unreadable');return structuredClone(x)
 },Oe:()=>project,Pn:()=>'/circuit-forge/?sf=test',location:doc.location,navigator:{}});
 const api=vm.runInContext(projects+';({Tn,In,Rn})',ctx,{timeout:500});
 const opts={getCircuit:()=>({state:{guitar:'les-paul'}}),navigate:()=>assert.fail('No navigation expected')};
 const button=label=>root.querySelectorAll('button').find(x=>x.textContent===label);
 const click=async b=>{assert.ok(b);for(const fn of b.handlers.get('click').keys())await fn()};
 return {root,api,opts,data,fake,button,click,store:api.Tn(data)};
}
for(const kind of ['localStorage','sessionStorage']){
 test('blocked '+kind+' getter leaves Forge mounted with a useful status',async()=>{
  const {root,api,opts,fake,button,click}=start();
  Object.defineProperty(fake,kind,{get(){throw Error('denied')}});
  if(kind==='localStorage'){
   api.In(root,opts);assert.ok(button('New / reset'));
   await click(button('Save current'));assert.match(root.textContent,/cannot|unavailable|could not/i);
   await click(button('Copy circuit link'));assert.match(root.textContent,/field below/);
  }else{
   const ui=api.Rn(root,opts);assert.equal(ui.context,null);await click(ui.send);
   assert.match(ui.status.textContent,/storage|transfer|unavailable/i);assert.equal(ui.send.disabled,false);
  }
 });
}
test('local workbench save, rename, duplicate, restore clone and delete',()=>{
 const {store}=start([]);const id=store.save(project,'abc');
 store.rename(id,'Updated');const other=store.duplicate(id);
 const copy=store.restore(id);copy.name='Edited';
 assert.equal(store.restore(id).name,'Updated');assert.equal(store.restore(other).name,'Updated copy');
 store.delete(id);assert.equal(store.list().entries.length,1);
});
for(const op of ['save','rename','duplicate','delete']){
 test('partial project data survives '+op+' until explicit clear',()=>{
  const {data,store}=start([item,{id:'bad',project:null}]);
  assert.ok(store.list().notice);assert.equal(store.restore(item.id).name,project.name);
  assert.throws(()=>op==='save'?store.save(project,'second'):store[op](item.id,'Revised'));
  assert.equal(data.writes,0);store.clearInvalid();assert.equal(store.list().notice,'');
  assert.equal(store.restore(item.id).name,project.name);
 });
}
test('temporary read denial cannot authorise clearing storage',()=>{
 const {store,data}=start();data.getItem=()=>{throw Error('denied')};
 assert.ok(store.list().notice);try{store.clearInvalid()}catch{}
 assert.equal(data.writes,0);
});
test('explicit clear still handles malformed JSON',()=>{
 const {store,data}=start();data.raw='broken';assert.ok(store.list().notice);
 store.clearInvalid();assert.equal(data.raw,null);
});
test('single project deletion uses a consistent snapshot',()=>{
 const {store,data}=start([item,{...item,id:'keep'}]);let reads=0;
 data.getItem=()=>{if(++reads>1)throw Error('read denied');return data.raw};
 store.delete(item.id);assert.equal(JSON.parse(data.raw).entries[0].id,'keep');
});
test('write failure retains workbench state and does not report success',async()=>{
 const {api,root,opts,data,click,button}=start();data.setItem=()=>{throw Error('quota exceeded')};
 api.In(root,opts);await click(button('Save current'));assert.match(root.textContent,/quota exceeded/);
 assert.equal(JSON.parse(data.raw).entries.length,1);
});
function mobile(){
 const media=Object.assign(new Events(),{matches:true});
 const view={matchMedia:()=>media},doc=makeDocument('<main class="fixture"></main>',new URL('https://fixture.invalid/'),view);
 const mount=doc.createElement('div'),viewport=doc.createElement('div'),wire=doc.createElement('div');
 wire.selector='[data-wire]';wire.dataset.wire='input';mount.append(wire);viewport.append(mount);doc.body.append(viewport);
 const chosen=[];
 for(const id of ['forge-inspector-expand','forge-zoom-in','forge-zoom-out','forge-fit','forge-zoom-value','forge-explore','forge-diagram-key','forge-touch-choices']){
  doc.body.append(Object.assign(doc.createElement('button'),{id}));
 }
 viewport.setPointerCapture=()=>{};viewport.getBoundingClientRect=()=>({x:0,y:0});
 const fn=vm.runInNewContext(touch+';Un',{window:view,document:doc,Dn:()=>null},{timeout:500});
 const panelController={closePanel(){},openPanel(){}};
 fn({mount,viewport,onChoose:(...args)=>chosen.push(args),onLayoutChange(){},panelController});
 function fire(type,props={}){
  const e={type,pointerId:1,clientX:5,clientY:6,button:0,pointerType:'touch',target:wire,detail:1,
    preventDefault(){this.prevented=true},stopPropagation(){this.stopped=true},...props};
  viewport.dispatchEvent(e);return e;
 }
 return {fire,chosen,media,zoom:()=>doc.getElementById('forge-zoom-value').textContent};
}
test('small touch jitter selects once and suppresses duplicate click',()=>{
 const {fire,chosen}=mobile();fire('pointerdown');fire('pointermove',{clientX:7});fire('pointerup',{clientX:7});
 assert.deepEqual(chosen,[['wire','input']]);assert.ok(fire('click').stopped);assert.ok(!fire('click').stopped);
});
for(const moved of [false,true])test('fit-scale drag is not a tap, move event '+moved,()=>{
 const {fire,chosen}=mobile();fire('pointerdown');if(moved)fire('pointermove',{clientX:60});
 fire('pointerup',{clientX:moved?5:60});assert.equal(chosen.length,0);assert.ok(fire('click').stopped);
});
test('cancelled gesture does not consume keyboard activation',()=>{
 const {fire,chosen}=mobile();fire('pointerdown');fire('pointerdown',{pointerId:2,clientX:70});
 fire('pointercancel');fire('pointercancel',{pointerId:2});assert.equal(chosen.length,0);
 assert.ok(!fire('click',{detail:0}).prevented);
});
test('pinch with coincident points cannot set non-finite zoom',()=>{
 const {fire,zoom}=mobile();fire('pointerdown');fire('pointerdown',{pointerId:2});fire('pointermove');
 assert.equal(zoom(),'100%');fire('keydown',{key:'+'});assert.equal(zoom(),'150%');
});
test('keyboard zoom bounds and fit',()=>{
 const {fire,zoom}=mobile();for(let i=0;i<9;i++)assert.ok(fire('keydown',{key:'='}).prevented);
 assert.equal(zoom(),'400%');fire('keydown',{key:'-'});assert.equal(zoom(),'350%');
 fire('keydown',{key:'0'});assert.equal(zoom(),'100%');assert.ok(!fire('keydown',{key:'Tab'}).prevented);
});
test('desktop transition abandons in-flight touch',()=>{
 const {fire,chosen,media}=mobile();fire('pointerdown');media.matches=false;media.fire('change');
 fire('pointerup');assert.equal(chosen.length,0);
});
test('keyboard click immediately after a touch remains active',()=>{
 const {fire}=mobile();fire('pointerdown');fire('pointerup');
 assert.ok(!fire('click',{detail:0}).stopped);
});
test('pinch magnifies without selecting then a fresh tap works',()=>{
 const {fire,zoom,chosen}=mobile();fire('pointerdown');fire('pointerdown',{pointerId:2,clientX:25});
 fire('pointermove',{pointerId:2,clientX:45});assert.equal(zoom(),'200%');
 fire('pointerup',{pointerId:2,clientX:45});fire('pointerup');assert.equal(chosen.length,0);
 fire('pointerdown');fire('pointerup');assert.equal(chosen.length,1);
});
test('rejected project save after read failure retains all prior entries',()=>{
 const {store,data}=start();data.getItem=()=>{throw Error('read denied')};
 assert.throws(()=>store.save(project));assert.equal(data.writes,0);
});
function entry(reduced){
 const body=markup.match(/<script>(\(function\(\)\{[\s\S]*?window\.__forgeEntry[\s\S]*?)<\/script>/)[1];
 const document=makeDocument('<main class="fixture"></main>',new URL('https://fixture.invalid/'),{});
 const classes=document.classList;
 document.documentElement={classList:{...classes,remove:(...args)=>args.forEach(c=>classes.remove(c))}};const alert=document.createElement('div');
 alert.id='forge-entry-error';alert.setAttribute('hidden','');document.body.append(alert);
 const timers=new Map(),window={};
 vm.runInNewContext(body,{document,window,matchMedia:()=>({matches:reduced}),performance:{now:()=>0},
  requestAnimationFrame:cb=>cb(),clearTimeout:t=>timers.delete(t),
  setTimeout:(cb,t)=>{if(t===0)cb();else timers.set(t,cb);return t}},{timeout:500});
 return {window,timers,alert,has:name=>document.classList.contains('forge-'+name)};
}
for(const reduced of [true,false]){
 test('Forge entry handoff and timer cleanup, reduced motion '+reduced,async()=>{
  const {window,timers,has}=entry(reduced);assert.equal(has('entry-brief'),reduced);assert.ok(has('entering'));
  await window.__forgeEntry.ready();assert.ok(!timers.has(8000));assert.ok(!has('entering'));
  assert.ok(has('entry-handoff'));timers.get(240)();assert.ok(!has('entry-brief'));assert.ok(!has('entry-handoff'));
 });
}
test('watchdog reveals reload action and resists late completion',async()=>{
 const {window,timers,has,alert}=entry(true);timers.get(8000)();await window.__forgeEntry.ready();
 assert.ok(has('entry-failed'));assert.equal(alert.getAttribute('hidden'),null);assert.ok(!has('entering'));
 assert.ok(markup.includes('onclick="location.reload()">Reload Signal Forge'));
});
