import {studyPanel} from './study-panel.mjs?v=253';
import {profiles,caption,modes,modeList} from './profiles.mjs';
import {compare,example,preset,branch,changeProfile,encode,decode,limits,pots,caps,bleeds,frequency,partRange,partAllowed,customParts} from './model.mjs?v=253';
import {sheetText,plan} from './wiring.mjs?v=253';
import {labels} from '../../workshop/tunings.mjs?cx=88';

const db=n=>n<=-100?'Mute':(n>=.05?'+':'')+n.toFixed(1)+' dB';
const hz=f=>f<1000?Math.round(f)+' Hz':+(f/1000).toFixed(2)+' kHz';
const option=(array,suffix)=>array.map(n=>[n,n+suffix]);
const side=k=>k?'b':'a';
const fields={
 volPot:['Volume pot',option(pots,' kΩ')],tonePot:['Tone pot',option(pots,' kΩ')],
 cap:['Tone cap',caps.map(n=>[n,n?n+' nF':'No tone'])],
 bleed:['Treble bleed',Object.entries(bleeds)],
 wire:['Tone wiring',[['modern','Modern'],['50s','50s'],['60s','60s']]],
 tuning:['Loop tuning',Object.entries(labels)]
};
const num={r:'Full DC · kΩ',l:'Full L · H',c:'Winding · pF',coupling:'Coil coupling',cable:'Cable · pF',amp:'Amp · MΩ'};
const note='Compare one pickup at a time. The main guitar, parts list and saved projects stay unchanged.';
const sourceNote=p=>p.active?'Published output impedance. The preamp’s internal EQ and gain are outside this model.':
 (p.publishedL?'Published DC resistance and inductance.':p.published?'Published DC resistance. Inductance is a starting estimate.':'Illustrative Forge values.')+' Winding capacitance'+(p.twin?' and coupling are estimates.':' is estimated.');
const intro=`<header class="iv-top">
 <div><span class="iv-label">Signal Forge IV</span><h2 id="iv-title">Pickup <em>Lab.</em></h2></div>
 <div class="iv-acts"><button data-copy>Copy link</button><button data-print>Wiring sheet</button>
 <a data-study target="_blank" rel="noopener">Circuit study V →</a><a data-listen class="iv-gold" target="_blank" rel="noopener">Listen A / B ↗</a><button aria-label="Close Pickup Lab" data-close>×</button></div>
 </header>
 <nav aria-label="Pickup Lab sections" class="iv-jump"><button data-move=".iv-sides">Edit</button><button data-move=".iv-response">Response</button><button data-move=".iv-wiring">Wiring</button></nav>
 <input type="text" hidden readonly aria-label="Copy this comparison link" data-manual>
 <div class="iv-examples"><span class="iv-label">Try</span>
 <button data-try="winterB">Black Winter</button><button data-try="rockB">Rocksong</button>
 <button data-try="teleN">’52 Tele</button><button data-try="emg81">EMG 81 · 25k vs 500k</button>
 <button data-back disabled>Undo</button></div>
 <div class="iv-sides" role="group" aria-label="Choose a circuit to edit">
 <button data-side="0"><i>A</i><span><strong></strong><small></small></span></button>
 <button data-side="1"><i>B</i><span><strong></strong><small></small></span></button></div>
 <div class="iv-state"><span data-status role="status"></span><button data-clone></button></div>
 <div class="iv-layout">
 <section class="iv-controls">
  <div class="iv-head"><h3 data-title></h3><button data-reset>Reset side</button></div>
  <label class="iv-model">Pickup model<select data-model></select></label>
  <div class="iv-mode" role="group" aria-label="Coil wiring"></div>
  <div class="iv-info"><b data-spec></b><p data-note></p><a data-maker target="_blank" rel="noopener noreferrer">Manufacturer specs ↗</a></div>
  <div class="iv-dials"></div>
  <div class="iv-selects"></div>
  <p data-caution class="iv-warn"></p>
  <details class="iv-trim"><summary>Measurements &amp; load</summary>
   <p>Enter values for the full pickup before switching. Adjust either side separately. The shared link includes your overrides.</p>
   <div class="iv-numbers" data-coil-values></div><p data-invalid role="status"></p><button data-restore>Restore model values</button></details>
  <details class="iv-trim iv-parts"><summary>Use measured pots and caps</summary>
   <p>Enter each pot’s end-to-end resistance in kΩ and the tone capacitor in nF. Use up to three decimal places. For 0.0217 µF, enter 21.7 nF.</p>
   <div class="iv-numbers" data-parts></div>
   <p data-part-status role="status"></p>
   <p>These readings change the selected circuit and travel in shared links. The taper curve is still modelled. Choose a preset above to return to a nominal value.</p>
  </details>
  <details class="iv-source"><summary>Use my Forge guitar</summary><p>Copy one unswitched pickup and its controls into the selected side. The other pickups are disconnected for this study.</p><div data-branches></div></details>
 </section>
 <section class="iv-response">
  <div class="iv-head"><h3>Electrical response</h3><b data-delta></b></div>
  <div class="iv-trace"><svg viewBox="0 0 600 200" preserveAspectRatio="none" role="img" aria-label="Output voltage gain. A in dashed mint, B in gold.">
  <path data-grid/><path data-zero/><path data-bcurve/><path data-acurve/><path data-cursor/></svg>
  <span data-ceil></span><span data-floor></span></div>
  <div class="iv-axis"><span>20 Hz</span><span>200</span><span>2k</span><span>20 kHz</span></div>
  <input data-probe aria-label="Compare at frequency" type="range" min="0" max="300" value="200">
  <div class="iv-readings"><b data-f></b><b data-a></b><b data-b></b></div>
  <p data-hint></p>
  <details><summary>What the curves mean</summary>
   <p>Voltage gain from 20 Hz to 20 kHz. Passive coils use resistance, inductance and shunt capacitance. The equal-coil approximation includes mutual inductance and a shorted winding on a split. Each coil generates half the series voltage. Parallel and split modes can lose level. Split A and B can overlap because string position and magnetic field are outside this model.</p>
   <p>Active profiles start at the preamp output. A 10 kΩ source drives the controls, cable and amp. Identical loads give identical curves on the 81 and 85. Their published resonances are reference data only. Tone capacitor values are examples. The 60s and Modern connections use the same electrical load here.</p>
  </details>
 </section>
 <section class="iv-wiring"><div class="iv-head"><h3>Wiring map</h3><b data-role></b></div><div data-plan></div></section>
 </div>`;
function fill(select,pairs){ for(const [k,v] of pairs)select.add(new Option(v,k)); }
function inputLabel(box,title,input){
 const l=document.createElement('label');l.textContent=title;l.append(input);box.append(l);return l;
}
function summary(s){
 const p=profiles[s.id];
 return (p.published?p.brand+' · ':'')+s.volPot+'k'+(s.cap?' / '+s.tonePot+'k · '+s.cap+' nF':' · No tone')+' · V'+s.volume+' T'+s.tone;
}
function specs(s){
 const p=profiles[s.id],d=plan(s);
 return p.active?d.resistance+' · '+p.peak+' kHz published resonance':
  d.resistance.replace('nominal DC','modelled DCR')+' · '+s.l+' H / '+s.c+' pF full pickup';
}
function download(s,letter){
 const p=profiles[s.id],title=letter+' · '+caption(s);
 const html='<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' | Apparition</title><style>body{max-width:680px;margin:4% auto;padding:0 14px;font:15px/1.48 system-ui;color:#29261f}h1{font:32px Georgia;margin:6px 0}header{font:12px monospace;letter-spacing:2px;border-bottom:2px solid;padding:10px 0}svg{max-width:490px;width:100%;display:block;margin:auto}summary{font-weight:bold}details{break-inside:avoid;margin:8px 0}.iv-nets div{display:flex;border-top:1px solid #988d77;gap:12px;padding:3px}.iv-nets b{width:90px}a{color:#294e45}p{margin:8px 0}@page{size:A4;margin:12mm}@media print{body{font-size:10pt;padding:0;margin:auto}svg{max-width:344px}h1{font-size:22px}}</style><header>APPARITION INSTRUMENTS / SIGNAL FORGE IV</header><h1>'+title+'</h1><strong>'+summary(s)+'</strong><p>'+specs(s)+' · '+(s.wire==='50s'?'50s':s.wire==='60s'?'60s':'Modern')+' wiring</p>'+sheetText(s).replaceAll('<details>','<details open>')+
  '<p>'+sourceNote(p)+(p.active?' Use the specified 25 kΩ controls for an EMG 81/85 build. Other loads are comparison settings only.':'')+' Check the actual part and switch before assembly.</p>'+(p.source?'<a href="'+p.source+'">'+p.brand+' specifications</a>':'')+'</html>';
 const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'})),a=document.createElement('a');
 a.href=url;a.download='Apparition-'+s.id+'-'+s.mode+'.html';document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function mount(root,{current,write}){
 root.innerHTML=intro;
 const q=s=>root.querySelector(s),all=s=>Array.from(root.querySelectorAll(s));
 for(const b of all('[data-move]'))b.onclick=()=>{const to=q(b.dataset.move);to.tabIndex=-1;to.focus({preventScroll:true});to.scrollIntoView({block:'start'})};
 const model=q('[data-model]'),probe=q('[data-probe]'),history=[],form={},range={},numbers={};
 let pair=example(),seen='',data,revision=0,planKey='';
 const selected=()=>pair[side(pair.side)];
 const status=t=>q('[data-status]').textContent=t;
 const remember=()=>{const hash=encode(pair);if(hash!==history.at(-1)){history.push(hash);if(history.length>60)history.shift()}};
 function replace(next,message=''){
  try{encode(next)}catch{return status('Check the selected values. The last valid comparison is still in use.')}
  if(encode(pair)!==encode(next))remember();
  pair=next;render(message);
 }
 function change(s,message){replace({...pair,[side(pair.side)]:s},message)}
 function patch(key,value){change({...selected(),[key]:value})}
 const editable=()=>pair.side?'B':'A';
 const measured={};
 const partNote=q('[data-part-status]');
 for(const [key,[lo,hi]] of Object.entries(partRange)){
  const input=document.createElement('input'),unit=key==='cap'?'nF':'kΩ';
  measured[key]=input;input.type='text';input.inputMode='decimal';input.maxLength=10;
  input.autocomplete='off';input.dataset.part=key;inputLabel(q('[data-parts]'),fields[key][0]+' · '+unit,input);
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur()}};
  input.onchange=()=>{
   const raw=input.value.trim().replace(',','.'),v=Number(raw);
   if(!/^(?:[0-9]+(?:[.][0-9]{1,3})?|[.][0-9]{1,3})$/.test(raw)||!partAllowed(key,v)){
    input.value=selected()[key];partNote.textContent=fields[key][0]+' needs '+lo+' to '+hi+' '+unit+(key==='cap'?', or 0 for no tone branch':'')+'. Previous value restored.';return;
   }
   change({...selected(),[key]:v},editable()+' · '+fields[key][0]+' set to '+v+' '+unit+'.');
  };
 }
 function sources(){
  const i=current(),box=q('[data-branches]');box.replaceChildren();
  for(const p of i?.pickups||[]){
   let s;
   try{s=branch(i,p.position)}catch{continue}
   const b=document.createElement('button');b.type='button';b.textContent=p.position[0].toUpperCase()+p.position.slice(1)+' · '+s.r+' kΩ';
   b.onclick=()=>change({...s},'Copied the '+p.position+' branch to '+editable()+'.');box.append(b);
  }
  if(!box.childElementCount)box.textContent=i?'This layout or switch combination cannot be copied as a single branch.':'Waiting for the guitar…';
 }
 for(const brand of new Set(Object.values(profiles).map(p=>p.brand))){
  const group=document.createElement('optgroup');group.label=brand;
  for(const p of Object.values(profiles).filter(p=>p.brand===brand)){
   const opt=new Option((p.active?'EMG ':'')+p.name+(p.active?'':' · '+p.r+' kΩ'),p.id);
   group.append(opt);
  }
  model.append(group);
 }
 model.onchange=()=>{
  const next=changeProfile(selected(),model.value);
  change(next,profiles[selected().id].kind!==profiles[model.value].kind?'Loaded suitable example pots and tone cap for this pickup type.':'');
 };
 for(const [key,[title,pairs]] of Object.entries(fields)){
  const sel=document.createElement('select');form[key]=sel;sel.dataset.field=key;
  inputLabel(q('.iv-selects'),title,sel);fill(sel,pairs);
  sel.onchange=()=>{
   if(key==='tuning')replace({...pair,tuning:sel.value});
   else patch(key,['wire','bleed'].includes(key)?sel.value:+sel.value);
  };
 }
 for(const key of ['volume','tone']){
  const slider=document.createElement('input'),out=document.createElement('output');
  slider.type='range';slider.min=0;slider.max=10;slider.step='.1';slider.dataset.control=key;
  const title=key==='volume'?'Volume':'Tone';
  const l=inputLabel(q('.iv-dials'),title,slider);l.insertBefore(out,slider);
  slider.setAttribute('aria-label',title);
  let start;
  slider.oninput=()=>{
   start??=encode(pair);pair[side(pair.side)][key]=+slider.value;render('',false);
  };
  slider.onchange=()=>{write(encode(pair));if(start&&start!==encode(pair)){history.push(start);if(history.length>60)history.shift();q('[data-back]').disabled=false}start=null};
  range[key]={out,slider};
 }
 for(const [key,title] of Object.entries(num)){
  const [min,max]=limits[key],input=document.createElement('input');
  input.type='text';input.inputMode='decimal';input.maxLength=10;input.dataset.number=key;
  inputLabel(q('[data-coil-values]'),title,input);
  input.onchange=()=>{
   const v=input.value.trim().replace(',','.');
   if(!/^(?:\d+|\d*\.\d{1,4})$/.test(v)||!Number.isFinite(+v)||+v<min||+v>max||+Number(v).toFixed(4)!==+v){
    input.value=selected()[key];q('[data-invalid]').textContent=title+' needs '+min+' to '+max+'. Restored the previous value.';return;
   }
   patch(key,+v);
  };
  input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
  numbers[key]=input;
 }
 function inspect(){
  const k=+probe.value,a=data.curves[0][k],b=data.curves[1][k],f=hz(frequency(k));
  q('[data-cursor]').setAttribute('d','M'+k*2+' 0V200');
  q('[data-f]').textContent=f;q('[data-a]').textContent='A  '+db(a);q('[data-b]').textContent='B  '+db(b);
  q('[data-delta]').textContent=Math.min(a,b)<=-100?'Muted':'B − A  '+db(b-a);
  probe.setAttribute('aria-valuetext',f+', A '+db(a)+', B '+db(b));
 }
 const studies=studyPanel(root,{read:()=>pair,replace,change,probe});
 const graph=q('.iv-trace');
 function move(e){
  const r=graph.getBoundingClientRect();if(!r.width)return;
  probe.value=Math.round(300*(e.clientX-r.left)/r.width);inspect();
 }
 graph.onpointerdown=e=>{if(e.button===0){graph.setPointerCapture(e.pointerId);move(e)}};
 graph.onpointermove=e=>{if(graph.hasPointerCapture(e.pointerId)||e.pointerType==='mouse')move(e)};
 probe.oninput=inspect;
 function paint(){
  data=compare(pair);studies.render(pair,data);
  const values=data.curves.filter((_,k)=>!data.muted[k]).flat();
  const max=Math.max(10,Math.ceil(Math.max(...values)/5)*5),min=Math.min(-30,Math.floor(Math.min(...values)/10)*10);
  const y=n=>Math.min(200,200*(max-n)/(max-min));
  const path=line=>'M'+line.map((n,k)=>k*2+','+y(n).toFixed(2)).join('L');
  q('[data-grid]').setAttribute('d','M200 0V200M400 0V200'+Array.from({length:(max-min)/5},(_,i)=>'M0 '+y(min+i*5)+'H600').join(''));
  q('[data-zero]').setAttribute('d','M0 '+y(0)+'H600');
  q('[data-ceil]').textContent='+'+max+' dB';q('[data-floor]').textContent=min+' dB';
  q('[data-acurve]').setAttribute('d',data.muted[0]?'':path(data.curves[0]));
  q('[data-bcurve]').setAttribute('d',data.muted[1]?'':path(data.curves[1]));
  q('[data-hint]').textContent=data.hint;
  inspect();
 }
 function render(message='',commit=true){
  revision++;q('[data-manual]').hidden=true;
  const s=selected(),p=profiles[s.id],hash=encode(pair);
  if(commit)write(hash);q('[data-listen]').href='/listening-room/'+hash;q('[data-study]').href='/lab/signal/'+hash;
  q('[data-invalid]').textContent='';
  status(message||note);q('[data-back]').disabled=!history.length;
  for(const b of all('[data-side]')){
   const n=+b.dataset.side,x=pair[side(n)];
   b.setAttribute('aria-pressed',String(n===pair.side));
   b.querySelector('strong').textContent=caption(x);
   b.querySelector('small').textContent=summary(x);
  }
  q('[data-title]').textContent='Edit '+editable();q('[data-clone]').textContent=pair.side?'Copy B to A':'Copy A to B';
  model.value=s.id;
  const key=p.kind;
  if(key!==seen){
   seen=key;q('.iv-mode').replaceChildren();
   for(const mode of modeList(p)){
    const b=document.createElement('button');b.type='button';b.dataset.mode=mode;b.textContent=modes[mode];
    b.onclick=()=>patch('mode',mode);q('.iv-mode').append(b);
   }
  }
  for(const b of all('[data-mode]')){b.setAttribute('aria-pressed',String(b.dataset.mode===s.mode));b.disabled=!p.twin}
  q('[data-spec]').textContent=specs(s);
  const override=['r','l','c','coupling'].some(k=>s[k]!==preset(s.id)[k]);
  q('[data-note]').textContent=(override?'Custom values in use. ':'')+sourceNote(p)+(p.published&&!p.active?' Factory reference · '+p.r+' kΩ'+(p.publishedL?' / '+p.l+' H':'')+'.':'');
  const maker=q('[data-maker]');maker.hidden=!p.source;
  if(p.source){maker.href=p.source;maker.textContent=p.brand+' specifications ↗'}else maker.removeAttribute('href');
  partNote.textContent=customParts(s)?editable()+' uses values outside the preset list.':'';
  for(const [k,input] of Object.entries(measured)){
   input.value=s[k];input.disabled=k==='tonePot'&&!s.cap;
   const sel=form[k];
   sel.querySelector('[data-measured]')?.remove();
   if(!fields[k][1].some(([v])=>v===s[k])){
    const option=new Option(s[k]+(k==='cap'?' nF':' kΩ')+' · Entered',s[k]);
    option.dataset.measured='';sel.add(option);
   }
  }
  for(const [k,sel] of Object.entries(form)){
   sel.value=k==='tuning'?pair.tuning:s[k];
   sel.parentElement.hidden=p.active&&['bleed','wire'].includes(k);
   sel.disabled=k==='tonePot'&&!s.cap;
  }
  for(const [k,el] of Object.entries(numbers)){
   el.value=s[k];el.parentElement.hidden=(p.active&&['r','l','c'].includes(k))||(!p.twin&&k==='coupling');
  }
  for(const [k,{slider,out}] of Object.entries(range)){
   slider.value=s[k];out.textContent=s[k].toFixed(1);slider.disabled=k==='tone'&&!s.cap;
  }
  q('[data-caution]').textContent=p.active?
   (s.volPot!==25||s.cap&&s.tonePot!==25?'Load experiment only. The EMG 81/85 set specifies 25 kΩ controls.':'25 kΩ controls · 9 V supply · switched stereo jack.'):
   Math.min(s.volPot,s.cap?s.tonePot:1000)<100?'Heavy passive loading. Check the recommended pots before building.':'';
  paint();
  const k=JSON.stringify([s.id,s.mode,s.cap,s.bleed,s.wire,s.tonePot,s.volPot,s.r]);
  q('[data-role]').textContent=editable()+' / '+modes[s.mode];
  if(k!==planKey){
   const box=q('[data-plan]'),open=Array.from(box.querySelectorAll('details')).filter(d=>d.open).map(d=>d.querySelector('summary').textContent.split(' · ')[0]);
   box.innerHTML=sheetText(s);
   for(const d of box.querySelectorAll('details'))d.open=open.includes(d.querySelector('summary').textContent.split(' · ')[0]);
   planKey=k;
  }
 }
 for(const b of all('[data-try]'))b.onclick=()=>replace({...example(b.dataset.try),tuning:pair.tuning},'Loaded both sides. Undo restores the previous comparison.');
 for(const b of all('[data-side]'))b.onclick=()=>{pair.side=+b.dataset.side;render()};
 q('[data-back]').onclick=()=>{const last=decode(history.pop());if(last){pair=last;render('Previous settings restored.')}};
 q('[data-clone]').onclick=()=>{
  const next=structuredClone(pair);next[side(1-pair.side)]={...selected()};next.side=1-pair.side;
  replace(next,'Copied. Change one setting here to isolate its effect.');
 };
 q('[data-reset]').onclick=()=>change(preset(selected().id));
 q('[data-restore]').onclick=()=>{
  const s=selected(),base=preset(s.id);
  change({...s,...Object.fromEntries(Object.keys(num).map(k=>[k,base[k]]))});
 };
 q('[data-close]').onclick=()=>root.close();
 q('[data-print]').onclick=()=>{download(selected(),editable());status('Wiring sheet downloaded as HTML. Open it to print or save as PDF.')};
 q('[data-copy]').onclick=async()=>{
  const id=revision,url=location.origin+'/circuit-forge/'+encode(pair);
  try{await navigator.clipboard.writeText(url);if(id===revision)status('Comparison link copied.')}
  catch{if(id!==revision)return;const el=q('[data-manual]');el.value=url;el.hidden=false;el.focus();el.select();status('Copy the selected link.')}
 };
 return {start(hash){
  let msg='';
  if(hash){
   const value=decode(hash);
   if(value)pair=value;
   else if(hash==='#pickups'||hash==='#pickups-active')pair=example(hash==='#pickups-active'?'emg81':'winterB');
   else msg='This link was incomplete. Showing the last valid comparison.';
   history.length=0;
  }
  studies.reset();sources();render(msg);q('.iv-parts').open=customParts(pair.a)||customParts(pair.b);root.scrollTop=0;
 },sources,refreshURL(){if(root.open)write(encode(pair))}};
}
