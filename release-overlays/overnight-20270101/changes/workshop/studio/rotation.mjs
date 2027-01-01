import {matchRotation} from './matcher-model.mjs?v=248';
import {tunings,tension} from './tension.mjs?v=83a&cx=88';

const presets=[
 ['Drop C + Drop B',['dropC','dropB']],
 ['D standard + Drop C',['whole','dropC']],
 ['Standard E + Drop D',['standard','dropD']],
 ['Setup B only',[]]
];
const label=id=>tunings.find(t=>t.id===id).label;
const gauge=g=>g+(g>20?'w':'p');
const same=(x,y)=>x.every((g,i)=>g===y[i]);
const signed=v=>Math.abs(v)<.05?'0.0%':(v<0?'−':'+')+Math.abs(v).toFixed(1)+'%';
const score=row=>row.score.toFixed(1)+'%';
const setName=row=>row.id==='custom'?'Custom':row.id==='current'?'Current B':row.id;
const size=row=>row.gauges[5]+'–'+row.gauges[0];
const weightLabel=priority=>priority==='even'?'All six strings count equally.':(priority==='bass'?'Strings 6–4':'Strings 3–1')+' count twice.';
const largest=peak=>Math.abs(peak.diff)<.05?'Every string is within 0.05% of A.':
 'Biggest shift on string '+(6-peak.index)+' in '+label(peak.tuning)+' ('+signed(peak.diff)+').';
const companion={standard:'dropD',half:'dropCs',whole:'dropC',cSharp:'dropB',cStandard:'dropC',
 bStandard:'dropB',dropD:'standard',dropCs:'half',dropC:'dropB',dropB:'dropC',dropA:'bStandard',
 openC:'dropC',openD:'dadgad',openG:'dropD',dadgad:'openD'};

const markup=`<details class="rt-panel">
 <summary id="rt-toggle"><span><strong>One set, several tunings</strong><small>Find a set you can leave on the guitar when you retune.</small></span></summary>
 <div class="rt-inner">
  <div class="rt-line rt-context"><p id="rt-context"></p><button id="rt-edit" type="button">Edit A and B ↑</button></div>
  <p id="rt-preview" hidden>The graph is previewing gauges only. This comparison still uses B’s actual scale and tuning.</p>
  <div id="rt-controls">
   <div class="rt-choose">
    <div class="rt-targets">
     <div class="rt-key">Tunings to play</div>
     <div id="rt-list" role="group" aria-label="Selected tunings"></div>
     <select id="rt-add" aria-label="Add another tuning"></select>
     <p>Quick picks replace the extras. B always stays.</p>
     <div id="rt-presets">${presets.map(([name],i)=>`<button type="button" data-rt-preset="${i}">${name}</button>`).join('')}</div>
    </div>
    <div class="rt-priorities">
     <div class="rt-key">String priority</div>
     <div id="rt-priority" role="group" aria-label="String priority across tunings">
      <button type="button" data-rt-priority="even">Balanced</button>
      <button type="button" data-rt-priority="bass">Bass first</button>
      <button type="button" data-rt-priority="treble">Treble first</button>
     </div>
     <div class="rt-key">How often you play each tuning</div>
     <div id="rt-frequency" role="group" aria-label="How often you play each tuning">
      <button type="button" data-rt-frequency="equal">Equally</button>
      <button type="button" data-rt-frequency="double">B twice as often</button>
     </div>
     <p id="rt-hint"></p>
    </div>
   </div>
   <button class="gl-jump" type="button" id="rt-edit-limits" hidden></button>
   <div class="rt-key">Compare sets · lower scores are closer to A</div>
   <div id="rt-choices" role="group" aria-label="Inspect a set">
    <button type="button" id="rt-current"></button>
    <button type="button" id="rt-pack"></button>
    <button type="button" id="rt-custom"></button>
   </div>
   <div class="rt-tools">
    <label><span id="rt-count">All 11 XL sets by score</span><select id="rt-packs"></select></label>
    <button type="button" id="rt-apply"></button>
    <button type="button" id="rt-copy">Copy comparison</button>
   </div>
   <p id="rt-copied" role="status"></p>
   <textarea id="rt-manual" aria-label="Comparison to copy" rows="8" hidden readonly autocomplete="off" spellcheck="false"></textarea>
  </div>
  <p id="rt-status" role="status"></p>
  <div id="rt-results">
   <p id="rt-key"></p>
   <div id="rt-readings"></div>
  </div>
  <details class="rt-method"><summary>How the compromise is calculated</summary>
   <p>Each tuning uses the same six strings and B’s scale. We compare every string with its counterpart in A, then score the set by the root mean square of the percentage differences. This gives larger shifts more influence. A close total can hide a big change on one string.</p>
   <p>Bass first counts strings 6–4 twice. Treble first counts 3–1 twice. Playing B twice as often doubles its weight in the overall score. The individual tension estimates and percentage changes stay the same for a given set.</p>
   <p>The 11 XL sets use the D’Addario estimates above. Gauge limits above filter XL sets and keep selected positions from B. For the remaining strings the custom search checks progressively lighter gauges within 40–60w, 30–50w, 22–38w, 14–20p, 11–18p and 9–14p. Wound (w) or plain (p) construction can differ from your setup. Matching tension does not guarantee the same feel or fit.</p>
  </details>
 </div>
</details>`;

function item(tag,cls,txt){
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(txt!==undefined)node.textContent=txt;
 return node;
}
function card(reading,primary,limit,force){
 const {tuning,rows,diffs,biggest,total,totalChange}=reading;
 const block=item('section','rt-card'),head=item('div','rt-line');
 head.append(item('h3','',(primary?'B · ':'')+label(tuning)),item('span','rt-grade','Score '+score(reading)));
 const strip=item('div','rt-strip');
 for(const [i,r] of rows.entries()){
  const shift=diffs[i],peak=biggest===i&&Math.abs(shift)>=.05;
  const cell=item('div','rt-cell'+(peak?' rt-peak':''));
  cell.setAttribute('role','group');
  cell.setAttribute('aria-label','String '+(6-i)+(peak?', biggest shift':''));
  const track=item('div','rt-track'),bar=item('i',shift<0?'rt-less':'rt-more');
  track.setAttribute('aria-hidden','true');
  bar.style.width=(Math.abs(shift)/limit*50)+'%';track.append(bar);
  cell.append(item('span','rt-note',(6-i)+' · '+r.note),item('span','rt-size',gauge(r.gauge)),
   item('span','rt-force',force(r.lb)),track,item('span','rt-diff',signed(shift)));
  strip.append(cell);
 }
 block.append(head,strip,item('p','rt-total','Total '+force(total,true)+' · '+signed(totalChange)+' vs A'));
 return block;
}

// Use the numerical comparison and fixed chart labels only. Never copy
// instrument details, draft fields, user-supplied text or page metadata.
export function comparisonText(a,b,row,priority,favour,unit='in',mult=1){
 const force=lb=>(lb*mult).toFixed(1)+(mult===1?' lbf':' N');
 const scale=setup=>Number((setup.scale*(unit==='mm'?25.4:1)).toFixed(3))+(unit==='mm'?' mm':'″');
 const gauges=setup=>setup.gauges.map(gauge).join(' · ');
 const doubled=favour&&row.readings.length>1;
 const ref=tension({set:a.gauges,tuning:a.tuning,scale:a.scale});
 const lines=['Apparition Instruments  /  Setup Lab',
  setName(row)+' · '+size(row)+'  /  Overall score '+score(row),
  'Strings 6 → 1 · '+gauges(row),
  'Gauges in thousandths of an inch · w wound · p plain','',
  'Reference A · '+label(a.tuning)+' · '+scale(a)+' · '+force(ref.total),
  'A gauges · '+gauges(a),
  'Setup B · '+label(b.tuning)+' · '+scale(b),
  weightLabel(priority)+(row.readings.length===1?'':doubled?' '+label(b.tuning)+' counts twice.':' Each tuning counts once.'),
  largest(row.peak)];
 for(const r of row.readings){
  lines.push('',label(r.tuning)+(r.tuning===b.tuning?' (B)':'')+'  /  Score '+score(r),
   'Total '+force(r.total)+' · '+signed(r.totalChange)+' vs A');
  for(const [i,t] of r.rows.entries())lines.push((6-i)+'  '+t.note+'  ·  '+gauge(t.gauge)+'  ·  '+force(t.lb)+'  ·  '+signed(r.diffs[i]));
 }
 lines.push('','Each percentage change compares with A. Lower scores are closer to A.',
  'Estimates based on D’Addario XL charts. Actual tension, feel and fit can vary.');
 return lines.join('\n');
}

export function mountRotation(host,apply,edit,editLimits){
 host.innerHTML=markup;
 const panel=host.querySelector('.rt-panel'),q=id=>host.querySelector('#rt-'+id);
 const priorityButtons=[...q('priority').children],frequencyButtons=[...q('frequency').children];
 let a,b,options,extras=null,priority='even',favour=false,mode='pack',packId,selected,key='',result;
 const scale=s=>Number((s.scale*(options.unit==='mm'?25.4:1)).toFixed(3))+(options.unit==='mm'?' mm':'″');
 let previouslyCurrent=false;
 const suffix=()=>options.mult===1?'lbf':'N';
 const force=(lb,show=false)=>(lb*options.mult).toFixed(1)+(show?' '+suffix():'');
 let revision=0;
 const manual=q('manual'),copied=q('copied');
 function clearCopy(){
  revision++;manual.hidden=true;manual.value='';copied.textContent='';
 }
 q('copy').onclick=async()=>{
  if(!selected||!panel.open)return;
  clearCopy();
  const id=revision;
  const text=comparisonText(a,b,selected,priority,favour,options.unit,options.mult);
  try{
   await navigator.clipboard.writeText(text);
   if(revision===id)copied.textContent='Comparison copied.';
  }catch{
   if(revision!==id||!panel.open||!panel.isConnected||!q('copy').offsetWidth)return;
   copied.textContent='Copy the selected comparison below.';
   manual.value=text;manual.hidden=false;manual.focus();manual.select();
  }
 };
 function inspect(){
  clearCopy();
  const {current,packs,custom}=result;
  const pack=packs.find(row=>row.id===packId)||packs[0];
  const rank=packs.indexOf(pack)+1;
  const rows={current,pack,custom};
  if(!rows[mode])mode=custom?'custom':pack?'pack':'current';
  selected=rows[mode];
  const names={current:'Current B',pack:rank===1?'Closest XL':'XL #'+rank,custom:'Custom'};
  for(const [type,row] of Object.entries(rows)){
   const btn=q(type);
   btn.disabled=!row;
   btn.setAttribute('aria-pressed',String(type===mode));
   if(!row){
    btn.replaceChildren(item('span','rt-name',type==='pack'?'XL set':'Custom'),item('small','','No match'));continue;
   }
   btn.replaceChildren(item('span','rt-name',names[type]),item('strong','',score(row)),
    item('small','',type==='pack'?row.id+' · '+size(row):size(row)));
  }
  q('packs').disabled=!packs.length;
  q('count').textContent=packs.length===11?'All 11 XL sets by score':packs.length+' matching XL '+(packs.length===1?'set':'sets');
  q('packs').value=mode==='pack'?pack.id:'';
  const applied=same(selected.gauges,current.gauges);
  const name=setName(selected);
  q('apply').disabled=applied;
  q('apply').textContent=applied?'Already in B':'Try '+name+' in B ↑';
  const {peak,readings}=selected;
  const worst=largest(peak);
  const duplicate=mode==='custom'&&packs.find(row=>same(row.gauges,selected.gauges));
  const note=duplicate?' These gauges match '+duplicate.id+'.':'';
  const best=rank>1?' Closest XL set is '+packs[0].id+' at '+score(packs[0])+'.':'';
  const swaps=selected.gauges.flatMap((g,i)=>(g>20)!==(a.gauges[i]>20)?[(6-i)+(g>20?' to wound':' to plain')]:[]);
  const build=swaps.length?' Construction changes from A on '+swaps.join(', ')+'.':'';
  const constraints=!custom&&!pack?'No set fits these limits. Release a string or raise the sixth-string limit. Showing current B. ':!pack?'No standard set matches those gauges. ':'';
  q('status').textContent=constraints+name+' · '+score(selected)+' across '+readings.length+(readings.length>1?' tunings. ':' tuning. ')+worst+note+best+build;
  // Keep one axis across the three choices, even when switching focus.
  const max=Math.max(...Object.values(rows).filter(Boolean).map(r=>Math.abs(r.peak.diff)));
  const limit=Math.max(5,Math.ceil(max/5)*5);
  q('key').textContent='Strings 6 to 1 · pitch, gauge and estimated tension in '+suffix()+'. Bars run from −'+limit+'% to +'+limit+'% around A. The largest shift in each tuning is highlighted.';
  q('readings').replaceChildren(...readings.map((r,i)=>card(r,!i,limit,force)));
 }
 function updateTargets(ids){
  extras=ids.filter(id=>id!==b.tuning);packId=null;
  render();
 }
 function render(){
  if(!panel.open){clearCopy();return}
  q('preview').hidden=!(a&&b&&options.preview);
  q('controls').hidden=q('results').hidden=!(a&&b);
  if(!a||!b){
   key='';selected=result=null;clearCopy();
   q('context').textContent='';
   q('readings').replaceChildren();
   q('apply').disabled=true;
   q('status').textContent='Check the scale and gauges in both setups above.';
   return;
  }
  const ids=extras||[a.tuning!==b.tuning?a.tuning:companion[b.tuning]];
  const targets=ids.filter(id=>id!==b.tuning);
  const double=!!targets.length&&favour;
  const next=JSON.stringify([a.tuning,a.gauges,a.scale,b.tuning,b.gauges,b.scale,targets,priority,double,options.limits]);
  if(next!==key){
   result=matchRotation(a,b,targets,priority,double,options.limits);key=next;
   if(!result.packs.some(p=>p.id===packId))packId=null;
   if(mode==='current'&&!previouslyCurrent&&result.custom)mode=result.packs.length?'pack':'custom';
  }
  q('edit-limits').hidden=!result.limits;
  q('edit-limits').textContent=result.limits+' · Edit limits ↑';
  q('context').replaceChildren(...[a,b].map((setup,i)=>
   item('span','',(i?'B':'A')+' · '+label(setup.tuning)+' · '+size(setup)+' at '+scale(setup))));
  q('list').replaceChildren(item('span','rt-pin','B · '+label(b.tuning)));
  for(const id of targets){
   const remove=item('button','',label(id)+' ×');remove.type='button';remove.dataset.rtRemove=id;
   remove.setAttribute('aria-label','Remove '+label(id));
   remove.onclick=()=>{
    updateTargets(targets.filter(t=>t!==id));
    q('add').focus({preventScroll:true});
   };
   q('list').append(remove);
  }
  const available=tunings.filter(t=>t.id!==b.tuning&&!targets.includes(t.id));
  q('add').replaceChildren(new Option(available.length?'+ Add a tuning':'All tunings selected',''),
   ...available.map(t=>new Option(t.label,t.id)));
  q('add').disabled=!available.length;
  for(const btn of priorityButtons)btn.setAttribute('aria-pressed',String(btn.dataset.rtPriority===priority));
  frequencyButtons[1].disabled=!targets.length;
  frequencyButtons[1].textContent=label(b.tuning)+' ×2';
  for(const [i,btn] of frequencyButtons.entries())btn.setAttribute('aria-pressed',String(i===Number(double)));
  q('hint').textContent=weightLabel(priority)+(double?' '+label(b.tuning)+' counts twice.':'');
  q('packs').replaceChildren(new Option(result.packs.length?'Choose an XL set':'No XL match',''),
   ...result.packs.map((p,i)=>new Option((i+1)+'. '+p.id+' · '+size(p)+' · '+score(p),p.id)));
  q('packs').options[0].disabled=true;
  inspect();
 }
 q('add').onchange=()=>{
  const id=q('add').value;
  if(id)updateTargets([...result.current.readings.slice(1).map(r=>r.tuning),id]);
 };
 for(const [i,btn] of [...q('presets').children].entries())btn.onclick=()=>updateTargets(presets[i][1]);
 for(const btn of priorityButtons)btn.onclick=()=>{priority=btn.dataset.rtPriority;packId=null;render()};
 for(const [i,btn] of frequencyButtons.entries())btn.onclick=()=>{favour=!!i;packId=null;render()};
 for(const type of ['current','pack','custom'])q(type).onclick=()=>{mode=type;previouslyCurrent=type==='current';inspect()};
 q('packs').onchange=()=>{previouslyCurrent=false;mode='pack';packId=q('packs').value;inspect()};
 q('apply').onclick=()=>{
  if(selected&&!q('apply').disabled)apply(selected.id==='custom'?[...selected.gauges]:selected.id);
 };
 q('edit').onclick=edit;
 q('edit-limits').onclick=editLimits;
 panel.addEventListener('toggle',render);
 if(location.hash==='#setup-lab'&&new URLSearchParams(location.search).get('rotation')==='1'){
  panel.open=true;
  requestAnimationFrame(()=>{
   if(location.hash==='#setup-lab'&&panel.open&&document.activeElement===document.body){
    q('toggle').focus({preventScroll:true});q('toggle').scrollIntoView({block:'start',behavior:'instant'});
   }
  });
 }
 return {sync(first,second,settings){
  if(options&&options.scope!==settings.scope){
   previouslyCurrent=false;extras=null;priority='even';favour=false;mode='pack';key='';packId=null;
  }
  if(first?.tuning!==a?.tuning||first?.scale!==a?.scale||second?.tuning!==b?.tuning||
   second?.scale!==b?.scale||(first&&a&&!same(first.gauges,a.gauges)))packId=null;
  a=first;b=second;options=settings;
  render();
 }};
}
