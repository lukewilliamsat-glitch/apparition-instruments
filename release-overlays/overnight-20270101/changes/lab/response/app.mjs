
import {readings} from '../projects/gaps.mjs';
import {$,esc,actions,device,btn,num,input,select,tell,download} from '../ui.mjs';
import {connect,table,csv} from '../connect.mjs';
import {profiles,modeList,modes} from '../../circuit-forge/iv/profiles.mjs';
import {encode,decode,check,preset,curve,bleeds,frequency} from '../../circuit-forge/iv/model.mjs';
import {goals,suggest} from '../study.mjs';
import {simulate,fixture,curveFile,overlay,errors,cable,heightRecord,isShelf,snapshot} from './model.mjs';
import {graph,peak,centre} from './plot.mjs';
const ctx=connect(),root=$('#lab');
const labels=Object.fromEntries(Object.entries(profiles).map(([k,p])=>[k,p.brand+' · '+p.name]));
const tolerances={r:'DCR',l:'Inductance',c:'Winding',cable:'Cable',volPot:'Volume pot',tonePot:'Tone pot',cap:'Tone cap'};
const blank=()=>({bass:null,treble:null,level:null});
let pair=ctx.pair||fixture(),notes={a:blank(),b:blank()},shelf;
if(ctx.config?.measurements&&!decode(location.hash)){
 for(const key of ['a','b'])notes[key]=heightRecord(ctx.config.measurements[key])
}
let side=pair.side?'b':'a',tol={...errors},measured=null,match=true,goal='clear',point=200,rows,chart,a,b,reading,recs;
try{shelf=device('pickup-data',[],isShelf)}catch{}
root.innerHTML=`<div class="workbench">
 <div class="stack">
  <section class="box"><div class="line"><span class="stamp">Source &amp; circuit</span>${btn('copy','Copy A to B')}</div>
   <div class="pills" id="switch"></div><div id="editor"></div></section>
  <form data-do="lead" class="box stack"><div><span class="stamp">Cable calculator</span><h3>Total capacitance</h3></div>
   <div class="pair">${num('metres','Length · m',5,0,100,.01)}${num('rate','pF / m',100,0,1000,.1)}</div>
   ${num('extra','Other cable before buffer · pF',0,0,3000,.1)}
   <button>Set cable on selected side</button></form>
 </div>
 <div class="stack">
  <section class="box folio"><div class="line"><span class="stamp">Transfer · dB / Hz</span><span class="key">101 trials on B</span></div>
   <h2 id="peak"></h2><div id="graph" class="gridpaper"></div>
   <div class="line"><b class="mint">A · dashed</b><b class="gold">B · solid</b><small id="legend"></small></div>
   <label>Inspect frequency<input type="range" id="probe" min="0" max="300" step="1" value="200"></label>
   <div id="numbers" aria-live="polite"></div>
   <p id="model"></p><small>The shaded band spans the 5th to 95th percentiles at each frequency. Each tolerance is sampled independently and uniformly within its limits. Real batches may differ.</small>
   <div id="links" class="actions"></div>
  </section>
  <div class="box" id="compare"></div>
  <details class="box"><summary>Tolerance assumptions for B</summary>
   <form class="stack" data-do="variation"><p>Enter ± percentages. Use zero for a measured part you want to hold fixed. The active model has a fixed source.</p>
   <div class="fields">${Object.entries(tolerances).map(([k,t])=>num(k,t+' · %',tol[k],0,30,.1)).join('')}</div><button>Run trials</button></form></details>
  <section class="box"><span class="stamp">Measured sweep</span><h3>Overlay a response</h3>
   <p>Use a calibrated sweep of input to output gain. A recording spectrum includes the played note, so it cannot stand in for the sweep.</p>
   <div class="pair"><label>CSV · Hz, dB<input id="sweep" type="file" accept=".csv,.tsv,.txt,text/csv"></label>
   ${select('align','Reference',{shape:'Match average level to B',exact:'As measured'},'shape')}</div>
   <small>3 to 10,000 increasing readings within 20 Hz–20 kHz. Optional header Hz,dB. Use a dot for decimals. The file remains in memory here.</small>
   <div class="actions">${btn('demo','Example CSV')}${btn('discard','Remove sweep')}</div><p id="residual"></p>
  </section>
  <div class="box"><span class="stamp">Experiments on B</span><h3>Try a component change</h3>
   ${select('goal','Aim',goals,goal)}<div id="experiments"></div>
   <small>Suggestions compare 3.2 kHz with 320 Hz and prioritise changes close to 2 dB. For low-volume clarity, both cases run at volume 5. Check fit and listen before committing.</small></div>
 </div>
</div>
<section class="box"><div class="line"><div><span class="stamp">On this device</span><h2>My pickup profiles</h2></div><a href="/lab/reference/">Manufacturer references →</a></div>
<div id="library"></div></section>`;
const optional=(k,title,n)=>input(k,title,n??'',`type="number" min="${k==='level'?-140:0}" max="${k==='level'?0:50}" step=".01"`);
const active=()=>profiles[pair[side].id].active;
function editor(){
 const s=pair[side],p=profiles[s.id],h=notes[side];
 $('#switch').innerHTML=['a','b'].map(k=>btn('switch','Edit '+k.toUpperCase(),k,k===side?'primary':'')).join('');
 for(const el of $('#switch').children)el.setAttribute('aria-pressed',el.dataset.key===side);
 $('#editor').innerHTML=`<form class="stack" data-do="apply">
  ${select('id','Start from a pickup',labels,s.id)}
  <small>${p.active?'Buffered source approximation. The preamp voicing is excluded.':p.publishedL?'Nominal values are starting points. Enter the readings for your own pickup.':'Inductance and winding capacitance are estimates. Replace them with your own measurements.'}</small>
  ${p.active?'':`<div class="pair">${num('r','DCR · kΩ',s.r,.1,40,.0001)}${num('l','Inductance · H',s.l,.05,20,.0001)}
  ${num('c','Winding · pF',s.c,0,800,.0001)}${p.twin?num('coupling','Coupling',s.coupling,0,.95,.0001):''}</div>`}
  <div class="pair">
  ${select('mode','Coils',Object.fromEntries(modeList(p).map(k=>[k,modes[k]])),s.mode)}
  ${select('wire','Wiring',p.active?{modern:'Modern'}:{modern:'Modern','50s':'50s','60s':'60s'},s.wire)}
  ${num('volPot','Volume · kΩ',s.volPot,10,2000,.001)}${num('tonePot','Tone · kΩ',s.tonePot,10,2000,.001)}
  ${num('volume','Volume',s.volume,0,10,.0001)}${num('tone','Tone',s.tone,0,10,.0001)}
  ${num('cap','Tone cap · nF',s.cap,0,220,.001)}${select('bleed','Bleed',p.active?{none:'None'}:bleeds,s.bleed)}
  ${num('cable','Cable · pF',s.cable,0,3000,.0001)}${num('amp','Input · MΩ',s.amp,.05,10,.0001)}</div>
  <details><summary>Height &amp; measured output</summary>
   <p>Hold the last fret and measure each outside string to its pole. Use the same note, gain and pick attack for both takes in the <a href="/lab/audio/" target="_blank" rel="noopener">audio lab</a>.</p>
   <div class="pair">${optional('bass','Bass gap · mm',h.bass)}${optional('treble','Treble gap · mm',h.treble)}</div>
   ${optional('level','Peak RMS · dBFS',h.level)}
   <small>Measurements are notes. Height alone cannot predict output or frequency response.</small></details>
  <button class="primary">Apply to ${side.toUpperCase()}</button></form>`;
 $('select[name=id]').onchange=e=>{
  const next=preset(e.target.value);
  try{commit(next,blank());editor()}catch(err){e.target.value=s.id;tell(err.message)}
 };
 $('#editor form').oninput=()=>{$('#model').textContent='Draft settings. Apply to update these results and links.'}
}
function values(d){
 const result={...pair[side]};
 for(const k of Object.keys(result))if(Object.hasOwn(d,k))result[k]=['id','mode','wire','bleed'].includes(k)?d[k]:+d[k];
 if(result.cap&&result.cap<1)throw Error('Use 0 for a disconnected tone capacitor or 1–220 nF.');
 return check(result)
}
function adopt(){
 const el=$('#editor form');if(!el.reportValidity())throw Error('Complete the selected side first.');
 const d=Object.fromEntries(new FormData(el));commit(values(d),heightRecord(d))
}
function commit(s,h){
 const proposed={...pair,[side]:s,side:side==='b'?1:0};
 refresh(proposed);notes[side]=h;compare()
}
function numbers(){
 const format=v=>v==null?'—':v.toFixed(2)+' dB';
 const hz=frequency(point);
 $('#probe').setAttribute('aria-valuetext',Math.round(hz)+' Hz');
 $('#cursor').setAttribute('transform','translate('+centre(point)+' 0)');
 $('#numbers').innerHTML=`<div class="line"><strong class="measure">${Math.round(hz)} Hz</strong><b class="mint">A ${format(a[point])}</b><b class="gold">B ${format(b.nominal[point])}</b></div>
 <small>B range ${format(b.lo[point])} to ${format(b.hi[point])}${reading?' · Measured '+format(reading.trace[point]):''}</small>`
}
function compare(){
 const data=k=>{
  const s=pair[k],n=notes[k];
  return [k.toUpperCase(),profiles[s.id].name,s.r+' / '+s.l+' / '+s.c,s.cable,n.bass??'—',n.treble??'—',n.level??'—']
 };
 const measured=Object.values(notes).every(n=>n.level!==null);
 $('#compare').innerHTML=table(['Path','Starting profile','kΩ / H / pF','Cable pF','Bass mm','Treble mm','dBFS'],[data('a'),data('b')],'Pickup comparison')+
  (measured?`<p>Recorded peak RMS difference, B − A · ${(notes.b.level-notes.a.level).toFixed(2)} dB.</p>`:'')+`<small>Coil readings here describe the full pickup. Both paths use equal source excitation. Circuit loading, split and parallel modes affect the calculated response.</small>`
}
function ideas(){
 recs=suggest(pair.b,goal).slice(0,3);
 $('#experiments').innerHTML=recs.length?`<div class="pills">${recs.map((r,i)=>btn('try',r.label+' · '+(r.change>0?'+':'')+r.change.toFixed(2)+' dB',i)).join('')}</div>`:'<p>No suitable passive change for this goal. Check the volume, active circuitry or part values.</p>'
}
function refresh(p=pair,t=tol,m=measured,aligned=match){
 const next=simulate(p.b,t),sweep=overlay(m,next.nominal,aligned);
 pair=p;a=curve(pair.a);b=next;reading=sweep;measured=m;tol=t;match=aligned;
 const hash=encode(pair);
 $('#graph').innerHTML=graph(a,b,reading);
 $('#peak').textContent='B · '+peak(b.nominal);
 $('#legend').textContent=reading?'Measured · dotted':'Band · B spread';
 $('#residual').textContent=reading?m.length+' readings · '+reading.count+' log-spaced comparison points · '+reading.rmse.toFixed(2)+' dB RMS difference · '+reading.offset.toFixed(2)+' dB subtracted. Log interpolation between readings only.':'No sweep loaded.';
 $('#model').textContent='A · '+peak(a)+' / B · '+peak(b.nominal)+(pair.a.volume&&pair.b.volume?'':' · A volume is at zero.');
 $('#links').innerHTML=`<a class="btn" href="/lab/signal/${hash}">Signal Forge</a><a class="btn" href="/listening-room/${hash}">Listen</a><a class="btn" href="/lab/harness/${hash}">Full harness</a><a class="btn" href="/lab/build/${hash}">Plan parts</a>${btn('export','Export curves')}${ctx.button||''}`;
 numbers();ideas();compare()
}
function library(){
 if(!shelf){$('#library').innerHTML='<p>Enable local storage to save profiles. Calculations remain available.</p>';return}
 rows=shelf.data;
 $('#library').innerHTML=`<form data-do="save" class="actions">${input('name','Name this pair','','maxlength="60" required')}<button>Save both profiles</button></form>
 <small>Each named pair stores circuit settings and setup notes only. Reopen any pair and copy a side to make a variant.</small>
 ${rows.map(r=>`<div class="line"><b>${esc(r.name)}</b><div class="actions">${btn('load','Open',r.id)}${btn('delete','Remove',r.id)}</div></div>`).join('')}
 <div class="actions">${btn('backup','Export profiles')}${btn('restore','Import copy')}<input id="restore" hidden aria-label="Backup JSON" type="file" accept=".json"></div>`;
 $('#restore').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{
   if(f.size>150000)throw Error();
   const file=JSON.parse(await f.text());
   if(file.format!=='apparition.pickups.1'||!isShelf(file.rows))throw Error();
   if(confirm('Replace the saved profiles on this device with '+file.rows.length+' profiles?')){shelf.save(file.rows);library();tell('Profiles restored.')}
  }catch{tell('Could not restore. Check the file and reload if another tab changed the profiles.')}
 }
}
let generation=0;
$('#sweep').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 const id=++generation;
 try{
  if(f.size>350000)throw Error('Choose a sweep smaller than 350 kB.');
  const values=curveFile(await f.text());if(id!==generation)return;
  refresh(pair,tol,values);tell('Sweep loaded. Only this tab can see it.')
 }catch(err){if(id===generation)tell(err.message)}
};
$('[name=align]').onchange=e=>refresh(pair,tol,measured,e.target.value==='shape');
$('[name=goal]').onchange=e=>{goal=e.target.value;ideas()};
$('#probe').oninput=e=>{point=+e.target.value;numbers()};
actions(root,{
 switch(k){adopt();side=k;pair.side=k==='b'?1:0;editor();refresh()},
 apply(d){commit(values(d),heightRecord(d));tell('Response updated.')},
 copy(){adopt();refresh({...pair,b:{...pair.a},side:1});notes.b={...notes.a};side='b';editor();compare()},
 try(i){const next=recs[i];refresh({...pair,b:next.state,side:1});side='b';editor();tell('Experimental change applied to B.')},
 lead(d){const f=$('#editor form');f.elements.cable.value=cable(+d.metres,+d.rate,+d.extra);adopt();tell('Cable applied to '+side.toUpperCase()+'.')},
 variation(d){refresh(pair,Object.fromEntries(Object.entries(d).map(([k,v])=>[k,+v])));tell('Tolerances updated.')},
 save(d){
  adopt();if(!d.name.trim()||rows.length>=30)throw Error('Use a name and keep up to 30 profile pairs.');
  shelf.save([...rows,snapshot(d.name,pair,notes)]);library();tell('Profiles saved on this device.')
 },
 backup(){download('apparition-pickups.json',JSON.stringify({format:'apparition.pickups.1',rows}))},
 restore(){$('#restore').click()},
 load(id){
  const r=rows.find(v=>v.id===id);refresh(decode(r.rig));side=pair.side?'b':'a';notes={a:r.a,b:r.b};editor();compare();tell('Profile pair opened.')
 },
 delete(id){if(confirm('Remove this pair from this device?')){shelf.save(rows.filter(v=>v.id!==id));library()}},
 discard(){generation++;refresh(pair,tol,null)},
 demo(){download('example-response.csv',csv([['Hz','dB'],...a.map((v,i)=>[frequency(i),v])]),'text/csv')},
 export(){
  download('apparition-response.csv',csv([['Hz','A dB','B dB','B 5%','B 50%','B 95%','Measured after alignment dB'],...a.map((v,i)=>[frequency(i),v,b.nominal[i],b.lo[i],b.median[i],b.hi[i],reading?.trace[i]])]),'text/csv')
 },
 checkpoint(){
  adopt();
  const label=k=>k.toUpperCase()+' · bass / treble '+(notes[k].bass??'—')+' / '+(notes[k].treble??'—')+' mm · '+(notes[k].level??'—')+' dBFS';
  ctx.save({rig:encode(pair),tuning:pair.tuning,measurements:readings(pair,notes)},'Pickup response',label('a')+'. '+label('b')+'. B · '+peak(b.nominal))
 }
});
editor();
try{refresh()}catch(err){
 tol=Object.fromEntries(Object.keys(errors).map(k=>[k,0]));
 for(const el of $('form[data-do=variation]').querySelectorAll('input'))el.value=0;
 refresh();tell('This setup reaches the model limits. Tolerances start at zero.')
}
library()
