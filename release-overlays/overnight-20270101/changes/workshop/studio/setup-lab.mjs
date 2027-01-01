import {defaults,parse,scaleInches,stages,advice,referenceFor,sources,symptoms,delta} from './setup-model.mjs?v=83a';
import {sets,tunings,gauges,tension} from './tension.mjs?v=83a&cx=88';
import {familyOf,families,rigQuery} from './state.mjs?v=77a&cx=88';

const options=rows=>rows.map(o=>`<option value="${o.id}">${o.label}</option>`).join('');
const pack=id=>sets.find(s=>s.id===id);
const pitch=id=>tunings.find(t=>t.id===id);
const asText=n=>Number(n.toFixed(3)).toString();
const sign=n=>(n>=.05?'+':'')+(Math.abs(n)<.05?0:n).toFixed(1);
const item=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el};
const pick=(btn,on)=>btn.setAttribute('aria-pressed',String(on));
const go=el=>{el.focus({preventScroll:true});el.scrollIntoView({block:'start'})};
const src=(id,title)=>`<a href="${sources[id]}" target="_blank" rel="noopener noreferrer">${title} ↗</a>`;
const stringLabel=g=>g+(g<=20?'p':'w');
function controls(k,title){
 return `<div class="sl-bank sl-${k}" role="group" aria-label="${title}">
   <div class="sl-line"><h3><span>${k.toUpperCase()}</span> ${title}</h3><output id="sl-${k}-total"></output></div>
   <label>String set<select id="sl-${k}-set">${options(sets)}<option value="custom">Custom gauges</option></select></label>
   <div class="sl-pair"><label>Tuning<select id="sl-${k}-tuning">${options(tunings)}</select></label>
    <label>Scale <span class="sl-unit-name">(in)</span><input autocomplete="off" inputmode="decimal" maxlength="9" id="sl-${k}-scale"></label></div>
   <div id="sl-${k}-gauges" hidden class="sl-custom">${Array.from({length:6},(_,i)=>`<label>String ${6-i}<select id="sl-${k}-${i}">${gauges.map(g=>`<option value="${g}">${stringLabel(g)}</option>`).join('')}</select></label>`).join('')}</div>
   <div class="sl-message" role="status" id="sl-${k}-message"></div>
 </div>`;
}
const markup=`
 <div class="sl-line sl-head"><div><div class="sl-key">Six-string workbench</div><h2>Setup <em>Lab.</em></h2></div><a id="sl-design" href="#design">Change guitar ↑</a></div>
 <div role="group" aria-label="Setup Lab tools" class="sl-tools"><button id="sl-strings">String tension</button><button id="sl-wizard">Setup wizard</button><button id="sl-triage">Playability</button></div>
 <div id="sl-compare">
  <div class="sl-line sl-topline"><p>Compare two setups. Use B for your measurements.</p><div class="sl-options">
   <label>Scale<select id="sl-units"><option value="in">in</option><option value="mm">mm</option></select></label>
   <label>Force<select id="sl-force"><option>lbf</option><option>N</option></select></label>
  </div></div>
  <div class="sl-grid">
   <div class="sl-banks">${controls('a','Reference')}${controls('b','Your setup')}
    <div class="sl-options sl-presets"><button id="sl-copy">Copy A to B</button><button id="sl-drop">Compare in Drop C</button></div>
   </div>
   <div class="sl-display" tabindex="-1" id="sl-plot" role="group" aria-label="String comparison">
    <div class="sl-key">Change in total tension</div>
    <div class="sl-line sl-big"><strong id="sl-difference"></strong><span id="sl-percent"></span></div>
    <div class="sl-legend"><span>A · Reference</span><span id="sl-legend-b">B · Your setup</span><span id="sl-unit"></span></div>
    <div id="sl-pitch" hidden><p id="sl-pitch-info" role="status"></p><button id="sl-match-pitch" aria-pressed="false">Compare gauges only</button></div>
    <div id="sl-bars"></div>
    <p id="sl-insight" role="status"></p>
    <button id="sl-use" class="sl-primary">Measure setup B →</button>
   </div>
  </div>
  <div class="cx-apply"><button id="sl-apply">Use B on this guitar</button><span id="sl-active" role="status"></span></div>
  <div id="sl-locks"></div>
  <div id="sl-matcher"></div>
  <div id="rt-slot"></div>
  <div style="display:flex;gap:0 24px;flex-wrap:wrap;align-items:center"><a href="#guitar-tuner" id="sl-tune">Tune to setup B ↓</a>
  <a href="/workshop/fretboard/" id="sl-board" target="_blank" rel="noopener">Explore B on the fretboard ↗</a></div>
  <p class="sl-caution">Estimates only. Check the instrument and string limits before fitting a set, especially after a large change.</p>
  <details class="sl-method"><summary>How we estimate tension and choose scale length</summary>
   <p>Scale defaults are examples for this guitar style. Measure nut to centre of fret 12 and double it. Both setups start in Studio’s tuning unless you bring a tuning into B from Fretboard Explorer. Choose “Use B on this guitar” to apply the tuning, scale and gauges. Save a project to keep them here.</p>
   <p>Based on D’Addario XL Nickel charts at an assumed 25.5″ scale. Force changes with the square of pitch frequency and scale length for a given string. Gauges are thousandths of an inch, p for plain steel and w for nickel wound. Estimates can differ for other constructions.</p>
   <a href="https://www.daddario.com/blogs/guitar/all-about-string-tension" target="_blank" rel="noopener noreferrer">String tension guide ↗</a></details>
 </div>
 <div id="sl-work" hidden>
  <div class="sl-line sl-context"><div><span class="sl-key">Setup B</span><p id="sl-spec"></p></div><button id="sl-edit">Edit strings</button></div>
  <div id="sl-fields">
   <div class="sl-line sl-progress"><span id="sl-count"></span><label id="sl-ref-wrap"><input id="sl-ref" type="checkbox"> Show PRS SE references</label></div>
   <div id="sl-steps" role="group" aria-label="Measurement steps"></div>
   <div class="sl-grid sl-stage">
    <div class="sl-instructions">
     <div id="sl-stage-key" class="sl-key"></div>
     <h3 id="sl-title" tabindex="-1"></h3><p id="sl-instruction"></p>
     <div id="sl-sketch"></div>
     <p id="sl-tip"></p><div id="sl-source"></div>
    </div>
    <div class="sl-input-area">
     <a href="#guitar-tuner" id="sl-tune-pitch" hidden>Check intonation with the tuner ↓</a>
     <p id="sl-reference"></p>
     <div id="sl-inputs"></div><p id="sl-balance" role="status"></p>
     <div class="sl-line sl-page"><button id="sl-prev">← Back</button><button id="sl-next">Next →</button></div>
    </div>
   </div>
   <div class="sl-grid sl-log">
    <div><label for="sl-notes">Setup notes</label><textarea rows="3" maxlength="500" autocomplete="off" id="sl-notes" placeholder="String brand, feel or changes to revisit…"></textarea>
     <p>Drafts last for this page only. Each string setup keeps its own readings. Notes stay off the printout.</p></div>
    <div><button class="sl-primary" id="sl-save" aria-haspopup="dialog">Save setup to Vault</button>
     <button id="sl-print">Print setup sheet</button>
     <p id="sl-help"></p></div>
   </div>
  </div>
 </div>
 <div id="sl-fault" hidden>
  <div class="sl-line sl-context"><div><div class="sl-key">Guitar Doctor · Playability</div><h3>What feels wrong?</h3></div><a href="#guitar-doctor">Electrical faults ↑</a></div>
  <div class="sl-grid sl-stage">
   <div class="sl-symptoms" role="group" aria-label="Playing symptoms"></div>
   <div class="sl-input-area">
    <label>When does it happen?<select id="sl-case"></select></label>
    <p id="sl-advice" role="status"></p><p id="sl-related"></p>
    <button id="sl-check" class="sl-primary"></button>
    <div class="sl-options">${src('buzz','Fret buzz guide')}${src('guide','Setup guide')}</div>
   </div>
  </div>
 </div>
 <p id="sl-status" role="status"></p>`;

// Side views are illustrative. Do not infer clearances from the drawing.
function sketch(id){
 const neck=id==='relief',pickup=id==='pickups',nut=id==='nut';
 const y=neck?40:28,base=neck?55:pickup?49:56,x=nut?76:158;
 const label=id==='intonation'?'12th · fretted minus harmonic':pickup?'Last fret held · cover to string':neck?'Fret 8 · capo 1 • hold last':nut?'First fret · open string':'12th fret · open string';
 return `<svg viewBox="0 0 320 116" role="img" aria-label="${label}. Illustration only, not to scale.">
  <g fill="none" stroke-linecap="round">
  ${id==='intonation'?`<path d="M30 63 Q160 -29 290 63" stroke="#b69e75" stroke-width="2"/><path d="M42 56l4 7 M98 29l3 8 M160 18v11 M222 29l-3 8 M278 56l-4 7" stroke="#edd1a0"/><path d="M160 76V32" stroke="#94edce" stroke-width="2.5"/><circle cx="160" cy="76" r="4" fill="#94edce"/><g fill="#edd1a0" font-size="11"><text x="35" y="82">Flat −</text><text x="239" y="82">+ Sharp</text></g>`:
  `<path d="${neck?'M14 47 Q158 84 306 47':'M14 68 H306'}" stroke="#895c36" stroke-width="14"/>
   ${pickup?'<rect x="112" y="49" width="91" height="29" rx="6" fill="#463f32" stroke="#e1d0a9"/><rect x="121" y="46" width="12" height="4" fill="#ead8b1"/>':(nut?[76,158,225,280]:[32,74,116,158,200,242,284]).map(t=>`<path d="M${t-4} ${neck?61-15*((t-158)/126)**2:62}q4 -11 8 0" fill="#9c9389" stroke="#eee0c8" stroke-width="2"/>`).join('')}
   ${nut?'<rect x="25" y="29" width="17" height="38" fill="#e3d2af"/>':''}
   <path d="M12 ${y}H308" stroke="#ffe5b2" stroke-width="2"/>
   <path d="M${x} ${y+3}V${base-3}m-3 -3l3 3 3-3M${x-3} ${y+6}l3-3 3 3" stroke="#90eed0" stroke-width="2"/>`}
  </g><text x="160" y="104" text-anchor="middle" font-size="11" fill="#cfe2d9">${label}</text></svg>`;
}
export function mountSetupLab(host,{current,revised,applyStrings}){
 host.innerHTML=markup;
 for(const b of host.querySelectorAll('button'))b.type='button';
 const q=id=>host.querySelector('#sl-'+id),state={};
 let family,scope,studioTuning,applied,pickups,tab='strings',phase=0,fault=0,draft,steps=[],saving=false,unit='in',mult=1;
 let incoming=location.hash==='#setup-lab'?new URLSearchParams(location.search).get('setup'):null;
 const scales={},drafts=new Map(),status=s=>{q('status').textContent=s};
 function assign(k,id,tuning,scale){
  q(k+'-set').value=id;q(k+'-tuning').value=tuning;
  scales[k]=scale;q(k+'-scale').value=asText(scale*(unit==='mm'?25.4:1));
  pack(id).gauges.forEach((g,i)=>{q(k+'-'+i).value=g});
  q(k+'-gauges').hidden=true;
 }
 function panel(k){
  const id=q(k+'-set').value,tuning=q(k+'-tuning').value;
  const scale=scales[k];
  const set=id==='custom'?Array.from({length:6},(_,i)=>Number(q(k+'-'+i).value)):id;
  q(k+'-scale').setAttribute('aria-invalid',String(scale==null));
  q(k+'-message').textContent='';
  if(scale==null){q(k+'-message').textContent=unit==='in'?'Enter 20 to 32 inches.':'Enter 508 to 812.8 mm.';return null}
  try{
   const result=tension({scale,set,tuning});
   return {...result,tuning,scale,gauges:result.rows.map(r=>r.gauge)};
  }catch{q(k+'-message').textContent='Choose progressively lighter gauges from string 6 to 1.';return null}
 }
 let preview=false;
 let matcher,locks,limits={};
 function editLimits(){
  const panel=q('locks').querySelector('details');
  if(!panel)return;
  panel.open=true;go(panel.querySelector('summary'));
 }
 function applySet(set){
  const custom=Array.isArray(set);
  q('b-set').value=custom?'custom':set;
  (custom?set:pack(set).gauges).forEach((g,i)=>{q('b-'+i).value=g});
  q('b-gauges').hidden=!custom;refresh();go(q('plot'));
 }
 // A late optional panel above the tuner must not displace a deep link.
 // Only keep an anchor that is still aligned, so manual scrolling wins.
 function fillPanel(change){
  const active=document.activeElement;
  const anchor=location.hash==='#guitar-tuner'&&active===document.body?document.getElementById('guitar-tuner'):
   location.hash==='#setup-lab'&&active?.id==='rt-toggle'?active:null;
  const held=anchor&&Math.abs(anchor.getBoundingClientRect().top-parseFloat(getComputedStyle(anchor).scrollMarginTop))<3;
  change();
  if(held)anchor.scrollIntoView({block:'start',behavior:'instant'});
 }
 import('./gauge-locks.mjs?v=248').then(({mountLocks})=>fillPanel(()=>{
  function change(next){
   limits=next;
   matcher?.sync(state.a,state.b,limits);syncRotation();
  }
  locks=mountLocks(q('locks'),change);
  change(locks.sync(state.b,scope));
 })).catch(()=>{q('locks').textContent='Gauge limits could not load. The matchers will consider all gauges.'});
 import('./matcher.mjs?v=248').then(({mountMatcher})=>fillPanel(()=>{
  matcher=mountMatcher(q('matcher'),applySet,editLimits);
  matcher.sync(state.a,state.b,limits);
 })).catch(()=>fillPanel(()=>{q('matcher').textContent='String matcher unavailable. You can still compare sets above.'}));
 const rotationHost=host.querySelector('#rt-slot');
 let rotation;
 function syncRotation(){
  rotation?.sync(state.a,state.b,{unit,mult,scope,preview,limits});
 }
 import('./rotation.mjs?v=248').then(({mountRotation})=>fillPanel(()=>{
  rotation=mountRotation(rotationHost,applySet,()=>go(q('a-set')),editLimits);syncRotation();
 })).catch(()=>fillPanel(()=>{rotationHost.textContent='Multi-tuning comparison unavailable. You can still compare individual setups above.'}));
 q('match-pitch').onclick=()=>{preview=!preview;graph()};
 function graph(){
  const {a,b:actual}=state,suffix=q('force').value;
  const mixed=a&&actual&&(a.tuning!==actual.tuning||a.scale!==actual.scale);
  q('tune').hidden=q('board').hidden=!actual;
  q('apply').disabled=!actual||!applyStrings||preview;
  q('active').textContent=applied?'On this guitar · '+pitch(studioTuning).label+' · '+applied.scale+'″ · '+applied.gauges.join(' / '):'Apply the tuning, scale and gauges to Studio. Save your project to keep them.';
  if(actual)q('board').href='/workshop/fretboard/?t='+actual.tuning+'&guitar='+family+rigQuery({...current().setup,tuning:actual.tuning,strings:actual});
  q('pitch').hidden=!mixed;
  if(!mixed)preview=false;
  const equal=mixed?tension({set:actual.gauges,scale:a.scale,tuning:a.tuning}):null;
  const b=preview?equal:actual;
  pick(q('match-pitch'),preview);
  syncRotation();
  q('match-pitch').textContent=preview?'Show actual setups':'Compare gauges only';
  q('legend-b').textContent=preview?'B · Gauges only':'B · Your setup';
  q('use').textContent=preview?'Measure actual setup B →':'Measure setup B →';
  if(mixed){
   const index=a.rows.findIndex((r,i)=>r.note!==actual.rows[i].note);
   const i=Math.max(index,0),before=a.rows[i],after=actual.rows[i],atA=equal.rows[i];
   const length=unit==='mm'?asText(a.scale*25.4)+' mm':asText(a.scale)+'″';
   const basis=before.note+' and '+length;
   const changed=index<0?'Scale length changed.':'String '+(6-i)+' · '+before.note+' → '+after.note+'.';
   const note=after.gauge>before.gauge&&atA.lb>after.lb&&a.scale===actual.scale?' The lower pitch offsets some of the extra tension.':'';
   const formatted='.'+String(after.gauge).padStart(3,'0');
   q('pitch-info').textContent=preview?'Preview · Both sets at '+pitch(a.tuning).label+' and '+length+'. Your settings stay unchanged.':
    changed+note+' At '+basis+', the '+formatted+' would pull '+(atA.lb*mult).toFixed(1)+' '+suffix+'.';
  }else q('pitch-info').textContent='';
  q('bars').replaceChildren();q('unit').textContent=suffix;
  q('use').disabled=!b;
  if(!a||!b){
   q('difference').textContent='—';q('percent').textContent='';
   q('insight').textContent='Check the highlighted setup to compare tensions.';return;
  }
  const d=delta(a,b),peak=Math.max(...a.rows.map(r=>r.lb),...b.rows.map(r=>r.lb));
  q('difference').textContent=sign(d.total*mult)+' '+suffix;
  q('percent').textContent=sign(d.percent)+'%';
  for(let i=0;i<6;i++){
   const row=item('div','');row.className='sl-row';
   row.append(item('strong',String(6-i)));
   const stack=item('div','');
   for(const side of [a,b]){
    const r=side.rows[i],line=item('div',''),bar=item('i','');
    bar.style.width=(100*r.lb/peak)+'%';
    const rail=item('span','');rail.append(bar);
    const n=item('span',r.note+' · '+stringLabel(r.gauge));
    line.setAttribute('role','group');line.setAttribute('aria-label',(side===a?'A ':'B ')+n.textContent);
    line.append(n,rail,item('b',(r.lb*mult).toFixed(1)));stack.append(line);
   }
   row.append(stack,item('span',sign(d.values[i]*mult)));q('bars').append(row);
  }
  const n=d.biggest;
  q('insight').textContent=Math.abs(d.values[n]*mult)<.05?'Each string matches within 0.05 '+suffix+'.':
   'Biggest change on string '+(6-n)+' · '+sign(d.values[n]*mult)+' '+suffix+'.';
 }
 function refresh(){
  for(const k of ['a','b']){
   state[k]=panel(k);
   q(k+'-total').textContent=state[k]?(state[k].total*mult).toFixed(1)+' '+q('force').value:'—';
  }
  limits=locks?.sync(state.b,scope)??{};
  preview=false;graph();status('');
  matcher?.sync(state.a,state.b,limits);
  host.dispatchEvent(new Event('studio:strings'));
 }
 for(const k of ['a','b']){
  q(k+'-set').onchange=()=>{
   const p=pack(q(k+'-set').value);
   if(p)p.gauges.forEach((g,i)=>{q(k+'-'+i).value=g});
   q(k+'-gauges').hidden=!!p;refresh();
  };
  q(k+'-tuning').onchange=refresh;q(k+'-scale').oninput=e=>{scales[k]=scaleInches(e.target.value,unit);refresh()};
  for(let i=0;i<6;i++)q(k+'-'+i).onchange=refresh;
 }
 q('apply').onclick=()=>{
  if(!state.b||!applyStrings)return;
  applyStrings(state.b);
  q('active').textContent+=' · Applied. Save your project to keep this setup.';
 };
 q('copy').onclick=()=>{
  for(const field of ['set','scale','tuning',0,1,2,3,4,5])q('b-'+field).value=q('a-'+field).value;
  scales.b=scales.a;q('b-gauges').hidden=q('a-gauges').hidden;refresh();
 };
 q('drop').onclick=()=>{
  const scale=state.a?.scale||defaults[family];
  assign('a','EXL140','dropC',scale);assign('b','EXL148','dropC',scale);refresh();
 };
 q('force').onchange=()=>{mult=q('force').value==='N'?4.4482216152605:1;refresh()};
 q('units').onchange=()=>{
  const entries=[scales.a,scales.b];
  if(entries.includes(null)){q('units').value=unit;q(!entries[0]?'a-scale':'b-scale').focus();return}
  unit=q('units').value;
  for(const el of host.querySelectorAll('.sl-unit-name'))el.textContent='('+unit+')';
  entries.forEach((scale,i)=>{q((i?'b':'a')+'-scale').value=asText(scale*(unit==='mm'?25.4:1))});
  refresh();
 };
 function loadDraft(){
  const b=state.b;
  if(!b)return;
  const id=JSON.stringify([scope,b.tuning,+b.scale.toFixed(5),b.gauges]);
  if(!drafts.has(id))drafts.set(id,{raw:{},notes:'',saved:false});
  draft=drafts.get(id);
  steps=stages(pickups,pitch(b.tuning).notes);
 }
 const value=f=>parse(draft.raw[f.key]??'',f.min,f.max);
 function measurements(){
  const data={};
  for(const f of steps.flatMap(s=>s.fields)){
   const n=value(f);
   if(n===null)return null;
   if(n!==undefined)data[f.key]=n;
  }
  return data;
 }
 function sheet(){
  const {scale,tuning,gauges}=state.b;
  return {family,scale,tuning,gauges:[...gauges],measurements:measurements(),notes:draft.notes};
 }
 function updateWizard(){
  const m=measurements(),all=steps.flatMap(s=>s.fields);
  const count=all.filter(f=>value(f)!=null).length;
  const bad=steps.find(s=>s.fields.some(f=>value(f)===null));
  q('count').textContent=count+' of '+all.length+' readings · mm / cents';
  q('save').disabled=saving||!m||!count||draft.saved;
  q('print').disabled=!m;
  q('help').textContent=bad?'Review the values under '+bad.short+'.':draft.saved?'Saved. Edit a reading or note to save a new entry.':count?'Review before saving to a signed-in account.':'Enter at least one reading to save. You can print a blank sheet.';
  steps.forEach((s,i)=>{
   const btn=q('steps').children[i],complete=s.fields.every(f=>value(f)!=null);
   btn.classList.toggle('sl-done',complete);
   btn.classList.toggle('sl-warn',s.fields.some(f=>value(f)===null));
   btn.textContent=s.short+(complete?' ✓':btn.classList.contains('sl-warn')?' !':'');
  });
 }
 function showReference(){
  const s=steps[phase],el=q('reference');
  el.textContent=family==='prs'&&q('ref').checked?referenceFor(s.id):'';
  el.hidden=!el.textContent;
  for(const f of s.fields){
   const n=value(f),out=q('response-'+f.key),field=q(f.key);
   field.setAttribute('aria-invalid',String(n===null));
   out.textContent=n===null?'Use '+f.min+' to '+f.max+', up to 3 decimals.':advice(f.key,n,family==='prs'&&q('ref').checked);
   out.classList.toggle('sl-warn',n===null);
  }
  const gaps=[];
  if(s.id==='pickups')for(let i=0;i<s.fields.length;i+=2){
   const a=value(s.fields[i]),b=value(s.fields[i+1]);
   if(a>0&&b>0){
    const title=s.fields[i].label.split(' · ')[0];
    gaps.push(title+' · '+(a===b?'equal gaps':(a<b?'bass':'treble')+' side '+asText(Math.abs(a-b))+' mm closer to the string'));
   }
  }
  q('balance').textContent=gaps.join('\n');
 }
 function openStep(n,scroll=true){
  phase=n;const s=steps[n];
  for(const [index,b] of [...q('steps').children].entries())pick(b,n===index);
  q('stage-key').textContent='0'+(n+1)+' / 05 · '+s.code;
  q('title').textContent=s.title;
  q('tune-pitch').hidden=s.id!=='intonation';
  q('instruction').textContent=s.guide;
  q('tip').textContent=s.tip;
  q('sketch').innerHTML=sketch(s.id);
  q('source').innerHTML=src(s.id==='pickups'?'pickups':['nut','action'].includes(s.id)?'action':'guide','PRS measurement guide');
  q('inputs').replaceChildren();
  for(const f of s.fields){
   const label=item('label',f.label),group=item('span',''),input=item('input','');
   input.id='sl-'+f.key;input.autocomplete='off';input.maxLength=9;
   if(f.min>=0)input.inputMode='decimal';
   input.placeholder=f.min<0?'±':'—';input.value=draft.raw[f.key]||'';
   group.append(input,item('small',f.min<0?'cents':'mm'));
   const hint=item('span','');hint.id='sl-response-'+f.key;hint.className='sl-response';hint.setAttribute('role','status');
   input.setAttribute('aria-label',f.label+(f.min<0?' in cents':' in mm'));
   input.setAttribute('aria-describedby',hint.id);
   input.oninput=()=>{
    draft.raw[f.key]=input.value;draft.saved=false;status('');showReference();updateWizard();
   };
   label.append(group,hint);q('inputs').append(label);
  }
  q('prev').disabled=!n;
  q('next').textContent=n===steps.length-1?'Review notes ↓':steps[n+1].short+' →';
  showReference();updateWizard();
  if(scroll)go(q('steps').children[n]);
 }
 q('ref').onchange=showReference;
 q('prev').onclick=()=>openStep(phase-1);
 q('next').onclick=()=>phase<steps.length-1?openStep(phase+1):go(q('notes'));
 q('notes').oninput=()=>{draft.notes=q('notes').value;draft.saved=false;status('');updateWizard()};
 function wizard(step){
  const b=state.b;
  q('fields').hidden=!b;
  if(!b){q('spec').textContent='Check the scale and gauges in setup B before measuring.';return}
  loadDraft();
  q('spec').textContent=[families[family].name,asText(b.scale)+'″',pitch(b.tuning).label,b.gauges.map(stringLabel).join(' · ')].join('  /  ');
  q('ref-wrap').hidden=family!=='prs';
  q('notes').value=draft.notes;
  q('steps').replaceChildren(...steps.map((s,i)=>{
   const button=item('button',s.short);button.type='button';button.onclick=()=>openStep(i);return button;
  }));
  openStep(step?Math.max(0,steps.findIndex(s=>s.id===step)):phase,false);
 }
 function describe(){
  const i=q('case').selectedIndex;
  const [,id,copy]=symptoms[fault].cases[i];
  q('advice').textContent=copy;
  const target=steps.find(s=>s.id===id);
  const rows=target&&state.b?target.fields.filter(f=>value(f)!=null).map(f=>f.label+' '+value(f)+(f.min<0?' cents':' mm')):[];
  q('related').textContent=rows.length?'Setup B · '+rows.join('  /  '):'';
  q('check').textContent=id==='electric'?'Open Guitar Doctor ↑':id==='strings'||!state.b?'Compare strings →':'Check '+target.short.toLowerCase()+' →';
  q('check').onclick=()=>{
   if(id==='electric'){
    document.getElementById("guitar-doctor").dispatchEvent(new Event('studio:reveal',{bubbles:true}));
    const buzz=document.querySelector('[data-gd-symptom="buzz"]');buzz?.click();
    document.getElementById('guitar-doctor').scrollIntoView({block:'start'});buzz?.focus({preventScroll:true});
   }else switchTab(id==='strings'||!state.b?'strings':'wizard',id,true);
  };
 }
 function chooseFault(n){
  fault=n;
  const group=host.querySelector('.sl-symptoms');
  for(const [i,b] of [...group.children].entries())pick(b,i===n);
  q('case').replaceChildren(...symptoms[fault].cases.map(([name],i)=>new Option(name,i)));
  describe();
 }
 symptoms.forEach((s,i)=>{
  const btn=item('button',s.name);btn.type='button';btn.onclick=()=>chooseFault(i);
  host.querySelector('.sl-symptoms').append(btn);
 });
 q('case').onchange=describe;
 function switchTab(name,id,scroll=false){
  status('');tab=name;
  if(preview){preview=false;graph()}
  for(const [k,display] of [['strings','compare'],['wizard','work'],['triage','fault']]){
   pick(q(k),tab===k);q(display).hidden=tab!==k;
  }
  if(tab==='wizard')wizard(id);
  if(tab==='triage'){loadDraft();chooseFault(fault)}
  if(scroll)go(q(name));
 }
 for(const name of ['strings','wizard','triage'])q(name).onclick=()=>switchTab(name);
 q('use').onclick=()=>switchTab('wizard','relief',true);
 q('edit').onclick=()=>switchTab('strings',null,true);

 q('save').onclick=async()=>{
  if(q('save').disabled)return;
  const start=sheet(),owner=draft,{setup,context}=current();
  saving=true;updateWizard();status('Preparing a private review…');
  try{
   const {openSetupEditor}=await import('../setup-editor.mjs?v=83a&cx=88');
   if(tab!=='wizard'||owner!==draft||context!==current().context||JSON.stringify(sheet())!==JSON.stringify(start)){
    status('Your setup changed. Check the values before saving.');return;
   }
   status('');
   openSetupEditor({setup,context,sheet:start,after:project=>{
    revised(context,project);
    if(owner===draft){draft.saved=true;updateWizard();status('Setup saved to Guitar Vault.')}
   }});
  }catch{status('The review could not open. Your draft is still here. Please try again.')}
  finally{saving=false;if(tab==='wizard'&&state.b)updateWizard()}
 };
 // Scope print to a plain table inside the existing print root. No note, user
 // identifier, project label, saved history or form content enters this view.
 const build=document.getElementById('build-plan');
 function closePaper(){
  build.querySelector('.sl-paper')?.remove();build.classList.remove('sl-only');
 }
 window.addEventListener('afterprint',closePaper);
 q('print').onclick=()=>{
  const doc=sheet();if(!doc.measurements)return;
  closePaper();
  const page=item('div','');page.className='sl-paper';
  page.append(item('p','APPARITION INSTRUMENTS    /    '+new Date().toLocaleDateString('en-GB')),item('h2','Guitar setup sheet'),
   item('p',q('spec').textContent),item('p','Estimated total tension · '+state.b.total.toFixed(1)+' lbf'));
  function table(rows){
   const t=item('table','');for(const [i,row] of rows.entries()){
    const tr=item('tr','');for(const text of row)tr.append(item(i?'td':'th',text));t.append(tr);
   }
   page.append(t);
  }
  const cell=key=>{const n=doc.measurements[key];return key.startsWith('intonation')&&n>0?'+'+n:n??'________'};
  table([['String','Open pitch','Gauge','Est. lbf','12th fret · cents'],...state.b.rows.map((r,i)=>[6-i,r.note,stringLabel(r.gauge),r.lb.toFixed(1),cell('intonation'+(6-i))])]);
  table([['Measurement · mm','Bass','Treble'],['Relief · fret 8',cell('relief'),'—'],['Action · fret 12',cell('actionBass'),cell('actionTreble')],['Nut · open at fret 1',cell('nutBass'),cell('nutTreble')],
   ...pickups.map(p=>[p[0].toUpperCase()+p.slice(1)+' pickup',cell(p+'Bass'),cell(p+'Treble')])]);
  page.append(item('p','Relief with capo 1 and last fret held. Action and nut with open strings. Pickup gap with last fret held. Intonation is fretted pitch minus the harmonic at fret 12.'),
   item('p','Gauge in thousandths of an inch. Plain steel (p) or nickel wound (w). Estimated from D’Addario XL charts assuming a 25.5″ reference scale.'),item('h3','Bench notes'));
  build.append(page);build.classList.add('sl-only');
  try{window.print()}finally{closePaper()}
 };
 return {
 target(){
  if(!state.b)return null;
  loadDraft();
  const b=state.b;
  return {key:JSON.stringify([scope,b.tuning,b.scale,b.gauges]),tuning:b.tuning,readings:{...draft.raw}};
 },
 insert(n,raw){
  switchTab('wizard','intonation');
  const field=q('intonation'+n);
  field.value=raw;field.dispatchEvent(new Event('input',{bubbles:true}));go(field);
 },
 sync(){
  const {setup,project}=current(),i=setup.instrument;
  const next=familyOf(i),key=JSON.stringify([project,next,i.layout]);
  if(key===scope&&setup.tuning===studioTuning&&JSON.stringify(applied)===JSON.stringify(setup.strings)){
   if(state.b)q('board').href='/workshop/fretboard/?t='+state.b.tuning+'&guitar='+family+rigQuery({...setup,tuning:state.b.tuning,strings:state.b});
   return;
  }
  applied=setup.strings;
  const changed=scope&&key!==scope;
  scope=key;family=next;studioTuning=setup.tuning;phase=0;
  pickups=['neck','middle','bridge'].filter(k=>i.pickups.some(p=>p.position===k));
  if(changed){q('ref').checked=false;q('notes').value='';q('inputs').replaceChildren();q('related').textContent=''}
  q('design').textContent=families[family].name+' · '+i.layout+' ↑';
  const reference=defaults[family];
  assign('a',studioTuning==='standard'?'EXL110':'EXL140',studioTuning,reference);
  const initial=pitch(incoming)?.id||studioTuning;
  incoming=null;
  assign('b',initial==='standard'?'EXL140':'EXL148',initial,reference);
  if(applied){
   const match=sets.find(r=>r.gauges.every((g,n)=>g===applied.gauges[n]));
   assign('b',match?.id||'EXL140',initial,applied.scale);
   if(!match){
    q('b-set').value='custom';q('b-gauges').hidden=false;
    applied.gauges.forEach((g,n)=>q('b-'+n).value=g);
   }
  }
  switchTab('strings');refresh();
  if(changed)status('Using the selected Studio guitar. Check the suggested scale length before measuring.');
 },trouble(){switchTab('triage')}};
}
