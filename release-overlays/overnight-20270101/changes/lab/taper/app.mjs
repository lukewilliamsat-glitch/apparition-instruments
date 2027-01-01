import {listenPanel,monitor} from './listen.mjs';
import {pending} from '../pending.mjs';
import {$,esc,btn,input,num,select,device,actions,tell,fail,printPage,download,uid} from '../ui.mjs';
import {stops,analyse,at,nearest,validate,validLibrary,example,sample,references,parsePaste,exportData,trim} from './model.mjs';
const root=$('#lab');
const pct=n=>n.toFixed(1)+'%',dec=n=>n===null?'Mute':n.toFixed(2)+' dB';
const tag=k=>`<span class="${k==='a'?'gold':'mint'}">${k.toUpperCase()}</span>`;
const point=(k,p)=>`<div><small>${tag(k)} · ${p.direct?'Entered point':'Interpolated'}</small><div class="metric">${pct(100*p.gain)}</div><small>${dec(p.db)} · ${trim(p.ohms)} kΩ</small></div>`;
function match(m,pos){
 const key=(from,to)=>{
  const result=nearest(m,pos,from);
  return `<div>${tag(from)} at ${pos.toFixed(1)} → ${tag(to)} ${result?'at <b>'+result.pos.toFixed(1)+'</b> · '+(100*result.error).toFixed(2)+' pp off':'out of range'}</div>`
 };
 return `<div class="rule"><strong>Same output, different knob</strong><p><small>Closest setting to the nearest 0.1, under the selected load. The gap is in percentage points.</small></p>${key('a','b')}${key('b','a')}</div>`
}
function plot(m,pos){
 const x=i=>43+44*i,y=v=>252-224*v;
 const path=k=>Array.from({length:101},(_,n)=>`${x(n/10)},${y(at(m,n/10)[k].gain)}`).join(' ');
 const row=at(m,pos);
 return `<svg role="img" aria-label="Output voltage from zero to full rotation. Solid gold is A, dashed green is B. See the result table for values." viewBox="0 0 510 300">
 <rect x="43" y="28" width="440" height="224" fill="#151b19"/>
 <g font-size="13" fill="#e2ddcd" font-family="Jet,monospace">
 ${[0,.25,.5,.75,1].map(t=>`<path d="M43 ${y(t)}h440" stroke="#464b43"/><text x="37" y="${y(t)+5}" text-anchor="end">${100*t}%</text>`).join('')}
 ${stops.map(i=>`<path d="M${x(i)} 28V252" stroke="#39413c"/><text text-anchor="middle" x="${x(i)}" y="272">${i}</text>`).join('')}
 <text x="43" y="16">Voltage out</text><text x="263" y="296" text-anchor="middle">Knob position</text></g>
 <path d="M${x(pos)} 28V252" stroke="#faf1e0" stroke-dasharray="3 5"/>
 ${['a','b'].map((k,j)=>`<g stroke="${j?'#96e9d6':'#ffc879'}" stroke-width="2.8" stroke-linejoin="round" fill="none">
 <polyline points="${path(k)}" ${j?'stroke-dasharray="7 5"':''}/>
 ${stops.filter(i=>m[k].points[i]!==null).map(i=>`<circle cx="${x(i)}" cy="${y(at(m,i)[k].gain)}" r="3" fill="#111"/>`).join('')}
 <circle cx="${x(pos)}" cy="${y(row[k].gain)}" r="${j?6:9}"/></g>`).join('')}</svg>`
}
function table(m,r){
 return `<table><caption>Resistance to ground and loaded output</caption>
 <thead><tr><th>Knob</th><th>A · kΩ</th><th>B · kΩ</th><th>A out</th><th>B out</th><th>Δ pp</th></tr></thead>
 <tbody>${r.grid.map(({pos,a,b,gap})=>`<tr><th>${pos}</th><td>${m.a.points[pos]??'—'}</td><td>${m.b.points[pos]??'—'}</td><td>${pct(100*a.gain)}</td><td>${pct(100*b.gain)}</td><td>${gap.toFixed(2)}</td></tr>`).join('')}</tbody></table>
 <small>pp means percentage points. A dash means an interpolated output at that position. Zero output is mute, so the dB field is blank in the export.</small>`
}
function report(m,r){
 const {totalDiff,worst,shared,midpoint,endpoints}=r;
 return `<div class="trio stats">
 <div><small>Total spread</small><div class="metric">${pct(totalDiff)}</div><small>Relative to their mean</small></div>
 <div><small>Halfway · unloaded</small><div class="metric">${pct(midpoint[0])} / ${pct(midpoint[1])}</div><small>A / B · track fraction</small></div>
 <div><small>Largest output gap</small><div class="metric">${worst.gap.toFixed(2)} pp</div><small>${worst.gap<.00001?'No gap at entered points':'At '+worst.pos+' of 10'} · ${shared} shared points</small></div></div>
 ${endpoints.length?`<p class="note">${endpoints.join(' and ').toUpperCase()} ends more than two percentage points from an ideal end stop. Check probe contact and the measured travel. This flag is a guide.</p>`:''}`
}
const field=(k,i,v)=>`<input aria-label="Pot ${k.toUpperCase()} at ${i} in kilohms" type="number" min="0" max="10000" step="any" inputmode="decimal" name="${k}${i}" value="${v??''}" ${[0,5,10].includes(i)?'required':''}>`;
function main(){
 const audition=monitor(root);
 let m=example(),pos=5,source='Illustrative traces',library;
 try{library=device('tapers',[],validLibrary)}catch{}
 const wanted=pending('tapers'),requested=library?.data.find(r=>r.id===wanted);
 if(requested){m=requested.value;source=requested.label}
 const makeSide=k=>`<div class="stack"><div>${num(k+'Total','Total '+k.toUpperCase()+' · kΩ',m[k].total,.01,10000,'any')}</div>
 <details><summary>Example ${k.toUpperCase()}</summary><p>Replace these eleven readings with an illustrative curve using the current total.</p>
 ${select(k+'Ref','Curve '+k.toUpperCase(),references,k==='a'?'audio':'linear')}
 <div class="actions rule">${btn('reference','Fill '+k.toUpperCase(),k)}</div></details></div>`;
 function draw(){
  audition.stop();
  root.innerHTML=`<div class="file taper"><div class="stack">
   <section class="box"><div class="line"><span class="stamp">Transfer curves</span><small id="source">${esc(source)}</small></div>
   <div class="line rule"><span class="gold">A · solid</span><span class="mint">B · dashed</span></div>
   <div class="plot" id="trace"></div>
   <label>Knob position <output id="pos"></output><input type="range" min="0" max="10" step="0.1" name="pos" value="${pos}"></label>
   <div id="readout" aria-live="polite"></div>
   <div class="fields">${select('load','Output load',{'0':'Open circuit','250':'250 kΩ','500':'500 kΩ','1000':'1 MΩ','custom':'Custom'},[0,250,500,1000].includes(m.load)?String(m.load):'custom')}
   <div id="custom">${num('custom','Resistance · kΩ',m.load||1000,.001,100000,'any')}</div></div>
   ${listenPanel}
   <div id="analysis"></div>
   <details><summary>All positions and readings</summary><div id="table" class="scroll" tabindex="0" role="region" aria-label="Sweep readings"></div></details>
   <details><summary>How the model works</summary><p>An ideal voltage source drives the track. The output sees the wiper-to-ground segment in parallel with the chosen resistive load. Open circuit uses the unloaded track fraction. Between entered points the resistance changes linearly.</p><p>The examples are power curves with the stated midpoint. A real pickup, treble bleed, cable and amplifier can change the response with frequency. This plot describes voltage, not perceived loudness.</p></details>
   </section>
   <section class="box"><h2>Keep this pair</h2>
   ${library?`<form data-do="save"><div class="fields">${input('label','Comparison name',source==='Illustrative traces'?'':source,'maxlength="80" required placeholder="e.g. Neck and bridge pots"')}<button class="primary" style="align-self:end">Save a copy</button></div></form>
   <small>Up to 32 pairs in this browser. Reopen them on this device, including after sign-out.</small><div id="pairs"></div>`:'<p>Local library unavailable. You can still print and export the comparison.</p>'}
   <div class="actions rule">${btn('csv','Export CSV')+btn('print','Print bench sheet')}<a href="/lab/aftercare/?job=pot">Installation guide →</a></div></section>
  </div>
  <aside class="box"><span class="stamp">Meter readings</span><h2>Two pots, one sweep</h2>
  <p>Use an isolated, unpowered pot. Measure its full track between the end terminals, then the wiper to the same grounded end at each position. Work in kΩ.</p>
  <p>Start at 0, 5 and 10. Blank intermediate readings are estimated. Use Clear readings before starting a real sweep.</p>
  <div class="actions">${btn('empty','Clear readings')+btn('swap','Swap A and B')}</div>
  <div class="pair rule">${makeSide('a')+makeSide('b')}</div>
  <div class="meter row"><b>Knob</b><b class="gold">A · kΩ</b><b class="mint">B · kΩ</b>
  ${stops.map(i=>`<span>${i}${[0,5,10].includes(i)?' *':''}</span>${field('a',i,m.a.points[i])+field('b',i,m.b.points[i])}`).join('')}</div>
  <small>* Required reading. Include the measured end values.</small>
  <details><summary>Paste a table</summary><p>Three columns, separated by a tab, comma or semicolon. Use decimal points. Enter totals above before applying.</p>
  <form data-do="paste"><label>Position, A kΩ, B kΩ<textarea rows="5" name="points" maxlength="3000" required placeholder="0,0,0&#10;5,49.5,240&#10;10,496,498"></textarea></label><button>Apply table</button></form></details>
  <div class="actions rule"><a href="/luthier-hub/audio-vs-linear-taper-pots/">Taper guide →</a><a href="/luthier-hub/matching-guitar-pots-and-capacitors/#batch-match">Match total resistance →</a></div></aside></div>`;
  pairs();update()
 }
 const el=k=>$('[name="'+k+'"]',root);
 const read=k=>{
  const i=el(k);
  if(i.validity.badInput||i.value!==''&&!i.validity.valid)throw Error('Check the highlighted meter readings.');
  return i.value===''?null:Number(i.value)
 };
 const value=()=>{
  const control=k=>({total:read(k+'Total'),points:stops.map(i=>read(k+i))});
  const load=el('load').value==='custom'?read('custom'):+el('load').value;
  const v={a:control('a'),b:control('b'),load};validate(v);return v
 };
 function trace(){
  const row=at(m,pos);audition.set(row);
  $('#pos').textContent=pos.toFixed(1)+' / 10';
  $('#trace').innerHTML=plot(m,pos);
  $('#readout').innerHTML=`<div class="pair">${point('a',row.a)+point('b',row.b)}</div>
   <p>Output gap · ${row.gap.toFixed(2)} pp${row.difference===null?'':' · '+row.difference.toFixed(2)+' dB'}</p>${match(m,pos)}`
 }
 function update(){
  $('#custom').hidden=el('load').value!=='custom';
  $('#source').textContent=source;
  try{
   m=value();const r=analyse(m);
   el('pos').disabled=false;
   trace();$('#analysis').innerHTML=report(m,r);$('#table').innerHTML=table(m,r)
  }catch(e){
   audition.set(null);el('pos').disabled=true;$('#pos').textContent='';
   $('#trace').innerHTML=`<p class="note" role="status">${esc(e.message)}</p>`;
   for(const id of ['analysis','table','readout'])$('#'+id).replaceChildren()
  }
 }
 function pairs(){
  if(!library)return;
  $('#pairs').innerHTML=library.data.map(x=>`<div class="line row"><b>${esc(x.label)}</b><div class="actions">${btn('load','Load',x.id)+btn('remove','Delete',x.id)}</div></div>`).join('')
 }
 function fill(k,values){values.forEach((v,i)=>{el(k+i).value=v??''})}
 let dirty=false;
 function edit(){dirty=true;source='Edited readings';update()}
 window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
 root.addEventListener('input',e=>{
  const k=e.target.name;
  if(k==='pos'){pos=+el('pos').value;trace()}
  else if(/^(?:[ab](?:\d+|Total)|load|custom)$/.test(k))edit()
 });
 actions(root,{
  reference(k){const v=sample(el(k+'Ref').value,read(k+'Total'));if(dirty&&!confirm('Replace the entries for '+k.toUpperCase()+' with an example?'))return;fill(k,v.points);edit()},
  empty(){if(dirty&&!confirm('Clear both sets of readings?'))return;for(const k of ['a','b']){fill(k,stops.map(()=>null));el(k+'Total').value=''}edit();el('aTotal').focus()},
  swap(){const v=value();m={a:v.b,b:v.a,load:v.load};for(const k of ['a','b']){el(k+'Total').value=m[k].total;fill(k,m[k].points)}edit()},
  paste(d){
   const [a,b]=parsePaste(d.points);
   validate({a:{total:read('aTotal'),points:a},b:{total:read('bTotal'),points:b},load:0});
   if(dirty&&!confirm('Replace both sets of readings with this table?'))return;
   fill('a',a);fill('b',b);edit();tell('Readings applied.')
  },
  save(d){
   if(!d.label.trim())throw Error('Name the comparison.');
   const rows=library.data;
   if(rows.length>=32)throw Error('Please export or delete an older comparison first.');
   rows.unshift({id:uid(),label:d.label.trim(),value:value()});library.save(rows);
   source=d.label.trim();dirty=false;update();pairs();tell('Comparison saved on this device.')
  },
  load(id){
   if(dirty&&!confirm('Replace these readings with the saved pair?'))return;
   const x=library.data.find(p=>p.id===id);m=x.value;source=x.label;dirty=false;draw()
  },
  remove(id){if(confirm('Delete this saved comparison?')){library.save(library.data.filter(p=>p.id!==id));pairs()}},
  csv(){download('Apparition-pot-sweep.csv',exportData(value()),'text/csv')},
  print(){
   const v=value(),r=analyse(v);
   printPage(el('label')?.value.trim()||'Pot taper comparison',`<p>A · ${v.a.total} kΩ &nbsp; B · ${v.b.total} kΩ &nbsp; Load · ${v.load?v.load+' kΩ':'open'}</p>
   <div class="plot" style="max-width:125mm">${plot(v,pos)}</div><p>Solid A · dashed B. Circles mark entered points.</p>${match(v,pos)+report(v,r)+table(v,r)}<p>Ideal voltage source and resistive load. Readings between sample positions are estimates.</p>`)
  }
 });
 draw()
}
try{main()}catch(e){fail(e)}
