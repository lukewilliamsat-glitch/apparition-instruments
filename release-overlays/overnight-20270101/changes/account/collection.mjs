import {mountBenchRecord} from './bench-record.mjs?v=231';
import {studioPath,tuningKey} from '../workshop/vault-state.mjs?v=74a&cx=88';
import {mountPhoto} from './vault-photo.mjs?v=74a';
import {openBook,electronicModel,description,stage,pickupFor,pickupLabel,titleCase,openLink,facts,controlName,controlParts,cleanCircuit} from '../forge-pro/guitar-record.mjs?v=235';
import {editor,el,link} from '../forge-pro/guitar-editor.mjs?v=246';
import {instrumentFamily,instrumentCapabilities} from '../electronics/instrument/configuration.mjs?v=sf3';
import {pickupName} from '../electronics/response/assumptions.mjs?v=sf3';
import {pickupLayoutArtwork} from '../wiring-generator/components.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
import {deploymentPath} from '../deployment.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';

const version=r=>'V'+r.sequence+' · '+stage(r);
const pretty=p=>[p.instrument?.year,p.instrument?.manufacturer,p.instrument?.model].filter(Boolean).join(' ');
const date=raw=>Number.isFinite(Date.parse(raw))?new Date(raw).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'';
const projectLink=p=>link('Full project ↗','/circuit-forge/projects/?project='+encodeURIComponent(p.id));
function button(label,fn,cls){const b=el('button',label,cls);b.addEventListener('click',fn);return b;}
function art(i){
 const visual=el('div',null,'gc-art');
 if(!i||instrumentFamily(i)==='les-paul'){
  const img=el('img');img.alt='';img.src=deploymentPath('/visual/mastercraft/sv-017-1435cdc03c48e65d/lp.webp');
  visual.append(img,el('small','Les Paul reference'));
 }else{
  const svg=el('div');svg.innerHTML=pickupLayoutArtwork(i.pickups);
  const caption=el('div',null,'gc-pickup-labels');
  for(const pickup of i.pickups)caption.append(el('span',titleCase(pickup.position)));
  svg.append(caption);
  visual.append(svg,el('small','Pickup layout · '+i.layout));
 }
 return visual;
}
function preview(i){
 const wrap=el('div',null,'gc-preview'),visual=art(i),controls=el('div',null,'gc-controls');
 const selection=instrumentCapabilities(i).selected?.map(titleCase).join(' + ')||'Custom position';
 controls.id='guitar-settings';controls.hidden=true;
 controls.append(el('small',selection+' · '+i.selector.family.replaceAll('-',' ')));
 for(const c of i.controls){
  const row=el('div'),label=el('div');
  label.append(el('strong',controlName(c)),el('small',controlParts(c)));
  row.append(label,el('b',c.position+' / 10'));
  controls.append(row);
 }
 const toggle=button('Control settings',()=>{
  controls.hidden=!controls.hidden;visual.hidden=!controls.hidden;
  toggle.textContent=controls.hidden?'Control settings':'Back to preview';
  toggle.setAttribute('aria-expanded',String(!controls.hidden));
 });
 toggle.setAttribute('aria-controls',controls.id);toggle.setAttribute('aria-expanded','false');
 wrap.append(toggle,visual,controls);return wrap;
}
function photoTools(screen,owner,id){
 const release=mountPhoto(screen.querySelector('.gc-launch'),screen.querySelector('.gc-art'),owner,id);
 const panel=screen.querySelector('.rv-picture details');
 if(!panel)return release;
 const photo=button('Photo',()=>{
  const settings=screen.querySelector('.gc-preview [aria-expanded=true]');
  if(settings)settings.click();
  panel.open=true;
  panel.querySelector('summary').focus({preventScroll:true});
  panel.scrollIntoView({block:'nearest'});
 },'gc-photo');
 panel.id='guitar-photo-options';
 photo.setAttribute('aria-label','Manage guitar photo on this device');
 photo.setAttribute('aria-controls',panel.id);
 screen.querySelector('.gc-preview').append(photo);
 return ()=>{photo.remove();release();};
}
function openStudio(record,label='Open in Studio →'){
 const tuning=record.workspace.identity.tuning;
 const i=electronicModel(record.local);
 try{
  const href=studioPath(i,tuning);
  const group=el('div',null,'rv-open');
  group.append(link(label,href,'gc-primary'));
  if(tuning&&!tuningKey(tuning))group.append(el('small','Opens in Standard E. Your saved tuning stays unchanged.'));
  return group;
 }catch{return el('small','Use Signal Forge for this circuit.');}
}
function detailsFor(record){
 const i=electronicModel(record.local);
 const values=facts(record);
 values.set('Switch position',String(i.selector.selection));
 values.set('Shielding',i.shielding==='yes'?'Yes':'No');
 for(const p of i.pickups)values.set(titleCase(p.position)+' connection',p.modification.replaceAll('-',' '));
 for(const split of i.switching||[])values.set(titleCase(split.pickup)+' coil split',controlName({id:split.host})+' · '+titleCase(split.position));
 for(const [key,value] of identityFacts(record))values.set(key,value);
 return values;
}
function identityFacts(record){
 const {strings,scale_mm,scale_unit,handedness}=record.workspace.identity;
 const scale=scale_unit==='in'?Number((scale_mm/25.4).toFixed(3))+' in':scale_mm+' mm';
 return [['Scale',scale_mm?scale:null],['Strings',strings],['Handedness',handedness&&titleCase(handedness)]].filter(([,v])=>v!=null);
}
// Use only display-safe fields. Project identifiers, serials and private notes
// never become comparison cells, search terms or query parameters.
export function comparisonRows(a,b){
 const before=detailsFor(a),after=detailsFor(b);
 return Array.from(new Set([...before.keys(),...after.keys()]),key=>({
  key,before:before.get(key)??'—',after:after.get(key)??'—',changed:before.get(key)!==after.get(key)
 }));
}
export function earlierVersions(record){
 const {project,revision,rows}=record;
 return rows.filter(r=>r.project_id===project.id&&r.id!==revision.id&&Number.isInteger(r.sequence)&&r.sequence>0&&r.sequence<revision.sequence)
  .sort((a,b)=>b.sequence-a.sequence);
}
export function copyForPlan(record){
 const next=structuredClone(record);
 next.workspace.build=next.workspace.build.filter(b=>!b.fields.description?.startsWith('Guitar Studio · Bench tests')&&!b.fields.description?.startsWith('Guitar Studio · Guitar Doctor')&&!b.fields.description?.startsWith('Guitar Studio · Setup Lab'));
 return next;
}
function comparison(a,b){
 const grid=el('table'),head=el('thead'),row=el('tr'),body=el('tbody');
 for(const title of ['Setting',version(a.revision),version(b.revision)]){const th=el('th',title);th.scope='col';row.append(th);}
 head.append(row);
 const rows=comparisonRows(a,b);
 const changed=rows.filter(x=>x.changed).length;
 for(const item of rows){
  const tr=el('tr'),th=el('th',item.key);
  th.scope='row';tr.append(th,el('td',item.before),el('td',item.after));
  if(item.changed){tr.dataset.changed='true';th.append(el('small','Changed'));}
  body.append(tr);
 }
 grid.append(el('caption','Pickup models are estimates. Measured resistance appears beside the pickup name.'),head,body);
 const box=el('div',null,'rv-changes'),bar=el('div',null,'gc-compare-tools');
 const phrase=changed===0?'All listed settings match.':changed===1?'One setting differs.':changed+' settings differ.';
 const count=el('strong',phrase);count.setAttribute('role','status');bar.append(count);
 if(changed>0&&changed<rows.length){
  const toggle=button('Changes only',()=>filter(toggle.getAttribute('aria-pressed')!=='true'),'gc-filter');
  function filter(only){
   toggle.setAttribute('aria-pressed',String(only));
   for(const tr of body.rows)tr.hidden=only&&!tr.dataset.changed;
  }
  filter(true);bar.append(toggle);
 }
 box.append(bar,grid,openStudio(a,'Explore V'+a.revision.sequence+' in Studio ↗'));
 return box;
}
function addCompare(container,record,book){
 if(!book.compare)return;
 const earlier=earlierVersions(record);
 if(!earlier.length)return;
 const box=el('details',null,'gc-history'),control=el('label','Compare with'),selector=el('select'),result=el('div');
 const now=el('p',null,'rv-now');
 now.append(el('span','Current'),el('strong',version(record.revision)),el('time',date(record.revision.created_at)));
 const title=el('summary','Modification history');
 title.append(el('small',(earlier.length+1)+' revisions'));
 box.append(title,now,control);
 control.append(selector);container.append(box);
 const oldest=earlier.at(-1);
 for(const r of earlier){
  const o=el('option',[version(r),date(r.created_at)].filter(Boolean).join(' · '));
  o.value=r.id;selector.append(o);
 }
 const installed=earlier.find(r=>stage(r)==='Installed');
 if(stage(record.revision)==='Planned'&&installed)selector.value=installed.id;
 const quick=el('div',null,'gc-shortcuts');
 if(earlier.length>1){
  for(const [label,r] of [[oldest.sequence===1?'Original':'Earliest available',oldest],['Previous',earlier[0]]]){
   const choose=button(label+' · V'+r.sequence,()=>{if(selector.value!==r.id){selector.value=r.id;compare();}});
   choose.value=r.id;quick.append(choose);
  }
  box.append(quick);
 }
 box.append(result);
 let last=0;
 async function compare(){
  if(!box.isConnected)return;
  const run=++last;
  const live=()=>run===last&&box.isConnected;
  for(const b of quick.children)b.setAttribute('aria-pressed',String(b.value===selector.value));
  result.replaceChildren(el('p','Loading the earlier revision…','gc-loading'));
  result.setAttribute('aria-busy','true');
  try{
   const previous=await book.read(record.project,{rows:earlier,id:selector.value});
   if(live())result.replaceChildren(comparison(previous,record));
  }catch{
   if(live()){
    const notice=el('p','Could not compare that revision.');notice.setAttribute('role','status');
    result.replaceChildren(notice,button('Try comparison again',compare),projectLink(record.project));
   }
  }finally{if(live())result.removeAttribute('aria-busy');}
 }
 selector.addEventListener('change',compare);
 box.addEventListener('toggle',()=>{if(box.open&&!result.childNodes.length)compare();});
}
function openInForge(record){
 const a=link('Open in Signal Forge →',openLink(record),'gc-primary');
 a.addEventListener('click',event=>{
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;
  const p=record.project;
  // Carry the opaque project and version for an explicit return save only.
  try{sessionStorage.setItem('apparition.forge-pro.editor',JSON.stringify({project_id:p.id,owner_id:p.owner_id,version:p.version,revision:version(record.revision),local:cleanCircuit(record.local)}));}catch{}
 });
 return a;
}
function card(record,book,edit){
 const {project:p,revision:r,workspace:w}=record,i=electronicModel(record.local);
 const group=el('article',null,'gc-card'),spec=el('div',null,'gc-spec'),face=el('div',null,'gc-face');
 const heading=el('header'),status=el('div',null,'gc-status');
 status.dataset.wiring=stage(r);
 status.append(el('span',version(r)),el('time',date(r.created_at)));
 heading.append(status,el('h4',p.title),el('p',pretty(p)||description(i).split(' · ')[0]));
 const identity=el('ul',null,'gc-identity');
 for(const [name,value] of [['Tuning',w.identity.tuning],...identityFacts(record)]){
  if(!value)continue;
  const field=el('li');field.append(el('small',name),el('strong',value));identity.append(field);
 }
 if(identity.childNodes.length)heading.append(identity);
 const controls=el('dl'),summary=el('div',null,'gc-wiring');
 const tones=i.controls.filter(c=>c.role==='tone').sort((a,b)=>b.id.localeCompare(a.id));
 const parts=[...new Set(tones.map(controlParts))];
 const caps=parts.length>1?tones.map(c=>titleCase(c.assignments[0])+' '+controlParts(c)).join(' / '):parts[0]||'No tone control';
 summary.append(el('span',description(i)),el('small',caps));
 for(const pickup of i.pickups){
  const row=pickupFor(w,pickup.position),details=el('dd'),model=pickupLabel(row);
  const resistance=row?.fields.measured_dcr_ohm;
  details.append(el('strong',model||'Pickup unspecified'));
  if(resistance)details.append(el('span',resistance/1000+' kΩ measured','gc-dcr'));
  details.append(el('small','Model · '+pickupName(pickup.assumption)));
  controls.append(el('dt',titleCase(pickup.position)),details);
 }
 const actions=el('div',null,'gc-actions');
 actions.append(button('Edit details',()=>edit(record)),button('Plan a copy',()=>edit(record,true)),projectLink(p));
 const launch=el('div',null,'gc-launch'),guide=openLink(record,true);
 const forge=openInForge(record);forge.classList.remove('gc-primary');
 launch.append(openStudio(record),forge);
 if(guide)launch.append(link('Guided build',guide));
 face.append(preview(i),launch);spec.append(summary,controls,actions);
 group.append(heading,face,spec);return group;
}
export function matchesGuitar(project,term){
 const normal=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase();
 const label=normal(project.title+' '+pretty(project));
 return normal(term).trim().split(/\s+/).every(word=>label.includes(word));
}
export function mountCollection(root,auth,owner){
 let book,active=true,screen,epoch=0,dialog,releasePhoto,releaseBench;
 const closed=()=>!active||!root.isConnected;
 function release(){
  releasePhoto?.();releasePhoto=null;
  releaseBench?.();releaseBench=null;
 }
 function close(){
  active=false;epoch++;release();book?.close();
  if(dialog?.open){dialog.replaceChildren();dialog.close();}
  root.replaceChildren();
 }
 function saved(project){if(!closed())load(project.id);}
 function edit(record,copy=false){
  if(closed()||dialog?.open)return;
  dialog=editor({book,record:copy?copyForPlan(record):record,copy,after:saved});
 }
 async function load(activeId){
  if(closed())return;
  const opening=++epoch;
  const stale=()=>closed()||epoch!==opening;
  release();root.textContent='Opening your collection…';
  try{
   if(!book){
    const next=await openBook(auth,owner);
    if(stale()){next.close();return;}
    book=next;
   }
   const projects=await book.list();if(stale())return;
   const head=el('div',null,'gc-title'),title=el('h3','Guitar Vault');
   title.append(el('span',String(projects.length).padStart(2,'0')));
   const add=el('div',null,'rv-add');
   add.append(link('Start in Studio ↗','/workshop/studio/'),link('Guitar projects ↗','/lab/projects/'),button('+ Add guitar',()=>edit(),'gc-primary'));
   head.append(title,add);
   root.replaceChildren(head);
   if(!projects.length){
    const empty=el('div',null,'gc-empty'),about=el('div');
    about.append(el('span','Start your collection'),el('h4','Your first guitar.'),el('p','Record the pickups and wiring you have now. Save a new revision when you make a change to see exactly what’s different.'),link('Start in Signal Forge →','/circuit-forge/'));
    empty.append(about,art());root.append(empty);return;
   }
   const stage=el('div',null,'gc-grid'),list=el('div',null,'gc-list'),nav=el('div',null,'gc-picker');
   screen=el('div',null,'gc-detail');
   const chooser=el('select',null,'gc-switch');chooser.setAttribute('aria-label','Choose a guitar');
   chooser.addEventListener('change',()=>show(projects.find(p=>p.id===chooser.value)));
   const menu=el('div',null,'gc-menu');
   if(projects.length>1)nav.append(chooser);
   nav.append(list);menu.append(nav);menu.setAttribute('role','group');menu.setAttribute('aria-label','My guitars');
   stage.append(menu,screen);root.append(stage);
   async function show(project){
    if(closed()||!stage.isConnected||!project)return;
    const current=++epoch;chooser.value=project.id;
    for(const b of list.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.project===project.id));
    release();screen.textContent='Opening guitar…';screen.setAttribute('aria-busy','true');
    try{
     const record=await book.read(project);
     if(closed()||epoch!==current)return;
     screen.replaceChildren(card(record,book,edit));
     try{releasePhoto=photoTools(screen,owner,project.id);}
     catch{/* A missing local photo must not prevent access to the account record. */}
     try{releaseBench=mountBenchRecord(screen,record,{history:book.compare});}
     catch{screen.append(el('p','The bench record could not be displayed. Your guitar details are unchanged.'));}
     if(record.workspace?.build?.some(b=>b.fields?.description?.startsWith('Guitar Studio · Guitar Doctor'))){
      const target=el('div');
      screen.append(target);
      import('./repair-history.mjs?v=82a').then(({mountRepairHistory})=>{
       if(!closed()&&epoch===current&&target.isConnected)mountRepairHistory(target,record);
      }).catch(()=>{if(target.isConnected)target.textContent='Repair history could not open. Reload to try again.'});
     }
     if(record.workspace?.build?.some(b=>b.fields?.description?.startsWith('Guitar Studio · Setup Lab'))){
      const target=el('div');
      screen.append(target);
      import('./setup-history.mjs?v=83a&cx=88').then(({mountSetupHistory})=>{
       if(!closed()&&epoch===current&&target.isConnected)mountSetupHistory(target,record,electronicModel(record.local));
      }).catch(()=>{if(target.isConnected)target.textContent='Setup history could not open. Reload to try again.'});
     }
     addCompare(screen,record,book);
    }catch{
     if(closed()||epoch!==current)return;
     release();screen.replaceChildren(el('p','This revision could not be opened here. Your existing records are unchanged.'),projectLink(project),button('Refresh',()=>load(project.id)));
    }finally{if(!closed()&&epoch===current)screen.removeAttribute('aria-busy');}
   }
   const choices=[];
   for(const [n,p] of projects.entries()){
    const number=String(n+1).padStart(2,'0');
    const option=el('option',number+' / '+p.title);
    option.value=p.id;chooser.append(option);
    const b=button('',()=>show(p));b.dataset.project=p.id;
    const label=el('span');label.append(el('strong',p.title),el('small',pretty(p)||'Revision '+p.version));
    b.append(el('span',number),label);list.append(b);choices.push({p,b,option});
   }
   if(projects.length>4){
    const search=el('input');search.type='search';search.placeholder='Find a guitar';search.setAttribute('aria-label','Find a guitar by name, maker, model or year');
    const count=el('small',null,'gc-match');count.setAttribute('role','status');
    const reset=button('Clear',()=>{search.value='';filter();search.focus();});
    const bar=el('div',null,'gc-search');bar.append(search,reset,count);menu.prepend(bar);
    const placeholder=el('option','Select a match');placeholder.value='';placeholder.disabled=true;
    function filter(){
     const current=choices.find(({b})=>b.getAttribute('aria-pressed')==='true');
     const matches=choices.filter(({p,b})=>{
      b.hidden=!matchesGuitar(p,search.value);
      return !b.hidden;
     });
     reset.hidden=!search.value;
     count.textContent=reset.hidden?'':matches.length?matches.length+' of '+choices.length+' guitars':'No matching guitars.';
     chooser.replaceChildren(placeholder,...matches.map(c=>c.option));
     chooser.disabled=!matches.length;
     chooser.value=current&&matches.includes(current)?current.p.id:'';
    }
    search.addEventListener('input',filter);reset.hidden=true;
   }
   await show(projects.find(p=>p.id===activeId)||projects[0]);
  }catch{
   if(!stale())root.replaceChildren(el('h3','My guitars'),el('p','Cloud projects are unavailable right now. You can still save designs in this browser using Signal Forge.'),button('Try again',()=>load()),link('Signal Forge →','/circuit-forge/'));
  }
 }
 load();return close;
}
