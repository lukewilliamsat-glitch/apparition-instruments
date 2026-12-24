import {references,instrumentFamilies,instrumentFamily,selectorSelections,matchingReference} from '../../electronics/instrument/configuration.mjs?v=sf3';
import {componentPresets,pickupPresets,pickupOptions} from '../../electronics/response/assumptions.mjs?v=sf3';
import {deploymentPath} from '../../deployment.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {allowed} from '../../wiring-generator/model.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {mountInstrument} from './instrument.mjs?v=1224';
import {mountResponse} from './response.mjs?v=sf3';

const label={modern:'Modern','50s':'50s','60s':'60s',neck:'Neck',bridge:'Bridge',middle:'Middle'};
const network={none:'None',prs:'180 pF',cap:'1 nF',duncan:'1 nF ∥ 150 kΩ'};
const referenceNames={'les-paul':'Les Paul',sg:'SG',tele:'Tele','tele-hh':'Tele','tele-sh':'Tele','tele-hs':'Tele',strat:'Strat',hss:'Superstrat',hsh:'HSH',hh:'Twin humbuckers','prs-hh':'PRS Custom 24'};
const create=(tag,text,cls)=>{
 const node=document.createElement(tag);
 if(tag==='button')node.type='button';
 if(cls)node.className=cls;
 if(text!=null)node.textContent=text;
 return node;
};
const partsURL=query=>deploymentPath('/components/?category='+query);
const controlName=p=>p.id.replace(/([A-Z])/g,' $1').trim().toLowerCase();
const press=(node,on)=>node.setAttribute('aria-pressed',String(on));

export function mountGuitar({shell,getCircuit,getInstrument,apply,start}){
 const root=document.getElementById('sf-instrument'),q=s=>root.querySelector(s),byId=id=>document.getElementById(id);
 root.className='sf-ii';
 root.innerHTML=`
 <div class="sf-visual">
  <header class="sf-line">
   <div><div class="sf-tag" data-summary></div><button class="sf-title" aria-haspopup="dialog"><span></span> <svg viewBox="0 0 16 10" width="16" aria-hidden="true"><path d="M1 1L8 8L15 1" stroke="currentColor" stroke-width="1.5" fill="none"/></svg></button></div>
   <button data-turn>Inspect in 3D</button>
  </header>
  <div class="sf-plate"><div class="sf-frame"><img class="sf-poster" alt="Flame maple Les Paul reference, SV-017" width="1260" height="840"></div></div>
  <div class="sf-layout" hidden></div>
  <input data-spin type="range" min="0" max="100" aria-label="Rotate from guitar front to rear cavity" hidden>
  <div class="sf-under"><span data-tip></span><span data-specimen></span></div>
  <div class="sf-selector" role="group" aria-label="Pickup selector"></div>
 </div>
 <section class="sf-desk" aria-label="Instrument controls">
  <header class="sf-line"><h3>Controls</h3><div><button data-undo>Undo</button><button data-redo>Redo</button></div></header>
  <div class="sf-knobs"></div>
  <button type="button" data-jump><span>Modelled output ↓</span><b></b></button>
  <div class="sf-wiring">
   <div class="sf-line"><h4>Wiring</h4><a data-study target="_blank" rel="noopener">Explore wiring ↗</a></div>
   <div class="sf-choices" role="group" aria-label="Wiring style"></div>
   <p data-explain></p>
  </div>
  <div class="sf-source"><div class="sf-pickups"></div><p data-model-note>Illustrative models. DC resistance alone cannot predict output.</p></div>
  <div class="sf-values"></div>
  <details class="sf-advanced"><summary>Pot values &amp; load</summary><div></div></details>
  <nav aria-label="Continue this design" class="sf-go">
   <button data-wires>View wiring</button><a data-kit>Build this kit →</a><button data-list>See parts →</button>
  </nav>
  <p data-kit-note></p>
  <div id="sf-save-instrument"></div>
  <details class="sf-parts"><summary>Find components by value</summary><div></div></details>
  <p role="status" data-notice></p>
 </section>
 <section class="sf-graph" aria-label="Electrical response"></section>
 <dialog class="sf-switch" aria-label="Starting guitar">
  <h3>Change guitar</h3><p>Choose a fresh starting circuit. Save locally first to keep a separate copy of this design.</p>
  <label>Instrument<select></select></label>
  <div class="sf-line"><button data-cancel>Cancel</button><button data-start>Load guitar</button></div>
 </dialog>`;
 const tab=shell.node.querySelector('[aria-controls="sf-instrument"]');
 const switcher=q('.sf-switch');
 for(const id of ['les-paul','sg','tele','tele-hs','tele-sh','tele-hh','strat','strat-hh','hss','hsh','hh','prs-hh','custom']){
  const r=references[id];
  const title=id==='strat-hh'?'Strat · HH':id==='sg'?'SG · HH':id==='custom'?'Custom instrument':referenceNames[id]+' · '+r.layout;
  q('dialog select').add(new Option(title,id));
 }
 q('.sf-title').onclick=()=>{
  const current=getInstrument(),family=instrumentFamily(current);
  q('dialog select').value=family==='sg'?'sg':family==='strat'&&current.layout==='HH'?'strat-hh':current.family==='custom'?'custom':matchingReference(current)||'custom';
  switcher.showModal();
 };
 q('[data-cancel]').onclick=()=>switcher.close();
 q('[data-start]').onclick=()=>{switcher.close();const id=q('dialog select').value;start(id);if(id==='custom'){show('circuit');shell.openPanel('browser');}};
 function show(view){shell.selectView(view,{focus:true});shell.node.scrollIntoView({block:'start'});}
 q('[data-wires]').onclick=()=>show('circuit');
 q('[data-list]').onclick=()=>show('build');
 q('[data-undo]').onclick=()=>byId('forge-undo').click();
 q('[data-redo]').onclick=()=>byId('forge-redo').click();
 const graph=q('.sf-graph'),jump=q('[data-jump]');
 const plot=mountResponse(graph,{getInstrument,apply:commit,jump});
 jump.onclick=()=>{graph.scrollIntoView({block:'center'});q('.sf-probe input').focus({preventScroll:true});};
 let identity='',selections=[],currentTitle='',values=[],knobs=[],positions=[],wiring=[],dragFrame=0;
 function commit(next){
  cancelAnimationFrame(dragFrame);
  q('[data-notice]').textContent='';
  try{apply(next);}
  catch{sync();q('[data-notice]').textContent='That change could not be applied. Check the design in Circuit Lab.';}
 }
 function edit(fn){const i=getInstrument();fn(i);commit(i);}
 function pick(id){
  const n=selections.findIndex(a=>a.length===1&&a[0]===id);
  if(id!=='switch'&&n<0)return;
  edit(i=>{i.selector.selection=id==='switch'?i.selector.selection%selections.length+1:n+1;});
 }
 const picture=mountInstrument(q('.sf-visual'),{pick,focus(id){
  const input=knobs.find(x=>x.id===id)?.input;
  if(input){input.focus({preventScroll:true});input.scrollIntoView({block:'nearest'});}
 }});
 function dial(p){
  const box=create('label',null,'sf-dial'),dial=create('span'),name=create('b',controlName(p)),out=create('output'),input=create('input');
  input.type='range';input.min='0';input.max='10';input.step='0.1';
  input.setAttribute('aria-label',controlName(p));input.dataset.knob=p.id;
  box.append(name,dial,out,input);q('.sf-knobs').append(box);
  function read(value){
   input.value=value;out.value=Number(value).toFixed(1);
   dial.style.setProperty('--travel',value*27+'deg');input.style.setProperty('--setting',value*10+'%');
  }
  // Native keyboard and touch behaviour. Drag previews are transient.
  // Only the final value enters project history and the URL.
  function change(i){i.controls.find(x=>x.id===p.id).position=+input.value;}
  input.oninput=()=>{
   read(input.value);cancelAnimationFrame(dragFrame);
   dragFrame=requestAnimationFrame(()=>{
    const i=getInstrument();change(i);
    try{plot.update({state:{instrument:i}},currentTitle);}catch{sync();}
   });
  };
  input.onchange=()=>edit(change);
  let drag;
  dial.title='Drag up or down. Use the slider for fine adjustments.';
  dial.onpointerdown=e=>{
   if(e.button!==0||drag)return;
   e.preventDefault();dial.setPointerCapture(e.pointerId);
   input.focus({preventScroll:true});
   drag={id:e.pointerId,y:e.clientY,v:+input.value};
  };
  dial.onpointermove=e=>{
   if(drag?.id!==e.pointerId)return;
   const next=Math.max(0,Math.min(10,drag.v+(drag.y-e.clientY)/13)).toFixed(1);
   if(+next!==+input.value){input.value=next;input.oninput();}
  };
  dial.onpointerup=e=>{
   if(drag?.id!==e.pointerId)return;
   const initial=drag.v;drag=null;
   if(initial!==+input.value)edit(change);
  };
  dial.onlostpointercapture=()=>{if(drag){drag=null;input.onpointercancel();}};
  dial.onclick=e=>e.preventDefault();
  input.onpointercancel=()=>{cancelAnimationFrame(dragFrame);sync();};
  knobs.push({id:p.id,input,read,box});
 }
 function field(parent,title,options,get,set,id){
  const box=create('label',title),select=create('select');
  select.dataset.field=id;
  for(const [value,text] of options)select.add(new Option(text,value));
  select.onchange=()=>edit(i=>set(i,select.value));
  box.append(select);parent.append(box);values.push(i=>{select.value=String(get(i));});
 }
 function layout(i,dual){
  const ui=q('.sf-values'),advanced=q('.sf-advanced div'),bar=q('.sf-selector'),types=q('.sf-choices');
  ui.replaceChildren();q('.sf-pickups').replaceChildren();advanced.replaceChildren();bar.replaceChildren();types.replaceChildren();q('.sf-knobs').replaceChildren();
  positions=[];knobs=[];values=[];wiring=[];
  selections=selectorSelections(i.layout,i.selector.family)||[];
  selections.forEach((set,index)=>{
   const b=create('button',set.length===2&&selections.length===3?'Both':set.map(ch=>label[ch]).join(' + '));
   b.dataset.position=index+1;
   b.onclick=()=>edit(next=>{next.selector.selection=index+1;});
   bar.prepend(b);positions.push(b);
  });
  if(!selections.length)bar.textContent='Custom switch · configure in Circuit Lab';
  for(const type of dual?allowed.wiring:[i.wiring]){
   const b=create('button',label[type]);b.dataset.wireType=type;
   b.onclick=()=>edit(next=>{next.wiring=type;});types.append(b);wiring.push(b);
  }
  types.hidden=!dual;
  const controls=[...i.controls].sort((a,b)=>Number(a.id.startsWith('bridge'))-Number(b.id.startsWith('bridge'))||b.role.localeCompare(a.role));
  const part=id=>next=>next.controls.find(c=>c.id===id);
  for(const p of controls){
   dial(p);
   const get=part(p.id);
   field(advanced,controlName(p),componentPresets[p.role+'Pot'].map(n=>[n,n+' kΩ']),n=>get(n).pot,(n,v)=>{get(n).pot=+v;},p.id+'Pot');
  }
  const seen=new Set();
  for(const p of [...controls].sort((a,b)=>a.role.localeCompare(b.role))){
   const get=part(p.id);
   if(p.role==='tone'){
    if(seen.has(p.capacitorGroup))continue;
    seen.add(p.capacitorGroup);
    const shared=controls.filter(c=>c.capacitorGroup===p.capacitorGroup).length>1;
    const title=shared?'Shared tone cap':controlName(p)+' cap';
    field(ui,title,allowed.neckCap.map(x=>[x,+x*1000+' nF']),n=>get(n).capacitor,(n,v)=>{
     for(const c of n.controls)if(c.capacitorGroup===p.capacitorGroup)c.capacitor=v;
    },p.id+'Cap');
   }else{
    field(ui,controlName(p).replace('volume','bleed'),Object.entries(network),n=>get(n).bleed,(n,v)=>{get(n).bleed=v;},p.id+'Bleed');
   }
  }
  for(const p of i.pickups){
   const get=n=>n.pickups.find(a=>a.position===p.position);
   field(q('.sf-pickups'),label[p.position]+(p.type==='single'?' single coil':' humbucker'),pickupOptions(p.type,p.assumption).map(o=>[o.value,o.label]),n=>get(n).assumption,(n,v)=>{get(n).assumption=v;},p.position+'Pickup');
   const select=q('[data-field="'+p.position+'Pickup"]');
   values.push(n=>{
    const preset=pickupPresets[get(n).assumption];
    select.title=preset.label+' · '+preset.pickupR+' kΩ / '+preset.pickupL+' H / '+preset.pickupC+' pF';
   });
  }
  for(const [key,name,unit] of [['cableC','Cable',' pF'],['loadR','Amp input',' MΩ']])
   field(advanced,name,componentPresets[key].map(x=>[x,x+unit]),n=>n.load[key],(n,v)=>{n.load[key]=+v;},key);
 }
 function destinations(i){
  const kit=byId('forge-kit'),cta=q('[data-kit]');
  cta.hidden=kit.hidden;
  if(!kit.hidden)cta.href=kit.href;else cta.removeAttribute('href');
  q('[data-list]').hidden=!kit.hidden;
  q('[data-kit-note]').textContent=kit.hidden?'No exact kit for these settings. Check individual parts below.':'Confirm shaft length, physical fit and availability in Kit Builder.';
  const links=new Map();
  for(const c of i.controls){
   links.set('potentiometers&kohm='+c.pot,c.pot+' kΩ pots');
   if(c.role==='tone')links.set('capacitors&nf='+(+c.capacitor*1000),+c.capacitor*1000+' nF capacitors');
   else if(c.bleed!=='none')links.set('treble-bleeds&network='+c.bleed,network[c.bleed]+' bleed');
  }
  const target=q('.sf-parts div');target.replaceChildren();
  for(const [query,title] of links){
   const a=create('a',title+' ↗');a.href=partsURL(query);a.target='_blank';a.rel='noopener';target.append(a);
  }
  const lesson=q('[data-study]'),study=new URLSearchParams({study:i.wiring});
  const vol=i.controls.find(c=>c.id==='neckVolume'),tone=i.controls.find(c=>c.id==='neckTone');
  const copyBranch=matchingReference(i)==='les-paul'&&instrumentFamily(i)==='les-paul'&&vol&&tone&&!i.switching?.length;
  if(copyBranch){
   for(const [k,v] of Object.entries({source:'forge',volume:vol.position,tone:tone.position,pot:vol.pot,cap:tone.capacitor,bleed:vol.bleed}))study.set(k,v);
  }
  lesson.textContent=copyBranch?'Study neck wiring ↗':'Explore wiring ↗';
  lesson.title='Open a separate Les Paul neck example with a 500 kΩ tone pot and reference pickup.';
  lesson.href=deploymentPath('/luthier-hub/?'+study+'#tone-bench');
 }
 function sync(){
  const i=getInstrument(),circuit=getCircuit(),ref=matchingReference(i),family=instrumentFamily(i),dual=ref==='les-paul',lp=dual&&family==='les-paul';
  const signature=JSON.stringify([ref,i.layout,i.selector.family,i.pickups.map(p=>p.type==='humbucker'&&p.assumption==='single'?'legacy':p.type),i.controls.map(p=>[p.id,p.role,p.capacitorGroup]),dual?null:i.wiring]);
  if(identity!==signature){layout(i,dual);identity=signature;}
  const name=i.family==='custom'?'Custom':({sg:'SG',strat:'Strat',superstrat:'Superstrat',tele:'Tele'})[family]||referenceNames[ref]||instrumentFamilies[family];
  const selected=selections[i.selector.selection-1]||[];
  currentTitle=[name,label[i.wiring],selected.map(p=>label[p]).join(' + ')].filter(Boolean).join(' · ');
  q('.sf-title span').textContent=name;
  q('[data-summary]').textContent=[i.layout,i.controlLayout,i.selector.family.replace('-way-','-way ')].join(' / ');
  q('[data-specimen]').textContent=lp?'SV-017':'';
  q('[data-undo]').disabled=byId('forge-undo').disabled;
  q('[data-redo]').disabled=byId('forge-redo').disabled;
  positions.forEach((b,n)=>press(b,n+1===i.selector.selection));
  wiring.forEach(b=>press(b,b.dataset.wireType===i.wiring));
  picture(i,selected,lp);
  for(const knob of knobs){
   const c=i.controls.find(p=>p.id===knob.id);knob.read(c.position);
   knob.box.classList.toggle('sf-passive',!!selected.length&&!selected.some(p=>c.assignments.includes(p)));
  }
  for(const update of values)update(i);
  q('[data-explain]').textContent=!dual?label[i.wiring]+' wiring · '+(circuit.components.length?'See Circuit Lab for switch contacts.':'Description only. No supported diagram for this layout.'):{
   modern:'Tone connects to the volume input. Try a treble bleed with the volume rolled back.',
   '50s':'Tone connects to the volume output. Roll back the volume to explore how the controls interact.',
   '60s':'The tone pot connections swap. The modelled response matches Modern at the same values.'
  }[i.wiring];
  plot.update(circuit,currentTitle);
  destinations(i);
 }
 tab.hidden=false;
 return {sync};
}
