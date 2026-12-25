// Numeric and journey invariants, using actual Hub markup, modules and Forge
// decoding. Inert kit seed, no network, live services or computed layout.
import {fixture,pages,read,click} from './hub-fixture-0245.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const home='/luthier-hub/',forge='/visual/velocity/signal-67/';
const f=fixture(home,{headless:true});
const {experiment}=(await f.load(home+'bench.mjs')).namespace;
const {trials}=(await f.load('/grimoire/trials.mjs')).namespace;
const {labState,matching,marking}=(await f.load('/grimoire/numbers.mjs')).namespace;
const {trails}=(await f.load('/grimoire/trails.mjs')).namespace;
const {ja:decode}=(await f.load(forge+'core.mjs')).namespace;
const {frequencyResponse}=(await f.load('/electronics/response/engine.mjs')).namespace;
function circuit(href){
 const url=new URL(href,f.location);assert.equal(url.pathname,'/circuit-forge/');
 assert.deepEqual([...url.searchParams.keys()].sort(),['mode','sf']);
 const {state,notice}=decode(url.search);assert.ok(state,notice);
 assert.equal(state.configuration.position,'neck');return state;
}
test('Forge shipped state reader handles incomplete and malformed links',()=>{
 const src=read(forge+'circuit-forge/app.mjs');assert.match(src,/ja as Nt\b/);assert.match(src,/Nt\(window.location.search\)/);
 for(const suffix of ['','?sf=%7B','?sf='+('a'.repeat(12001))])assert.equal(decode(suffix).state,null);
});
const options=name=>f.id('tb-'+name).options.map(x=>x.value);
for(const [wiring,layout] of Object.entries({modern:[3,2,1],'50s':[2,1,2],'60s':[3,1,2]})){
 test('80 '+wiring+' tone bench configurations survive Forge decoding',()=>{
  let count=0;
  for(const pot of options('pot').map(Number))for(const cap of options('cap'))for(const bleed of options('bleed')){
   const result=experiment({wiring,pot,cap,bleed,volume:6.5,tone:3}),d=result.diagram;
   assert.deepEqual([d.feed,d.input,d.ground],layout);
   assert.equal(d.nf,Number(cap)*1000);assert.equal(!!d.bypass,bleed!=='none');
   assert.match(result.measurement,/4 kHz .*?-?\d+\.\d dB/);
   const parsed=circuit(result.href),state=parsed.configuration;
   assert.equal(state.wiring,wiring);assert.equal(state.neckCap,cap);assert.equal(state.bleed,bleed);
   assert.equal(parsed.responseAssumptions.channels.neck.volumePot,pot);
   assert.equal(parsed.controlPositions.neck.volume,6.5);assert.equal(parsed.controlPositions.neck.tone,3);count++;
  }
  assert.equal(count,80);
 });
}
test('muted bench uses explicit explanation and retains zero position',()=>{
 const result=experiment({volume:0});assert.match(result.measurement,/Volume at zero/);
 assert.equal(circuit(result.href).controlPositions.neck.volume,0);
});
for(const [key,trial] of Object.entries(trials)){
 test(key+' A/B handoff at each of 10 positions, finite response and no fixture mutation',()=>{
  const snapshot=JSON.stringify(trial);
  for(let i=1;i<=10;i++)for(const side of [0,1]){
   const {state,url}=labState(trial,side,i),parsed=circuit(url),channel=parsed.responseAssumptions.channels.neck;
   assert.equal(parsed.controlPositions.neck[trial.knob],i);
   assert.equal(state.volume,parsed.controlPositions.neck.volume);assert.equal(state.tonePosition,parsed.controlPositions.neck.tone);
   assert.equal(channel.volumePot,state.volumePot);assert.equal(channel.tonePot,state.tonePot);
   assert.equal(state.cableC,parsed.responseAssumptions.cableC);assert.equal(state.toneCap,Number(parsed.configuration.neckCap)*1000);
   const wave=frequencyResponse(state,181);assert.equal(wave.length,181);assert.ok(wave.every(s=>Number.isFinite(s.current)));
  }
  assert.equal(JSON.stringify(trial),snapshot);
 });
}
test('unsupported study inputs are rejected',()=>{
 for(const args of [[0,0],[0,11],[1,1.5],[2,5]])assert.throws(()=>labState(trials.bleed,...args));
});
for(const trail of trails){
 test('reading path '+trail.id+' has valid previous, next, resume and finish links',async()=>{
  for(const [index,step] of trail.steps.entries()){
   const g=fixture(step.url+'?trail='+trail.id);await g.boot();
   const trailHome=home+'#path-'+trail.id,back=g.doc.querySelector('[data-reading] a');
   assert.equal(back.pathname+back.hash,trailHome);const tracker=g.doc.querySelector('.g-route');
   assert.equal(tracker.hidden,false);assert.ok(tracker.textContent.includes('Step '+(index+1)+' of '+trail.steps.length));
   const links=tracker.querySelectorAll('a');assert.equal(links.length,index?2:1);
   const destination=n=>new URL(n.url+'?trail='+trail.id,g.location).href;
   if(index)assert.equal(links[0].href,destination(trail.steps[index-1]));
   const expected=trail.steps[index+1]?destination(trail.steps[index+1]):new URL(trailHome,g.location).href;
   assert.equal(links.at(-1).href,expected);assert.equal(g.doc.querySelector('.g-resume a').href,expected);
  }
 });
}
test('unknown trail does not rewrite the ordinary back link',async()=>{
 const g=fixture(trails[0].steps[0].url+'?trail=unlisted');
 const before=g.doc.querySelector('[data-reading] a').href;await g.boot();
 assert.equal(g.doc.querySelector('.g-route').hidden,true);assert.equal(g.doc.querySelector('[data-reading] a').href,before);
});
test('all five standalone lab guides render their own study and launch A & B',async()=>{
 let count=0;
 for(const p of Object.keys(pages)){
  if(p===home||!read(p+'index.html').includes('data-experiment='))continue;
  const g=fixture(p);await g.boot();count++;
  assert.equal(g.id('g-preset').value,g.id('compare').dataset.experiment);
  for(const letter of ['a','b'])circuit(g.id('g-'+letter).href);
  for(const width of [350,720]){
   g.id('g-graph').clientWidth=width;g.id('g-knob').value='4';g.id('g-knob').fire('input');
   const svg=g.id('g-graph').querySelector('svg');
   assert.equal(svg.getAttribute('role'),'img');assert.match(svg.getAttribute('aria-label'),/20 Hz/);
   assert.ok(svg.querySelectorAll('path').every(x=>!/NaN|Infinity/.test(x.getAttribute('d'))));
   assert.equal(g.id('g-readout').children.length,2);assert.match(g.id('g-readout').textContent,/dB/);
  }
 }
 assert.equal(count,5);
});
test('all 12 diagnostic outcomes lead to shipped guides and valid next steps',async()=>{
 const g=fixture(home+'#fault-finder');await g.boot();
 const panel=g.id('diagnostic'),choices=()=>panel.querySelectorAll('.finder-choices button');
 for(let i=0;i<4;i++)for(let j=0;j<3;j++){
  choices()[i].click();choices()[j].click();
  const links=panel.querySelectorAll('a');assert.equal(links.length,2);
  for(const a of links){
   assert.ok(read(a.pathname+'index.html').length);
   if(a.hash)assert.ok(read(a.pathname+'index.html').includes('id="'+a.hash.slice(1)+'"'),a.hash);
  }
  assert.match(panel.textContent,/Unplug/);assert.equal(g.doc.activeElement.tagName??g.doc.activeElement.localName,'h3');
  panel.querySelectorAll('button')[0].click();assert.equal(choices().length,3);
  panel.querySelectorAll('button')[1].click();assert.equal(choices().length,4);
 }
});
test('each study selection pairs the approved image and a shipped article',async()=>{
 const g=fixture();await g.boot();const tabs=g.doc.querySelectorAll('.study-options button');
 assert.equal(tabs.length,4);for(const tab of tabs){
  tab.click();assert.equal(tab.getAttribute('aria-pressed'),'true');
  assert.equal(tabs.filter(b=>b.getAttribute('aria-pressed')==='true').length,1);
  assert.ok(pages[g.id('study-article').pathname]);assert.ok(read(new URL(g.doc.querySelector('.edition-plate img').src).pathname).length);
 }
});
test('decoder clears stale product link on error, then recovers',async()=>{
 const g=fixture(home+'reading-guitar-capacitor-codes/');await g.boot();const box=g.doc.querySelector('[data-sheet]');
 const code=box.querySelector('[name="code"]'),link=box.querySelector('.g-part'),value=box.querySelector('.g-reading');
 for(const [entry,pf,tol,path] of [['223J',22000,5,'/products/cde-022/'],['473k',47000,10,'/products/cde-047/'],['181',180,undefined,'/products/bleed-prs/'],['102M',1000,20,home+'treble-bleeds/']]){
  code.value=entry;box.fire('input');assert.equal(marking(entry).pf,pf);assert.equal(marking(entry).tol,tol);
  assert.equal(link.hidden,false);assert.equal(link.pathname,path);assert.match(value.textContent,/pF/);
  code.value='223J 600V';box.fire('input');assert.ok(link.hidden);assert.equal(link.getAttribute('href'),null);
 }
});
test('matching pair/quad, inclusive boundaries and invalid readings',()=>{
 assert.ok(matching('22','5','20',['20.9','23.1']).inside.every(Boolean));
 assert.equal(matching('500','10','2',['500','510','502','507']).within,true);
 assert.equal(matching('500','10','2',['500','510.000001']).within,false);
 for(const raw of ['','0','-1','0.0000001','Infinity','2e2'])assert.throws(()=>matching('22','5','2',['21',raw]));
});
test('changing units clears prior readings and hides extra fields for pairs',async()=>{
 const g=fixture(home+'matching-guitar-pots-and-capacitors/');await g.boot();
 const box=g.doc.querySelector('[data-sheet]'),field=n=>box.querySelector('[name="'+n+'"]');
 assert.match(box.querySelector('.g-reading').textContent,/1.402%/);assert.equal(field('v2').disabled,true);
 field('count').value='4';box.fire('input');assert.equal(field('v2').disabled,false);
 field('unit').value='µF';box.dispatchEvent({type:'change',target:field('unit')});
 for(const key of ['ideal','v0','v1','v2','v3'])assert.equal(field(key).value,'');
});
test('fit worksheet flags incompatible dimensions and negative input',async()=>{
 const g=fixture(home+'will-a-replacement-guitar-pot-fit/');await g.boot();
 const box=g.doc.querySelector('[data-sheet]'),out=box.querySelector('.g-reading');
 const update=(i,v)=>{box.querySelector('[name="d'+i+'"]').value=v;box.fire('input')};
 update(0,'8');update(2,'10');assert.match(out.textContent,/exceeds/);
 update(1,'12');update(3,'12');assert.match(out.textContent,/No usable thread/);
 update(2,'-1');assert.match(out.textContent,/positive/);
});
test('actual guitar study link transfers only supported neck controls back to the Hub',async()=>{
 const stage=read(forge+'circuit-forge/ii/stage.mjs'),a=stage.indexOf('let i=a("[data-study]")'),b=stage.indexOf('}function $()',a);
 assert.ok(a>0&&b>a);
 const t={wiring:'50s',label:'private-test-marker',controls:[{id:'neckVolume',pot:300,position:4,bleed:'prs'},{id:'neckTone',pot:500,position:5,capacitor:'0.033'}]};
 const link={};vm.runInNewContext(stage.slice(a,b),{t,URLSearchParams,a:()=>link,J:()=>'les-paul',Z:()=>'les-paul',be:x=>x},{timeout:500});
 assert.ok(!link.href.includes(t.label));const g=fixture(link.href);await g.boot();
 const parsed=circuit(g.id('tb-forge').href);
 assert.equal(parsed.configuration.wiring,'50s');assert.equal(parsed.configuration.bleed,'prs');
 assert.equal(parsed.configuration.neckCap,'0.033');assert.equal(parsed.responseAssumptions.channels.neck.volumePot,300);
 assert.equal(parsed.controlPositions.neck.volume,4);assert.equal(parsed.controlPositions.neck.tone,5);
});
// Exercise the actual workbench URL serializer/reader with the shipped Forge
// normalisers. Deliberately exclude app bootstrap and the project backend.
async function projectTools(){
 const core=(await f.load(forge+'core.mjs')).namespace;
 const src=read(forge+'circuit-forge/app.mjs');
 const from=src.indexOf('var Ft=1,ho='),until=src.indexOf('function xi(',from);
 assert.ok(from>0&&until>from);
 const mem=new Map(),storage={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)};
 const tools=vm.runInNewContext(src.slice(from,until)+';({be,Fe,Pn,En,Tn})',{
  structuredClone,URL,URLSearchParams,Be:core.ha,Ce:core.i,io:core.Q,Nt:core.ja,
  globalThis:{sessionStorage:storage,crypto:{randomUUID:()=>'synthetic'}}
 },{timeout:500});
 const project=tools.be({version:1,name:'private-name',extensions:{note:'private-note'},
  electronics:{version:2,instrument:{...core.K('les-paul'),label:'private-label'}}});
 return {tools,mem,storage,project};
}
test('actual shared project omits label, notes, local identifiers and names',async()=>{
 const {tools,mem,project}=await projectTools();
 const url=new URL(tools.Pn(project),f.location);
 assert.equal(mem.size,0);assert.ok(!url.href.includes('private-'));assert.ok(!url.searchParams.has('wp'));
 const {project:p}=tools.En(url.search);assert.equal(p.name,'');assert.equal(p.electronics.instrument.label,'');
 assert.equal(p.electronics.instrument.reference,'les-paul');assert.equal(Object.keys(p.extensions).length,0);
});
test('local project reopening retains the label and note only in the same session',async()=>{
 const {tools,mem,project}=await projectTools();
 const url=new URL(tools.Fe('/circuit-forge/',project),f.location);
 assert.ok(!url.href.includes('private-'));assert.ok(url.searchParams.has('wp'));
 const {project:p}=tools.En(url.search);assert.equal(p.name,project.name);assert.equal(p.extensions.note,project.extensions.note);
 assert.equal(p.electronics.instrument.label,'private-label');
 mem.clear();assert.equal(tools.En(url.search).project.name,'');
});
test('actual mixed local records remain recoverable before explicit repair',async()=>{
 const {tools,mem,project,storage}=await projectTools(),store=tools.Tn(storage);
 store.save(project,'fixture1');const [[key,value]]=mem;
 const raw=JSON.parse(value);raw.entries.push({id:'fixture2',project:{version:20}});
 mem.set(key,JSON.stringify(raw));assert.equal(store.restore('fixture1').name,project.name);
 assert.throws(()=>store.save(project,'fixture3'));assert.equal(JSON.parse(mem.get(key)).entries.length,2);
 store.clearInvalid();assert.equal(store.list().entries.length,1);assert.equal(store.restore('fixture1').name,project.name);
});
test('project capacity is enforced without losing the last valid entry',async()=>{
 const {tools,project,storage}=await projectTools(),store=tools.Tn(storage);
 for(let i=1;i<=25;i++)store.save(project,'fixture'+i);
 assert.throws(()=>store.save(project,'extra'));assert.equal(store.list().entries.length,25);
 assert.equal(store.restore('fixture25').name,project.name);
});
