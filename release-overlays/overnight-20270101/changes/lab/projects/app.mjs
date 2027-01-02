import {description} from '../harness/spec.mjs';
import {$,esc,select,input,num,btn,uid,tell,actions,device,fail,download,printPage} from '../ui.mjs';
import {validBook,tasks} from '../service-model.mjs';
import {starter,stages,packs,version,readFile,merge,append,bounds,names,compare,retune} from './model.mjs';
import {store,choose,active,table} from '../connect.mjs';
import {decode} from '../../circuit-forge/iv/model.mjs';
import {layouts} from '../aftercare/model.mjs';
import {labels} from '../../workshop/tunings.mjs';
import {section,cloud} from './cloud.mjs';
const studioKey='apparition.studio.projects.v1';
const studioMenu=()=>{
 const rows=JSON.parse(localStorage.getItem(studioKey)||'[]');
 return Array.isArray(rows)?rows.filter(r=>typeof r?.name==='string'&&typeof r.id==='string').slice(0,8):[]
};
const root=$('#lab'),incoming=decode(location.hash)?location.hash:null;
const day=h=>new Date(h.time).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'});
const title=h=>esc(h.label)+' · '+stages[h.stage];
const menu=(list,fn)=>Object.fromEntries(list.map(r=>[r.id,fn(r)]));
function open(){
 const book=store();let id=active(book.data)?.id||book.data[0]?.id,dirty=false;
 const current=()=>book.data.find(p=>p.id===id);
 const remote=cloud(book,current,paint);
 let studioRaw;
 let available=[],guitars=[];
 const services=()=>{try{return device('service',[],validBook).data}catch{return []}};
 const warn=()=>!dirty||confirm('Discard your unrecorded settings?');
 root.addEventListener('input',e=>{if(e.target.closest('form[data-do=record]'))dirty=true});
 window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
 function paint(next=id){
  dirty=false;remote.forget();id=next;
  const rows=book.data,p=current();
  choose(p?.id);
  guitars=services();
  try{available=studioMenu();studioRaw=localStorage.getItem(studioKey)}catch{available=[]}
  root.innerHTML=`<div class="workbench"><aside class="stack">
   <section class="box"><span class="stamp">On this device · ${rows.length} / 24</span>
    <h2>My guitars</h2>
    ${rows.length?select('project','Open project',menu(rows,r=>r.name),p?.id):'<p>Start with a name and a layout. Check the example dimensions and pickup assumptions against your guitar.</p>'}
    <details ${p?'':'open'}><summary>New project</summary>
    <form class="stack" data-do="create">${input('name','Guitar name')+select('family','Layout',layouts,'other')+select('tuning','Tuning',labels,'standard')}<button class="primary">Create project</button></form></details>
    <details><summary>Start from an existing guitar</summary>
     ${available.length?`<form data-do="fromStudio">${select('studio','Saved Studio setup',menu(available,r=>r.name))}<button>Copy Studio project</button></form>`:'<p>No saved Studio projects on this device.</p>'}
     <p>Copy a supported guitar’s layout and electrical settings. Check the reference dimensions afterwards.</p>
     <div class="actions">${btn('vault','Copy from account collection')}<a href="/workshop/studio/">Open Studio →</a></div></details>
    <details><summary>Import a project file</summary><label>Local JSON · opens as a new copy<input id="reopen" type="file" accept=".json,application/json"></label></details>
    <p class="subtle">These records are visible to anyone using this browser profile, even after sign-out. Keep backups private.</p></section>
    ${section}</aside>
    <div class="stack">${p?workspace(p):empty()}</div></div>`;
  if(p)difference()
 }
 function empty(){return `<section class="box folio"><span class="stamp">01 · 02 · 03</span><h2>One guitar, from idea to installation</h2>
 <svg viewBox="0 0 685 204" role="img" aria-label="Two pickups, a selector and two potentiometers linked by wiring"><g fill="none" stroke="#cdab74" stroke-width="2">
 ${[34,186].map(x=>`<g transform="translate(${x} 20)"><rect width="110" height="158" rx="16" fill="#161a18"/><rect x="11" y="11" width="39" height="136" rx="16"/><rect x="60" y="11" width="39" height="136" rx="16"/>${Array.from({length:6},(_,i)=>`<circle cx="30" cy="${28+i*20}" r="5" fill="#b58f5c"/><circle cx="80" cy="${28+i*20}" r="5"/>`).join('')}</g>`).join('')}
 <path d="M144 94h20v100h172V94h60M296 70h64v10h36M466 94h88v-40h18M554 94v58h18" stroke="#94ded1"/>
 <path d="M396 59h70v70h-70zM404 120l48-49"/><circle cx="452" cy="71" r="6" fill="#cdab74"/>
 ${[54,152].map(y=>`<circle cx="610" cy="${y}" r="38"/><circle cx="610" cy="${y}" r="28"/><path d="M610 ${y}l14-25"/>`).join('')}</g></svg>
 <div class="trio">${[['Record','Start with the guitar as it is today.'],['Compare','Try a change and save a separate version.'],['Fit','Plan parts and record the work in your service book.']].map(([a,b])=>`<div><h3>${a}</h3><p>${b}</p></div>`).join('')}</div></section>`}
 function workspace(p){
  const latest=p.history[0],v=latest.config,n=p.history.length;
  const g=guitars.find(x=>x.id===p.service);
  const destinations=[['/lab/response/','Response lab','Model pickups, cable and load'],['/lab/signal/'+v.rig,'Signal Forge','Edit the two circuit branches'],['/listening-room/'+v.rig,'Listening Room','Hear the current A/B study'],['/workshop/studio/?guitar='+({lp:'les-paul',st:'strat',te:'tele',pr:'prs'}[v.family]||'')+'&t='+v.tuning,'Guitar Studio','Start from this layout and tuning'],['/lab/layout/','Fretboard','Draw the neck and compare tension'],['/lab/audio/','Audio lab','Measure your recordings'],['/lab/harness/',v.harness?'Resume harness':'Full harness','Plan both pickups and hardware'],['/lab/build/','Parts plan','Check controls and fit'],['/lab/aftercare/?job=harness&layout='+v.family,'Installation','Open a clean harness checklist']];
  const compareMenu=menu(p.history,h=>'V'+(n-p.history.indexOf(h))+' · '+h.label);
  return `<section class="box folio"><div class="line"><span class="stamp">Latest · V${n} · ${stages[latest.stage]}</span>${btn('export','Export project')}</div>
  <h2>${esc(p.name)}</h2><p>${esc(layouts[v.family])} · ${esc(labels[v.tuning])} · ${v.frets} frets · ${v.bass===v.treble?v.bass:v.bass+' / '+v.treble}″ · ${esc(v.set)}</p>
  ${v.harness?`<p class="mint">Harness · ${esc(description(v.harness))}</p><small>The harness follows the latest A/B values. Recheck fit and listings after a change. Switching to active pickups detaches the passive plan from the new version.</small>`:''}
  ${incoming?`<div class="note"><p>A pickup comparison is ready. Adding it keeps this guitar’s earlier versions.</p>${btn('accept','Save incoming A/B study',p.id,'primary')}</div>`:''}
  <div class="tools-grid">${destinations.map(([href,label,note])=>`<a href="${esc(href)}"><b>${label} ↗</b><small>${note}</small></a>`).join('')}</div>
  ${v.studio?'<div class="actions rule">'+btn('studio','Open attached Studio wiring','','primary')+'</div>':''}
  <p class="subtle">A/B is a separate circuit comparison. Attached Studio wiring opens with the current tuning and a single-scale string set where supported. Original setups stay unchanged.</p>
  <details><summary>Attach a newer Studio setup</summary>${available.length?`<form data-do="attach">${select('studio','Studio project',menu(available,r=>r.name))}<p>Use the latest Studio wiring and neck/bridge comparison in a new project version.</p><button>Attach setup</button></form>`:'<p>Save a setup in Guitar Studio first.</p>'}</details></section>
  <section class="box"><div class="line"><h2>Timeline</h2><small>${n} / 30 versions</small></div>
  <details><summary>Record a new version</summary>
  <form data-do="record" class="stack">${input('label','What changed?','','required maxlength="85"')+select('stage','Stage',stages,'plan')}
   <div class="fields">${select('tuning','Tuning',labels,v.tuning)+select('set','Strings',packs,v.set)+Object.entries(bounds).map(([k,[min,max]])=>num(k,names[k],v[k],min,max,['frets','neutral'].includes(k)?1:.001)).join('')}</div>
   <label>Notes<textarea name="notes" rows="3" maxlength="480"></textarea></label><button class="primary">Record version</button></form></details>
  ${n>1?`<div class="pair rule">${select('before','Compare from',compareMenu,p.history[1].id)+select('after','To',compareMenu,latest.id)}</div><div id="changes"></div>`:''}
  <div class="ledger rule">${p.history.map((h,i)=>`<article class="row"><small>V${n-i} · ${day(h)}</small><h3>${title(h)}</h3>${h.notes?`<p class="notes">${esc(h.notes)}</p>`:''}
  <div class="actions"><a href="/lab/signal/${esc(h.config.rig)}">Circuit →</a><a href="/listening-room/${esc(h.config.rig)}">Listen →</a>${i?btn('restore','Use as new version',h.id):''}</div></article>`).join('')}</div></section>
  <section class="box"><h2>Service visits</h2>
  ${g?g.events.slice(0,8).map(e=>`<p>${esc(e.date)} · ${esc(tasks[e.kind])} · ${esc(e.notes)}</p>`).join('')||'<p>No visits yet.</p>':'<p>Link an existing service book on this device. Service notes stay separate from project files and project sync.</p>'}
  <div class="actions">${g?btn('visits','Open linked guitar',g.id):'<a href="/lab/service/">Service book →</a>'}</div>
  <form data-do="rename" class="stack rule">${input('name','Project name',p.name)+select('service','Service book on this device',{'':'No link',...menu(guitars,r=>r.name)},g?.id||'')}<div class="actions"><button>Update details</button>${btn('print','Print timeline')+btn('remove','Delete local project',p.id)}</div></form></section>`
 }
 function difference(){
  if(!$('#changes'))return;
  const p=current(),find=k=>p.history.find(h=>h.id===$('[name='+k+']').value);
  const a=find('before'),b=find('after'),rows=compare(a.config,b.config);
  $('#changes').innerHTML=(rows.length?table(['Setting','From','To'],rows,'Configuration changes'):'<p>Same settings. Check the timeline for notes or stage changes.</p>')+
   `<div class="actions"><a href="/lab/signal/${esc(a.config.rig)}">Earlier study</a><a href="/lab/signal/${esc(b.config.rig)}">Later study</a></div>`
 }
 function add(name,config,notes,service=''){
  if(!name?.trim())throw Error('Give this project a name.');
  const p={name:name.trim().slice(0,90),id:uid(),history:[version(config,'Starting setup','trial',notes)],service};
  book.save(merge(book.data,p));paint(p.id);tell('Project created on this device.')
 }
 function record(rev){
  book.save(append(book.data,id,rev));paint();tell('Version recorded on this device.')
 }
 async function fromStudio(d,attach){
  const selected=id;
  const {projectStore,revision}=await import('../../workshop/studio/project-model.mjs');
  const {studioRig}=await import('./bridge.mjs');
  if(selected!==id||localStorage.getItem(studioKey)!==studioRaw)throw Error('Selection changed. Reload and choose a setup.');
  const row=projectStore().list().find(r=>r.id===d.studio);
  if(!row)throw Error('Refresh the Studio list.');
  let cfg;
  try{cfg=studioRig(revision(row).setup,attach?current().history[0].config:starter('other','standard'))}
  catch{throw Error('This setup cannot be reduced to a neck/bridge pair. Check the original in Studio.')}
  const msg='Copied Studio layout and neck/bridge branches. Confirm scale, strings and neutral fret before use.';
  if(attach)record(version(cfg,'Studio update','plan',msg));
  else add(row.name,cfg,msg)
 }
 root.addEventListener('change',async e=>{
  const el=e.target;
  if(el.name==='project'){
   if(!warn()){el.value=id;return}
   paint(el.value)
  }
  if(['before','after'].includes(el.name))difference();
  if(el.id==='reopen'&&el.files[0]){
   try{
    const file=el.files[0];if(file.size>400000)throw Error('Use a file under 400 kB.');
    const p=readFile(await file.text());if(!el.isConnected||!warn())return;
    if(!confirm('Open a new local copy of '+p.name+' without a service link?'))return;
    const copy={...p,id:uid(),service:'',name:(p.name+' · copy').slice(0,90)};
    book.save(merge(book.data,copy));paint(copy.id);tell('A separate local copy was created.')
   }catch{tell('Could not import the file. Check its format and available space.')}finally{el.value=''}
  }
 });
 for(const action of ['click','submit'])root.addEventListener(action,e=>{
  const key=(action==='submit'?e.target:e.target.closest('button[data-do]'))?.dataset?.do;
  if(key&&['create','vault','fromStudio','attach','accept','restore','rename','remove','receive','combine'].includes(key)&&!warn()){e.preventDefault();e.stopImmediatePropagation()}
 },true);
 actions(root,{
  ...remote.handlers,
  create(d){add(d.name,starter(d.family,d.tuning),'Reference values only. Measure your guitar and record a new version.')},
  fromStudio(d){return fromStudio(d,false)},attach(d){return fromStudio(d,true)},
  async studio(){const {studioLink}=await import('./bridge.mjs');location.assign(studioLink(current().history[0].config))},
  async vault(){const {vault}=await import('./bridge.mjs');const result=await vault();if(result&&warn())add(result.name,result.config,result.notes)},
  record(d){
   const c=retune(current().history[0].config,d.tuning);
   record(version({...c,set:d.set,...Object.fromEntries(Object.keys(bounds).map(k=>[k,+d[k]]))},d.label,d.stage,d.notes))
  },
  accept(){
   const pair=decode(incoming);
   const next=version({...current().history[0].config,rig:incoming,tuning:pair.tuning},'Signal Forge study','plan');
   book.save(append(book.data,id,next));location.replace(location.pathname)
  },
  restore(key){
   const h=current().history.find(x=>x.id===key);
   if(confirm('Add these settings as a new version? The history stays intact.'))record(version(h.config,'Revisit · '+h.label.slice(0,70),'trial',h.notes))
  },
  rename(d){
   if(!d.name.trim())throw Error('Give this project a name.');
   book.save(merge(book.data,{...current(),name:d.name.trim(),service:d.service}));paint();tell('Project details updated.')
  },
  visits(key){sessionStorage.setItem('apparition.lab.open.service',key);location.assign('/lab/service/')},
  export(){download('Apparition-project.json',JSON.stringify({format:'apparition-project-1',project:{...current(),service:''}}))},
  print(){const p=current();printPage(p.name,p.history.map(h=>`<section><h2>${title(h)}</h2><p>${day(h)} · ${esc(labels[h.config.tuning])}</p><p>${esc(h.notes)}</p></section>`).join(''))},
  remove(key){if(confirm('Delete this local project and all its versions? This cannot be undone.')){book.save(book.data.filter(p=>p.id!==key));paint(book.data[0]?.id||'')}}
 });
 paint()
}
try{open()}catch(e){fail(e)}
