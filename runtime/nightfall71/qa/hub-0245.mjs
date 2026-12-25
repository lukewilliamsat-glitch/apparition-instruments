// node --no-warnings --experimental-vm-modules hub-0245.mjs WORK/site
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,read,pages,click} from './hub-fixture-0245.mjs';
const home='/luthier-hub/';
async function hub(suffix='',opts={}){
 const f=fixture(home+suffix,opts);await f.boot();
 f.cards=f.doc.querySelectorAll('[data-search]');
 f.results=()=>f.cards.filter(c=>!c.hidden).map(c=>c.querySelector('a').pathname);
 f.search=term=>{const input=f.id('hub-search');input.value=term;input.fire('input');return f.results()};
 return f;
}
test('shipped index has one card per article and six legacy category pages',async()=>{
 const f=await hub();const guides=Object.keys(pages).filter(p=>read(p+'index.html').includes('data-reading='));
 assert.equal(guides.length,34);assert.deepEqual(f.results().sort(),guides.sort());
 const categories=Object.keys(pages).filter(p=>p.includes('/categories/'));assert.equal(categories.length,6);
 for(const path of categories){
  const dest=fixture(path).doc.querySelectorAll('a').filter(a=>a.pathname.startsWith(home));
  assert.ok(dest.length);for(const a of dest)assert.ok(pages[a.pathname],a.pathname);
 }
});
for(const group of [['22 nF','0.022 μF','0.022 µF','22000pF','.022'],['47nF','47000 pF','0.0470'],['500k','500 kΩ','500000 ohms','0.5 MΩ'],['1M','1 MΩ','1000 kΩ'],['pickup colours','pickup colors'],['treble bleed','treble-bleed']]){
 test('equivalent searches '+group.join(' / '),async()=>{
  const f=await hub();const known=f.search(group[0]);assert.ok(known.length);
  for(const term of group.slice(1))assert.deepEqual(f.search(term),known,term);
 });
}
for(const term of ['20 nF','40 nF','50k']){
 test('no false component values for '+term,async()=>{
  const f=await hub();assert.deepEqual(f.search(term),[]);assert.equal(f.id('hub-empty').hidden,false);
 });
}
test('permalink, saved-only privacy, legacy filter, reset and return',async()=>{
 const f=await hub('?q=pot&topic=legacy-basics&study=pots#topics-title');
 assert.ok(f.results().length);assert.equal(f.id('hub-topic').value,'legacy-basics');
 const url=new URL(f.id('hub-permalink').href);
 assert.equal(url.search,'?q=pot&topic=legacy-basics');
 f.id('hub-saved').click();assert.ok(f.id('hub-permalink').hidden);
 f.id('hub-reset').click();assert.equal(f.results().length,34);assert.equal(f.doc.activeElement.id,'hub-search');
 assert.equal(f.location.search,'?study=pots');assert.equal(f.location.hash,'#topics-title');
 assert.equal(f.history.state.prior,true);assert.equal((await hub(f.location.search)).results().length,34);
});
test('ordinary search does not put user-entered text in the address bar',async()=>{
 const f=await hub();f.search('cap + 22 nF');assert.equal(f.location.search,'');
 assert.equal(new URL(f.id('hub-permalink').href).searchParams.get('q'),'cap + 22 nF');
});
test('release filters with navigation history disabled',async()=>{
 const f=await hub('?q=tone#library');f.history.replaceState=()=>{throw Error('disabled')};
 f.id('hub-reset').click();assert.equal(f.results().length,34);
});
test('unknown and repeated bookmarks do not inflate the count',async()=>{
 const f=await hub();const first=f.results()[0];
 f.storage.raw=JSON.stringify([first,first,'/luthier-hub/removed/','/other/',2]);f.view.fire('storage');
 assert.match(f.id('hub-saved').textContent,/· 1$/);f.id('hub-saved').click();
 assert.deepEqual(f.results(),[first]);f.cards[0].querySelector('button').click();
 assert.match(f.id('hub-empty').textContent,/Use \+ Save/);
});
test('back-forward cache restores current bookmarks, including external removal',async()=>{
 const f=await hub();const paths=f.results();f.cards[0].querySelector('button').click();
 f.id('hub-saved').click();assert.deepEqual(f.results(),paths.slice(0,1));
 f.storage.raw=JSON.stringify(paths.slice(1,3));f.view.dispatchEvent({type:'pageshow',persisted:true});
 assert.deepEqual(f.results(),paths.slice(1,3));f.storage.raw=null;f.view.fire('storage');assert.deepEqual(f.results(),[]);
});
for(const failure of ['read','write','bad JSON','bad shape']){
 test('no destructive bookmark write on '+failure,async()=>{
  const f=await hub(),b=f.cards[0].querySelector('button');b.click();
  const saved=f.storage.raw;
  if(failure==='read')f.storage.getItem=()=>{throw Error('denied')};
  if(failure==='write')f.storage.setItem=()=>{throw Error('denied')};
  if(failure==='bad JSON')f.storage.raw='[';
  if(failure==='bad shape')f.storage.raw='{}';
  f.cards[1].querySelector('button').click();assert.equal(f.storage.writes,1);
  assert.match(f.id('hub-count').textContent,/cannot|unavailable|could not/i);
  assert.equal(b.getAttribute('aria-pressed'),'true');
  if(failure==='read'||failure==='write')assert.equal(f.storage.raw,saved);
 });
}
test('stale tab preserves latest known guide saves and ignores unrelated storage keys',async()=>{
 const f=await hub();const paths=f.results();f.storage.raw=JSON.stringify([paths[0]]);
 f.view.dispatchEvent({type:'storage',key:'other'});assert.match(f.id('hub-saved').textContent,/· 0$/);
 f.cards[1].querySelector('button').click();assert.deepEqual(JSON.parse(f.storage.raw),paths.slice(0,2));
});
test('all five signal stages follow focus, pointer and hash changes',async()=>{
 const f=await hub('#signal-output');const steps=f.doc.querySelectorAll('[data-signal-step]');
 assert.equal(steps.length,5);assert.equal(f.id('signal-output').hidden,false);
 for(const [i,step] of steps.entries()){
  step.fire(i%2?'pointerenter':'focus');assert.equal(step.getAttribute('aria-current'),'step');
  assert.deepEqual(f.doc.querySelectorAll('[data-signal-panel]').filter(x=>!x.hidden).map(x=>x.id),[step.hash.slice(1)]);
 }
 await f.go('#signal-volume');assert.equal(f.id('signal-volume').hidden,false);
});
test('reduced motion keeps text visible and preserves anchor navigation',async()=>{
 const f=await hub('#follow-signal',{reduced:true});const a=f.doc.querySelectorAll('[data-signal-step]').at(-1);
 assert.ok(f.doc.querySelectorAll('[data-signal-panel]').every(x=>!x.hidden));
 assert.ok(!click(a).prevented);f.media.matches=false;f.media.fire('change');assert.equal(f.id('signal-output').hidden,false);
});
test('signal link modifier keys retain native link behaviour',async()=>{
 const f=await hub('#follow-signal'),a=f.doc.querySelector('[data-signal-step]');
 for(const mod of ['shiftKey','metaKey','ctrlKey','altKey'])assert.ok(!click(a,{[mod]:true}).prevented);
 assert.ok(click(a).prevented);
});
for(const alias of ['intent-wire','intent-kit']){
 test('legacy '+alias+' lands on the harness path, including hash navigation',async()=>{
  const f=await hub('#'+alias);const target=f.id('path-harness');
  assert.ok(!target.closest('[hidden]'));assert.equal(f.doc.activeElement.id,target.closest('[data-station]').id);
  await f.go('#path-fault');await f.go('#'+alias);assert.equal(target.hidden,false);
 });
}
test('all seven learning choices retain history and focus on compact screens',async()=>{
 const f=await hub('#paths',{narrow:true});const tabs=f.doc.querySelectorAll('[data-question]');
 assert.equal(tabs.length,7);
 for(const tab of tabs){
  assert.ok(!click(tab,{ctrlKey:true}).prevented);
  click(tab);assert.equal(f.location.hash,tab.hash);assert.equal(f.doc.activeElement.id,tab.hash.slice(1));
  assert.ok(!f.doc.activeElement.closest('[hidden]'));assert.equal(f.history.state?.prior,true);
 }
});
test('limited history leaves path switch and focus usable',async()=>{
 const f=await hub('#paths',{narrow:true});f.history.replaceState=()=>{throw Error('blocked')};
 const tab=f.doc.querySelectorAll('[data-question]')[1];click(tab);
 assert.equal(f.doc.activeElement.id,tab.hash.slice(1));assert.equal(f.doc.activeElement.hidden,false);
});
test('default navigation avoids hidden bench and plot work, opening each once',async()=>{
 const f=await hub();assert.ok(!f.imports.includes('/grimoire/plot.mjs'));assert.equal(f.id('tb-lesson').hidden,true);
 await f.go('#compare');assert.match(f.id('g-readout').textContent,/dB/);
 await f.go('#tone-bench');assert.ok(!f.id('tb-lesson').hidden);assert.match(f.id('tb-measure').textContent,/dB/);
 f.id('tb-volume').value='3';f.id('tb-lesson').fire('input');
 await f.go('#paths');await f.go('#compare');await f.go('#tone-bench');
 assert.equal(f.id('tb-v').textContent,'3');assert.deepEqual(f.imports.sort(),['/grimoire/plot.mjs','/luthier-hub/bench.mjs']);
});
test('bench failure keeps static article and other stations usable',async()=>{
 const f=await hub('#tone-bench',{fail:'/luthier-hub/bench.mjs'});
 assert.equal(f.id('tb-intro').hidden,false);assert.ok(f.id('tb-intro').querySelector('a').href.includes('modern-vs-50s'));
 await f.go('#compare');assert.match(f.id('g-readout').textContent,/dB/);
});
test('plot failure retains direct Signal Forge escape',async()=>{
 const f=await hub('#compare',{fail:'/grimoire/plot.mjs'});
 assert.equal(f.id('compare').querySelector('a').pathname,'/circuit-forge/');
});
test('direct compare and legacy response links honour the chosen study',async()=>{
 for(const hash of ['compare','intent-response']){
  const f=await hub('?study=pots#'+hash);assert.ok(!f.id('compare').closest('[hidden]'));
  assert.equal(f.id('g-preset').value,'pots');assert.match(f.id('g-readout').textContent,/dB/);
 }
});
test('Forge return parameters reach tone bench, no private fields in onward link',async()=>{
 const f=await hub('?source=forge&volume=4.5&tone=3&pot=250&cap=0.047&name=synthetic#tone-bench');
 const link=new URL(f.id('tb-forge').href);
 assert.equal(link.pathname,'/circuit-forge/');assert.ok(!link.href.includes('synthetic'));
 const state=JSON.parse(link.searchParams.get('sf'));assert.equal(state.configuration.neckCap,'0.047');
 assert.equal(state.controlPositions.neck.volume,4.5);assert.equal(state.controlPositions.neck.tone,3);
 assert.equal(state.responseAssumptions.channels.neck.volumePot,250);
});
test('changing A/B studies keeps existing browser history state and resets the controls',async()=>{
 const f=await hub('?study=bleed#compare');f.id('g-preset').value='caps';f.id('g-preset').fire('change');
 assert.equal(f.history.state?.prior,true);assert.equal(f.location.search,'?study=caps');
 assert.equal(f.id('g-role').textContent,'Tone');const start=f.id('g-knob').value;
 f.id('g-knob').value='8';f.id('g-knob').fire('input');f.id('g-reset-lab').click();
 assert.equal(f.id('g-knob').value,start);
});
test('disabled history permits continued comparison',async()=>{
 const f=await hub('#compare');f.history.replaceState=()=>{throw Error('disabled')};
 f.id('g-preset').value='pots';f.id('g-preset').fire('change');
 assert.match(f.id('g-readout').textContent,/dB/);assert.match(f.id('g-lab-title').textContent,/pot|load|250/i);
});
test('direct library and signal navigation keeps both experiments dormant',async()=>{
 const f=await hub('#library');await f.go('#follow-signal');await f.go('#intent-wire');await f.go('#topics-title');
 assert.deepEqual(f.imports,[]);assert.ok(f.id('tb-lesson').hidden);
});
test('unstorable guide toggles do not silently erase corrupted records',async()=>{
 const f=await hub();const saved=f.results()[0];f.storage.raw=JSON.stringify([saved]);
 f.view.fire('storage');f.storage.getItem=()=>{throw Error('storage unavailable')};f.view.fire('pageshow');
 f.id('hub-saved').click();assert.deepEqual(f.results(),[saved]);
});
