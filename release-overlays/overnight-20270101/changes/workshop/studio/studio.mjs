import {shareTool} from './share.mjs?v=233';
import {toForge} from './journey.mjs?v=231';
import {mountProjects} from './projects.mjs?v=235';
import {adviser,showProduct} from './adviser.mjs?v=76a&cx=88';
import {newRows} from './adviser-model.mjs?v=76a&cx=88';
import {buildSheet} from './sheet.mjs?v=76a&cx=88';
import {rigQuery,stringProfile,families,stains,tunings,bleeds,capLabels,nameOf,familyOf,positions,sounding,fresh,adjust,stateURL,receive} from './state.mjs?v=77a&cx=88';
import {silhouette} from './silhouettes.mjs?v=214';
import {inspector} from './inspect.mjs?v=78a&cx=88';
import {mountModel} from './models.mjs?v=78a&cx=88';
import {pickupOptions,componentPresets} from '../../electronics/response/assumptions.mjs?v=sf3';
import {mountTone} from './tone.mjs?v=247';
import {mountPlan} from './plan.mjs?v=76a&cx=88';
import {mountGuide} from './guide.mjs?v=210';
import {accountSave} from './account-save.mjs?v=245';
import {mountGallery} from './gallery.mjs?v=211';
import {mountVault} from '../vault.mjs?v=246';

const root=document.querySelector('#rs74');
const el=id=>root.querySelector('#rs-'+id);
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n};
function button(text,listener){const b=node('button',text);b.type='button';b.addEventListener('click',listener);return b}
function pressed(b,v){b.setAttribute('aria-pressed',String(v))}
function message(s){el('message').textContent=s}
function notify(s=''){el('notice').hidden=!s;el('notice').textContent=s}
let changeUndo,openMod,projects,original=null,projectID='',projectName='',pendingRestore;
let product=new URLSearchParams(location.search).get('part');
let i,tuning,stain,strings,teleBody,undo,pan='voice',shareEvent=0;
const saved=new Map(),last=new Map();
const snapshot=()=>({instrument:i,tuning,stain,...(familyOf(i)==='tele'&&teleBody==='classic'?{teleBody}:{}),...(strings?{strings}:{})});
const clearShare=shareTool(root,snapshot);
let sourceFragment=location.hash;
function remember(){const f=familyOf(i),k=f+'-'+i.layout;saved.set(k,{...snapshot(),pan});last.set(f,i.layout)}
function accept(state){i=state.instrument;tuning=state.tuning;stain=state.stain;strings=state.strings;teleBody=state.teleBody}
function fromURL(){
 try{accept(receive(location));notify()}
 catch{accept(receive());notify('That setup could not be opened here. A standard PRS-style guitar is shown. Your saved guitars are unchanged.')}
}
fromURL();
function choose(f,layout){
 if(!Object.hasOwn(families,f))return;
 if(f===familyOf(i)&&(!layout||layout===i.layout))return;
 leaveProject();remember();
 const l=layout||last.get(f)||Object.keys(families[f].layouts)[0];
 const state=saved.get(f+'-'+l);
 const body=f!=='tele'?{}:familyOf(i)==='tele'?{teleBody}:state?{}:{teleBody:'classic'};
 accept({...state,...(!state?{instrument:fresh(f,l),tuning,stain:f===familyOf(i)?stain:families[f].colour}:{}),...body});
 pan=state?.pan||'voice';undo=null;notify();render(true);
}
for(const [key,f] of Object.entries(families)){
 const b=button(f.name,()=>choose(key));b.dataset.guitar=key;
 b.insertAdjacentHTML('afterbegin',silhouette(key));el('family').append(b);
}
for(const [id,name] of Object.entries(stains)){
 const b=button('',()=>{stain=id;draw();invalidate();projects?.refresh();syncLab();tuner?.sync()});
 b.dataset.stain=id;b.setAttribute('aria-label',name);b.title=name;
 el('swatches').append(b);
}
function setPanel(key){
 pan=key;
 for(const b of el('tabs').children)pressed(b,b.dataset.panel===pan);
 el('voice').hidden=pan!=='voice';el('controls').hidden=pan!=='controls';
}
for(const b of el('tabs').children)b.addEventListener('click',()=>setPanel(b.dataset.panel));
function select(label,key,options,value){
 const field=node('label',null,'rs-field'),input=node('select');
 input.dataset.setting=key;
 for(const [v,txt] of Object.entries(options))input.append(new Option(txt,v));
 input.value=String(value);
 field.append(node('span',label),input);return field;
}
function dial(c){
 const field=node('label',null,'rs-dial'),input=node('input'),n=node('output',String(c.position));
 input.dataset.setting='dial:'+c.id;input.type='range';input.min=0;input.max=10;input.step=.1;input.value=c.position;
 input.setAttribute('aria-label',pretty(c.id)+' setting');
 n.setAttribute('aria-hidden','true');field.append(input,n);return field;
}
const pretty=id=>nameOf(id.replace(/[A-Z]/g,letter=>' '+letter.toLowerCase()));
const pairs=items=>Object.fromEntries(items.map(n=>[n,n+' kΩ']));
function group(...items){const g=node('div',null,'rs-row');g.append(...items);return g}
function inputs(){
 const f=familyOf(i),layouts=Object.keys(families[f].layouts);
 const list=el('voice'),controls=el('controls');
 const selectLayout=select('Layout','layout',Object.fromEntries(layouts.map(k=>[k,k])),i.layout);
 if(layouts.length===1)selectLayout.lastChild.disabled=true;
 list.replaceChildren(group(selectLayout,select('Tuning','tuning',tunings,tuning)));
 const selector=node('div',null,'rs-selector');
 selector.setAttribute('role','group');selector.setAttribute('aria-label','Pickup selector');
 const combos=positions(i);
 combos.forEach((p,n)=>{
  const label=p.length===1?nameOf(p[0]):i.pickups.length===2?'Both':p.map(v=>v[0].toUpperCase()).join(' + ');
  const b=button(label,()=>change('select',n+1));b.dataset.position=n+1;
  b.title=p.map(nameOf).join(' + ');if(p.length===2&&i.pickups.length===3)b.setAttribute('aria-label',b.title);
  selector.prepend(b);
 });
 list.append(node('div','Pickup selector','rs-caption'),selector);
 for(const p of i.pickups){
  const label=nameOf(p.position)+(p.type==='humbucker'?' humbucker':' single coil');
  const field=select(label,'pickup:'+p.position,Object.fromEntries(pickupOptions(p.type,p.assumption).map(x=>[x.value,x.label])),p.assumption);
  field.dataset.voice=p.position;list.append(field);
 }
 if(f==='prs'){
  if(i.pickups.some(p=>p.coilAccess==='two-conductor'))list.append(node('p','A split needs access to both coil junctions.','rs-small'));
  else list.append(select('Tone push/pull','split',{off:'Standard pot',down:'Installed · full coils',up:'Pulled · split both'},i.switching?.[0].position||'off'));
 }
 if(f==='les-paul')list.append(select('Wiring','wiring',{'modern':'Modern','50s':'1950s','60s':'1960s'},i.wiring));
 if(f!=='prs'&&i.switching?.length)list.append(node('p','Imported push/pulls retained. Edit those switches in Signal Forge.','rs-small'));
 controls.replaceChildren();
 const used=new Set();
 const sorted=[...i.controls].sort((a,b)=>a.id.replace('Tone','Z').replace('Volume','A').localeCompare(b.id.replace('Tone','Z').replace('Volume','A'),'en'));
 const order=['neckVolume','neckTone','bridgeVolume','bridgeTone'];
 if(i.controlLayout==='2V2T')sorted.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
 else sorted.sort((a,b)=>Number(a.role==='tone')-Number(b.role==='tone')||Number(a.id==='middleTone')-Number(b.id==='middleTone'));
 for(const c of sorted){
  const g=node('div',null,'rs-pot'),pot=select(pretty(c.id),'pot:'+c.id,pairs(componentPresets[c.role+'Pot']),c.pot);
  const property=c.role==='volume'?select('Treble bleed','bleed:'+c.id,bleeds,c.bleed):used.has(c.capacitorGroup)?node('span','Shared capacitor','rs-small'):select(i.controlLayout==='1V2T'?'Shared cap':'Capacitor','cap:'+c.id,capLabels,c.capacitor);
  if(c.role==='tone')used.add(c.capacitorGroup);
  g.append(group(pot,property),dial(c));controls.append(g);
 }
 if(i.layout==='SSS'&&i.controlLayout==='1V2T')controls.append(node('p','On this layout the bridge bypasses the tone controls.','rs-small'));
 const targets=i.pickups.map(p=>{
  const b=button('',()=>{
   const n=positions(i).findIndex(combo=>combo.length===1&&combo[0]===p.position);
   if(n>=0)change('select',n+1);
  });
  b.dataset.pickupTarget=p.position;
  b.setAttribute('aria-label','Select '+p.position+' pickup');return b;
 });
 el('targets').replaceChildren(...targets);
 setPanel(pan);
}
const showInstrument=mountModel(el('art'),el('targets'),inspector(el('zoom'),el('inspect')));
const gallery=mountGallery(root);
for(const b of el('tele-body').querySelectorAll('button'))b.addEventListener('click',()=>{
 teleBody=b.dataset.body==='classic'?'classic':undefined;draw();invalidate();projects?.refresh();syncLab();tuner?.sync();
});
function draw(){
 const f=familyOf(i),active=sounding(i);
 el('tele-body').hidden=f!=='tele';
 for(const b of el('tele-body').querySelectorAll('button'))pressed(b,b.dataset.body===(teleBody||'figured'));
 gallery(f,i.layout);
 showInstrument(i,stain,teleBody);
 el('board').href='/workshop/fretboard/?t='+tuning+'&guitar='+f+rigQuery(snapshot());
 const context=root.querySelector('.rs-context');
 context.querySelector('b').textContent=[families[f].name+' '+i.layout,tunings[tuning],stains[stain],strings?strings.gauges.at(-1)+'–'+strings.gauges[0]:null].filter(Boolean).join(' · ');
 context.querySelectorAll('a')[1].href=el('forge').href=toForge(snapshot());
 context.querySelectorAll('a')[2].href=el('board').href;
 el('type').textContent=families[f].name+' style';
 el('spec').textContent=i.layout+' · '+i.controlLayout+' · '+(positions(i).length)+'-way';
 el('colour').textContent=stains[stain];
 for(const b of el('swatches').children)pressed(b,b.dataset.stain===stain);
 for(const b of el('family').children)pressed(b,b.dataset.guitar===f);
 for(const b of el('targets').children)pressed(b,active.includes(b.dataset.pickupTarget));
 for(const b of el('voice').querySelectorAll('[data-position]'))pressed(b,Number(b.dataset.position)===i.selector.selection);
 for(const label of el('voice').querySelectorAll('[data-voice]'))label.classList.toggle('rs-active',active.includes(label.dataset.voice));
 const summary=active.map(nameOf).join(' + ')+' · '+tunings[tuning]+(i.switching?.some(s=>s.position==='up')?' · Split':'');
 if(el('selection').textContent!==summary)el('selection').textContent=summary;
}
function invalidate(){
 clearShare();
 if(changeUndo&&i!==changeUndo.after){changeUndo=null;el('change')?.remove()}
 shareEvent++;el('manual').hidden=true;message('');
 if(undo)el('reset').textContent='Undo reset';
 else el('reset').textContent='Reset guitar';
}
function change(key,value){
 const old=familyOf(i);
 try{
  if(key==='layout'){choose(old,value);el('voice').querySelector('[data-setting=layout]').focus({preventScroll:true});return}
  if(key==='tuning'){if(!Object.hasOwn(tunings,value))throw Error();tuning=value}
  else i=adjust(i,key,value);
 }catch{
  inputs();draw();message('That setting is unavailable for this wiring. The last valid setup is still selected.');return;
 }
 undo=null;render(false,key.startsWith('dial:'));
}
let wait;
function sync(){
 clearTimeout(wait);
 for(const [k,part] of Object.entries(modules)){
  try{part.update(i,tuning)}catch{errorPanel(k)}
 }
 connect();
}
function render(rebuild=false,sliding=false){
 invalidate();if(rebuild)inputs();draw();
 if(sliding){clearTimeout(wait);wait=setTimeout(sync,65)}
 else sync();
}
for(const k of ['voice','controls']){
 el(k).addEventListener('change',e=>{const input=e.target;if(input.dataset.setting)change(input.dataset.setting,input.value)});
 el(k).addEventListener('input',e=>{
  const input=e.target;if(input.type!=='range')return;
  input.nextElementSibling.textContent=input.value;change(input.dataset.setting,input.value);
 });
}
el('reset').addEventListener('click',()=>{
 if(undo){accept(undo);undo=null;render(true);message('Previous settings restored.');return}
 undo=snapshot();const f=familyOf(i);i=fresh(f,i.layout);stain=families[f].colour;teleBody=f==='tele'?'classic':undefined;tuning='standard';strings=undefined;
 render(true);message('Reset this layout to its starting values. Your saved guitars are unchanged.');
});
el('link').addEventListener('click',async()=>{
 const eventId=++shareEvent,url=location.origin+stateURL(snapshot());
 try{await navigator.clipboard.writeText(url);if(eventId===shareEvent)message('Setup link copied. Includes circuit, finish, tuning and any applied string settings.')}
 catch{if(eventId!==shareEvent)return;el('manual').hidden=false;const input=el('manual').querySelector('input');input.value=url;input.select()}
});
function errorPanel(id){
 const host=document.getElementById(id);host.replaceChildren(node('p','This tool could not display that setup. Try a standard layout or open Signal Forge.'));
}
const modules={};
function start(id,mount){try{modules[id]=mount(document.getElementById(id),i,tuning)}catch{errorPanel(id)}}
inputs();draw();
start('tone-lab',mountTone);start('build-plan',mountPlan);start('vault',mountVault);start('build-steps',mountGuide);
import {studioTabs} from './tabs.mjs?v=231';
window.addEventListener('hashchange',()=>{
 // Returning to the first tab via Back must not erase edits or detach the project.
 if(location.hash===sourceFragment)return;
 if(location.hash.startsWith('#rs1.')||location.hash.startsWith('#bench1/')){
  sourceFragment=location.hash;leaveProject();fromURL();undo=null;pan='voice';render(true);
  requestAnimationFrame(()=>el('family').scrollIntoView({block:'start'}));
 }
});
// Keep the before/after trial independent of the physical setup until Apply.
const planHost=document.getElementById('build-plan');
function lookAt(n){
 n.dispatchEvent(new Event('studio:reveal',{bubbles:true}));
 n.focus({preventScroll:true});n.scrollIntoView({block:'start',behavior:'instant'});
}
function applyMod(next,summary){
 undo=null;
 const before=i,previous=original,priorPicks=modules['build-plan']?.parts.snapshot();
 original??=snapshot();
 i=next;
 render(true);
 modules['tone-lab']?.asWired();
 el('change')?.remove();
 changeUndo={before,after:next};
 const note=node('div');note.id='rs-change';note.tabIndex=-1;
 const status=node('span','Applied · '+summary);
 status.setAttribute('role','status');
 const back=button('Undo mod',()=>{
  if(i!==next||changeUndo?.after!==i)return;
  if(!projectID)original=previous;pendingRestore=priorPicks;i=before;render(true);
  const target=planHost.querySelector('.rp-head');
  if(target){target.tabIndex=-1;lookAt(target)}
  message('Your previous circuit is back.');
 });
 note.append(status,back);
 planHost.prepend(note);
 lookAt(note);
}
let ticket=0;
const mod=el('mod');
mod.disabled=false;
mod.addEventListener('click',()=>preview());
async function preview(preset){
 const start=i;
 const n=++ticket;mod.setAttribute('aria-busy','true');
 try{
  if(!openMod){
   const {setupMod}=await import('./mods.mjs?v=79a&cx=88');
   if(n!==ticket)return;
   openMod=setupMod(document.getElementById('rm-trial'),snapshot,applyMod,()=>modules['tone-lab']?.stop());
  }
  if(n===ticket&&start===i)openMod(preset);
 }catch{notify('The comparison could not open. You can still try changes under Pots & caps.')}
 finally{if(n===ticket)mod.removeAttribute('aria-busy')}
}
const savedNotice=accountSave(root,modules.vault,state=>{
 leaveProject();remember();accept(state);undo=null;pan='voice';notify();render(true);
 lookAt(document.getElementById('design'));
 message('Reopened your previous device setup.');
});

// The original remains fixed through subsequent edits, including a second mod.
const guide=modules['build-steps'],plan=modules['build-plan'];
// Keep the meter optional. A network or decoder failure must leave Studio usable.
let meter,sourceRevision,doctor;
const vault=modules.vault;
vault?.connect(()=>{
 const setup=snapshot();
 return {setup,project:projectID,guide:guide?.printInfo(),observations:meter?.observations(),
  parts:plan?.parts.snapshot(),context:projectID&&sourceRevision?.localId===projectID?sourceRevision:null};
},(context,project)=>{
 savedNotice(project);
 if(projectID&&project?.owner_id&&Number.isSafeInteger(project.version)&&context?.localId===projectID){
  sourceRevision={localId:projectID,owner_id:project.owner_id,project_id:project.id,version:project.version};
 }
});
const benchHost=document.getElementById('bench-tests');
const doctorHost=document.getElementById('guitar-doctor');
const setupHost=document.getElementById('setup-lab');
const tunerHost=document.getElementById('guitar-tuner');
let lab,tuner,requestTune=null,requestTrouble=false;
setupHost.addEventListener('studio:strings',()=>tuner?.sync());
setupHost.addEventListener('click',e=>{
 const anchor=e.target.closest('#sl-tune,#sl-tune-pitch');
 if(!anchor||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 requestTune=anchor.id==='sl-tune-pitch';
 if(tuner){tuner.useB(requestTune);requestTune=null}
});
// Mount a tool on its first visit and retain its local state across tabs.
// Preserve the active guitar when one on-demand request fails.
// Browsers cache failed module imports. Retry only the requested entry.
const attempts=new Map();
function again(host,label,load,alternative){
 const help=host.querySelector('.rs-tool-retry')?' If this continues, save your guitar and reload Studio.':'';
 const msg=node('p','Could not open '+label+'. '+alternative+help);
 msg.setAttribute('role','status');
 const retry=button('Retry '+label,()=>{host.setAttribute('aria-busy','true');retry.disabled=true;msg.textContent='Opening '+label+'…';load()});
 retry.className='rs-tool-retry';
 host.removeAttribute('aria-busy');host.replaceChildren(msg,retry);
}
function loadPart(route){
 const attempt=attempts.get(route)||0;
 attempts.set(route,attempt+1);
 return import(attempt?route+'&retry='+attempt:route);
}
let tuningModule,doctorModule,setupModule;
root.addEventListener('studio:active',({detail:id})=>{
 // Only Setup and the tuner's intonation workflow consume the string lab.
 if(id==='setup-lab'||id==='guitar-tuner')loadSetup();
 if(id==='guitar-tuner')loadTuner();
 if(id==='guitar-doctor')loadDoctor();
});
function loadTuner(){tuningModule??=loadPart('./tuner.mjs?v=245').then(({mountTuner})=>{
 tunerHost.removeAttribute('aria-busy');
 tuner=mountTuner(tunerHost,()=>lab,()=>familyOf(i),snapshot);
 tuner.sync();
 if(requestTune!==null){tuner.useB(requestTune);requestTune=null}
 alignLab();
}).catch(()=>{tuningModule=null;again(tunerHost,'tuner',loadTuner,'Your setup is unchanged.');});}
function syncLab(){
 try{lab?.sync();tuner?.sync()}catch{setupHost.textContent='Setup Lab could not display this guitar. The other Studio tools are still available.'}
}
function alignLab(){
 if(location.hash==='#guitar-tuner')requestAnimationFrame(()=>{
  if(location.hash==='#guitar-tuner'&&!tunerHost.contains(document.activeElement))tunerHost.scrollIntoView({block:'start',behavior:'instant'});
 });
 if(location.hash==='#setup-lab')requestAnimationFrame(()=>{
  if(location.hash==='#setup-lab'&&!setupHost.contains(document.activeElement))setupHost.scrollIntoView({block:'start'});
 });
}
doctorHost.addEventListener('click',event=>{
 if(!event.target.closest('.sl-doctor-link')||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
 setupHost.dispatchEvent(new Event('studio:reveal',{bubbles:true}));
 if(lab)lab.trouble();else requestTrouble=true;
});
function loadSetup(){setupModule??=loadPart('./setup-lab.mjs?v=248').then(({mountSetupLab})=>{
 setupHost.removeAttribute('aria-busy');
 lab=mountSetupLab(setupHost,{
  applyStrings:b=>{
   const next=stringProfile(b,b.tuning);
   strings=next;tuning=b.tuning;undo=null;render(true);
   tuner?.useB(false);
  },
  current:()=>({setup:snapshot(),project:projectID,
   context:projectID&&sourceRevision?.localId===projectID?sourceRevision:null}),
  revised:(source,project)=>{
   if(source&&source===sourceRevision&&source.localId===projectID&&project?.id===source.project_id&&
    project.owner_id===source.owner_id&&project.version>source.version)sourceRevision={...source,version:project.version};
  }
 });
 syncLab();if(requestTrouble)lab.trouble();alignLab();
}).catch(()=>{setupModule=null;again(setupHost,'Setup Lab',loadSetup,'Your setup is unchanged.');});}
function refreshDoctor(){
 try{doctor?.sync()}catch{doctorHost.textContent='Guitar Doctor could not check this setup. Your other Studio tools are still available.'}
}
function alignDoctor(){
 alignLab();
 if(location.hash==='#guitar-doctor')requestAnimationFrame(()=>{
  if(location.hash==='#guitar-doctor'&&!doctorHost.contains(document.activeElement))doctorHost.scrollIntoView({block:'start'});
 });
}
function loadDoctor(){doctorModule??=loadPart('./doctor.mjs?v=210').then(({mountDoctor})=>{
 doctorHost.removeAttribute('aria-busy');
 doctor=mountDoctor(doctorHost,{
  current:()=>({setup:snapshot(),project:projectID,meter,plan:plan?.read(),
   context:projectID&&sourceRevision?.localId===projectID?sourceRevision:null}),
  revised:(source,project)=>{
   if(source&&source===sourceRevision&&source.localId===projectID&&project?.id===source.project_id&&
    project.owner_id===source.owner_id&&project.version>source.version)sourceRevision={...source,version:project.version};
  }
 });
 refreshDoctor();alignDoctor();
}).catch(()=>{doctorModule=null;again(doctorHost,'Guitar Doctor',loadDoctor,'You can still open the wiring checklist.');});}
function loadMeter(){return loadPart('./meter.mjs?v=210').then(({mountMeter})=>{
 benchHost.removeAttribute('aria-busy');
 meter=mountMeter(benchHost,guide,planHost,refreshDoctor);
 if(vault){
  const buttonSave=button('Save bench to Vault',()=>{
   const target=document.getElementById('vault');lookAt(target);
   if(!el('keep').hidden)vault.start(true);
  });
  buttonSave.id='bt-vault';
  benchHost.querySelector('.bt-foot')?.before(buttonSave);
 }
 meter.sync(i,projectID);alignDoctor();
 if(location.hash==='#bench-tests')requestAnimationFrame(()=>benchHost.scrollIntoView({block:'start'}));
}).catch(()=>{again(benchHost,'Bench tests',loadMeter,'You can still open the wiring checklist.');});}
loadMeter();
const originalButton=root.querySelector('#wa-base'),baseline=root.querySelector('#wa-baseline');
function leaveProject(){
 projects?.detach();
 original=null;projectID='';projectName='';pendingRestore={};
 plan?.parts.clearFit();
}
function selectProject(id,name,base){
 projectID=id||'';projectName=name||'';original=base||null;
}
function openMatches(slug){
 if(!plan)return;
 const ok=plan.parts.pick(slug);
 const list=planHost.querySelector('.rp-shop');
 list.open=true;
 lookAt([...list.querySelectorAll('[data-product]')].find(b=>b.dataset.product===slug)||list.querySelector('summary'));
 if(!ok)notify('No remaining match. Check the parts you own and the shaft filter.');
}
function connect(){
 if(pendingRestore&&plan){plan.parts.restore(pendingRestore);pendingRestore=null}
 guide?.context({before:original?.instrument,project:projectID});
 meter?.sync(i,projectID);refreshDoctor();syncLab();
 if(originalButton){
  originalButton.hidden=!!original||!plan?.read();
  baseline.hidden=!original;
  baseline.textContent=original?(projectID?'Comparing with the saved original.':'Comparing with your original. Save a project to keep both setups.'):'';
  if(original&&!projectID)baseline.append(button('Clear comparison',()=>{original=null;connect()}));
 }
 const actions=planHost.querySelector('.wg-delta .wg-actions');
 if(actions&&plan){
  actions.querySelector('.wa-only')?.remove();
  const indices=newRows(guide?.delta(),plan.read()?.rows);
  if(indices.length){
   const b=button('Keep existing parts',()=>{
    if(!plan.parts.needed(indices))return;
    const field=planHost.querySelector('.rp-shop summary');
    lookAt(field);
   });
   b.className='wa-only';b.title='Tick everything except the new parts as already owned';actions.append(b);
  }
 }
 if(product)showProduct(el('product'),product,i,preview,openMatches);
 projects?.refresh();
}
originalButton?.addEventListener('click',()=>{original=snapshot();connect()});
el('product').addEventListener('click',e=>{if(e.target.closest('[aria-label="Dismiss product"]'))product=null},true);
if(plan){
 try{
  projects=mountProjects(el('projects'),{
   snapshot,original:()=>original,parts:()=>plan.parts.snapshot(),
   compare:setup=>{
    const tone=modules['tone-lab'];
    if(!tone)throw Error('Tone Explorer is unavailable. Reload Studio and try again.');
    tone.pinSaved(setup.instrument);
    lookAt(document.getElementById('tone-lab'));
   },
   reopen:({setup,original:base,parts,id,name})=>{
    remember();selectProject(id,name,base);accept(setup);undo=null;pan='voice';
    plan.parts.clearFit();pendingRestore=parts||{};notify();render(true);
    modules['tone-lab']?.asWired();lookAt(document.getElementById('design'));
    message('Opened '+name+'.');
   },
   activate:({id,name,original:base})=>{selectProject(id,name,base);connect()},
   forget:id=>{
    guide?.forget(id);
    if(meter)meter.forget(id);
    else if(/^[a-f0-9]{16}$/.test(id))try{localStorage.removeItem('apparition.studio.bench-tests.v1.'+id)}catch{}
   }
  });
 }catch{el('projects').textContent='Project storage is unavailable. You can still print your build plan.'}
 planHost.addEventListener('studio-parts',()=>projects?.refresh());
 window.addEventListener('beforeprint',()=>buildSheet(planHost,snapshot(),projectName,guide?.printInfo()));
 window.addEventListener('afterprint',()=>planHost.querySelector('.wa-paper').replaceChildren());
}
const findMod=adviser(document.getElementById('wa-finder'),{
 get:()=>i,trial:preview,go:action=>{
  const target=action==='split'?document.querySelector('#tone-lab .t74-split select'):planHost.querySelector('.rp-head');
  if(target){if(!target.matches('select'))target.tabIndex=-1;lookAt(target)}
 }
});
el('advice').disabled=false;
el('advice').addEventListener('click',()=>{modules['tone-lab']?.stop();findMod()});
sync();
if(location.hash==='#resume-build'){
 const showList=()=>{
  const section=document.getElementById('rs-projects');
  if(section)section.dispatchEvent(new Event('studio:reveal',{bubbles:true}));
  if(section)section.scrollIntoView({block:'start'});
  const status=document.getElementById('rj-status');
  if(status)status.textContent='Open your saved copy from My projects.';
 };
 const initial=JSON.stringify(snapshot());
 let touched=false;
 const stop=()=>{touched=true};
 root.addEventListener('input',stop,true);root.addEventListener('click',stop,true);
 import('./bench-transfer.mjs?v=81a&cx=88').then(({takeResume})=>{
  const transfer=takeResume();
  if(touched||location.hash!=='#resume-build'||initial!==JSON.stringify(snapshot()))return;
  if(!transfer||!projects?.resume(transfer.localId)){showList();return}
  sourceRevision=transfer;
  history.replaceState(history.state,'',location.pathname+location.search+'#bench-tests');
  benchHost.dispatchEvent(new Event('studio:reveal',{bubbles:true}));
  requestAnimationFrame(()=>{if(!touched&&location.hash==='#bench-tests')benchHost.scrollIntoView({block:'start'})});
 }).catch(()=>{if(!touched)showList()}).finally(()=>{
  root.removeEventListener('input',stop,true);root.removeEventListener('click',stop,true);
 });
}


studioTabs(root,id=>{
 if(id==='tone-lab')modules['tone-lab']?.stop();
 if(id==='guitar-tuner')tuner?.leave();
},()=>guide?.open());
