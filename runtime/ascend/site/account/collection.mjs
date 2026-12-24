import {openBook,electronicModel,description,stage,pickupFor,pickupLabel,titleCase,openLink,facts,controlName,controlParts,cleanCircuit} from '../forge-pro/guitar-record.mjs?v=sf3';
import {editor,el,link} from '../forge-pro/guitar-editor.mjs?v=sf3';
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
function comparison(a,b){
 const grid=el('table'),head=el('thead'),row=el('tr'),body=el('tbody');
 for(const title of ['Setting',version(a.revision),version(b.revision)]){const th=el('th',title);th.scope='col';row.append(th);}
 head.append(row);
 const before=facts(a),after=facts(b);
 for(const key of new Set([...before.keys(),...after.keys()])){
  const tr=el('tr'),th=el('th',key);
  th.scope='row';tr.append(th,el('td',before.get(key)||'—'),el('td',after.get(key)||'—'));
  if(before.get(key)!==after.get(key)){tr.dataset.changed='true';th.append(el('small','Changed'));}
  body.append(tr);
 }
 grid.append(el('caption','Pickup models show assumed DC resistance. Measured readings appear with the pickup name.'),head,body);
 return grid;
}
function addCompare(container,record,book){
 const earlier=record.rows.filter(r=>r.id!==record.revision.id);
 if(!book.compare||!earlier.length)return;
 const box=el('details'),control=el('label','Compare the current circuit with'),selector=el('select'),result=el('div');
 box.append(el('summary','Compare revisions · '+record.rows.length),control,result);
 control.append(selector);container.append(box);
 for(const r of earlier){
  const o=el('option',version(r)+' · '+date(r.created_at));o.value=r.id;selector.append(o);
 }
 const installed=earlier.find(r=>stage(r)==='Installed');
 if(stage(record.revision)==='Planned'&&installed)selector.value=installed.id;
 let last=0;
 async function compare(){
  const run=++last;
  result.textContent='Loading the earlier revision…';
  try{
   const previous=await book.read(record.project,{rows:record.rows,id:selector.value});
   if(run===last)result.replaceChildren(comparison(previous,record));
  }catch{if(run===last)result.textContent='This version cannot be compared automatically. Open the full project to view its recorded details.';}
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
 status.append(el('span',version(r)),el('time',date(r.created_at)));
 heading.append(status,el('h4',p.title),el('p',[pretty(p),w.identity.tuning].filter(Boolean).join(' · ')||'Signal Forge project'));
 const controls=el('dl'),summary=el('div',null,'gc-wiring');
 const tones=i.controls.filter(c=>c.role==='tone').sort((a,b)=>b.id.localeCompare(a.id));
 const parts=[...new Set(tones.map(controlParts))];
 const caps=parts.length>1?tones.map(c=>titleCase(c.assignments[0])+' '+controlParts(c)).join(' / '):parts[0]||'No tone control';
 summary.append(el('span',description(i)),el('small',caps));
 for(const pickup of i.pickups){
  const row=pickupFor(w,pickup.position),details=el('dd'),model=pickupLabel(row);
  const resistance=row?.fields.measured_dcr_ohm;
  details.append(el('strong',model||'Pickup unspecified'),el('small',[resistance?resistance/1000+' kΩ measured':'','Model · '+pickupName(pickup.assumption)].filter(Boolean).join(' / ')));
  controls.append(el('dt',titleCase(pickup.position)),details);
 }
 const actions=el('div',null,'gc-actions');
 actions.append(button('Edit details',()=>edit(record)),button('Plan a copy',()=>edit(record,true)),projectLink(p));
 const launch=el('div',null,'gc-launch'),guide=openLink(record,true);
 launch.append(openInForge(record));
 if(guide)launch.append(link('Guided build',guide));
 face.append(preview(i),launch);spec.append(heading,summary,controls,actions);
 group.append(face,spec);return group;
}
export function mountCollection(root,auth,owner){
 let book,active=true,screen,epoch=0,dialog;
 const closed=()=>!active||!root.isConnected;
 function close(){
  active=false;epoch++;book?.close();
  if(dialog?.open){dialog.replaceChildren();dialog.close();}
  root.replaceChildren();
 }
 function saved(project){if(!closed())load(project.id);}
 function edit(record,copy=false){dialog=editor({book,record,copy,after:saved});}
 async function load(activeId){
  root.textContent='Opening your collection…';
  try{
   if(!book)book=await openBook(auth,owner);
   if(closed()){book.close();return;}
   const projects=await book.list();if(closed())return;
   const head=el('div',null,'gc-title'),title=el('h3','My guitars');
   title.append(el('span',String(projects.length).padStart(2,'0')));
   head.append(title,button('+ Add guitar',()=>edit(),'gc-primary'));
   root.replaceChildren(head);
   if(!projects.length){
    const empty=el('div',null,'gc-empty'),about=el('div');
    about.append(el('span','Start your collection'),el('h4','Your first guitar.'),el('p','Record your pickups and wiring, plan a change, then compare the two versions. You can also save a design straight from Signal Forge.'),link('Start in Signal Forge →','/circuit-forge/'));
    empty.append(about,art());root.append(empty);return;
   }
   const stage=el('div',null,'gc-grid'),list=el('div',null,'gc-list');
   screen=el('div',null,'gc-detail');
   const chooser=el('select',null,'gc-switch');chooser.setAttribute('aria-label','Choose a guitar');
   chooser.addEventListener('change',()=>show(projects.find(p=>p.id===chooser.value)));
   if(projects.length>1)stage.append(chooser);
   stage.append(list,screen);root.append(stage);
   async function show(project){
    const current=++epoch;chooser.value=project.id;
    for(const b of list.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.project===project.id));
    screen.textContent='Opening guitar…';
    try{
     const record=await book.read(project);
     if(closed()||epoch!==current)return;
     screen.replaceChildren(card(record,book,edit));addCompare(screen,record,book);
    }catch{
     if(closed()||epoch!==current)return;
     screen.replaceChildren(el('p','This revision could not be opened here. Your existing records are unchanged.'),projectLink(project),button('Refresh',()=>load(project.id)));
    }
   }
   if(projects.length>4){
    const search=el('input');search.type='search';search.placeholder='Find a guitar';search.setAttribute('aria-label','Find a guitar');
    const empty=el('p','No matching guitars.');empty.hidden=true;list.append(search,empty);
    search.addEventListener('input',()=>{
     const buttons=[...list.querySelectorAll('button')];
     for(const b of buttons)b.hidden=!b.textContent.toLowerCase().includes(search.value.trim().toLowerCase());
     empty.hidden=buttons.some(b=>!b.hidden);
    });
   }
   for(const [n,p] of projects.entries()){
    const option=el('option',String(n+1).padStart(2,'0')+' / '+p.title);
    option.value=p.id;chooser.append(option);
    const b=button('',()=>show(p));b.dataset.project=p.id;
    const label=el('span');label.append(el('strong',p.title),el('small',pretty(p)||'Revision '+p.version));
    b.append(el('span',String(n+1).padStart(2,'0')),label);list.append(b);
   }
   await show(projects.find(p=>p.id===activeId)||projects[0]);
  }catch{
   if(!closed())root.replaceChildren(el('h3','My guitars'),el('p','Cloud projects are unavailable right now. You can still save designs in this browser using Signal Forge.'),button('Try again',()=>load()),link('Signal Forge →','/circuit-forge/'));
  }
 }
 load();return close;
}
