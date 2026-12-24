import {starters,startingProject,electronicModel,description,pickupFor,stage,composeRecord,titleCase,openBook,confirmed,cleanCircuit} from './guitar-record.mjs?v=sf3';
import {pickupName} from '../electronics/response/assumptions.mjs?v=sf3';
import {deploymentPath} from '../deployment.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';
export function el(tag,text,cls){
 const node=document.createElement(tag);
 if(text!=null)node.textContent=text;
 if(cls)node.className=cls;
 if(tag==='button')node.type='button';
 return node;
}
export function link(text,href,cls=''){
 const a=el('a',text,cls);a.href=deploymentPath(href);
 return a;
}
function field(form,name,label,value='',options={}){
 const wrap=el('label',label,options.full?'gr-full':null);
 const n=el(options.choices?'select':options.long?'textarea':'input');
 n.name=name;n.autocomplete='off';
 if(options.choices)for(const [k,v] of Object.entries(options.choices)){
  const o=el('option',v);o.value=k;n.append(o);
 }
 if(options.number){n.type='number';[n.min,n.max,n.step]=options.number;}
 else if(!options.choices)n.maxLength=options.max||200;
 if(options.required)n.required=true;
 if(options.hint)n.placeholder=options.hint;
 n.value=value??'';
 wrap.append(n);form.append(wrap);return n;
}
function dialog(title){
 const modal=el('dialog');modal.id='guitar-editor';modal.setAttribute('aria-labelledby','gr-title');
 const head=el('div',null,'gr-head'),heading=el('h2',title),close=el('button','Close ×');
 heading.id='gr-title';close.autofocus=true;
 head.append(heading,close);
 const body=el('div',null,'gr-body');
 modal.append(head,body);document.body.append(modal);
 close.addEventListener('click',()=>modal.close());
 modal.addEventListener('cancel',e=>{if(close.disabled)e.preventDefault();});
 modal.addEventListener('close',()=>modal.remove());
 modal.showModal();
 return {modal,body,close};
}
// A shared save form keeps account edits and changes from the Forge editor on
// the same owner-scoped revision path. No background save or local draft.
export function editor({book,record,copy=false,after,box=dialog(copy?'Plan a copy':record?'Edit guitar':'Add a guitar'),incoming,projects,context}){
 const {modal,body,close}=box;
 const form=el('form'),panel=el('div',null,'gr-fields'),feedback=el('p'),actions=el('div',null,'gr-footer');
 form.method='dialog';feedback.setAttribute('role','alert');
 const save=el('button','Save guitar','gr-action');save.type='submit';
 let which,starter,selection=record,working=0;
 if(incoming&&projects.length){
  const choices={'':'New guitar'};
  for(const project of projects)choices[project.id]=project.title+' · v'+project.version;
  const linked=projects.find(p=>p.id===context?.project_id&&p.owner_id===context?.owner_id);
  const stale=linked&&linked.version!==context.version;
  if(stale){
   delete choices[linked.id];
   form.append(el('p','This guitar has changed since it was opened. Save a new guitar or reopen the latest version from your account.','gr-caution'));
  }
  which=field(form,'destination','Save to',stale?'':linked?.id||'',{choices});
 }
 if(!incoming&&!record){
  starter=field(form,'starter','Starting circuit','les-paul',{choices:starters});
  form.append(el('small','Choose a reference now. You can customise the wiring and pickup models in Signal Forge.'));
 }
 const summary=el('div',null,'gr-summary'),pickupRows=el('div',null,'gr-pickups');
 const ids=new Map();
 const current=()=>incoming||record?.local||startingProject(starter.value);
 function redrawPickups(){
  const i=electronicModel(current());
  const previous=Object.fromEntries(new FormData(form));
  summary.replaceChildren(el('span','Signal Forge circuit'),el('strong',description(i)));
  pickupRows.replaceChildren();
  for(const p of i.pickups){
   const name=p.position,dcr=name+'DCR',c=pickupFor(selection?.workspace||{components:[]},name);
   const row=el('div',null,'gr-pair'),text=c?.fields.manufacturer?' · '+c.fields.manufacturer:'';
   field(row,name,titleCase(name)+' pickup'+text,previous[name]??c?.fields.model,{hint:'Make and model'});
   field(row,dcr,'DCR · kΩ',previous[dcr]??(c?.fields.measured_dcr_ohm?c.fields.measured_dcr_ohm/1000:''),{number:[0.000001,100000,'any'],hint:'Optional'});
   row.append(el('small','Modelled in Forge · '+pickupName(p.assumption),'gr-full'));pickupRows.append(row);
  }
 }
 function render(){
  const info=selection?.snapshot.metadata.instrument||{},identity=selection?.workspace.identity||{};
  panel.replaceChildren();pickupRows.replaceChildren();
  const title=selection?.project.title||'';
  field(panel,'title','Guitar name',copy?(title+' copy').slice(0,120):title,{max:120,required:true,hint:'e.g. Midnight'});
  field(panel,'state','This wiring is',!incoming&&!copy&&stage(selection?.revision)==='Installed'?'installed':'planned',{choices:{planned:'Planned',installed:'Installed'}});
  field(panel,'maker','Manufacturer',info.manufacturer,{hint:'e.g. Epiphone'});
  field(panel,'model','Model',info.model,{hint:'e.g. Les Paul Standard'});
  field(panel,'year','Year',info.year,{number:[1800,2200,1]});
  field(panel,'tuning','Tuning',identity.tuning,{max:300,hint:'e.g. Drop C'});
  panel.append(el('h3','Pickups','gr-full'),pickupRows);
  redrawPickups();
  const notes=el('details',null,'gr-full');notes.append(el('summary','Serial number & notes'));
  field(notes,'serial','Serial number',copy?'':info.serial);
  field(notes,'notes','Instrument notes',info.notes,{max:4000,long:true});
  panel.append(notes);
  save.textContent=selection&&!copy?'Save new revision':copy?'Save copy':'Save guitar';
 }
 async function change(){
  const run=++working;
  panel.replaceChildren();feedback.textContent='';summary.textContent='Opening guitar…';save.disabled=true;
  try{
   const next=which?.value?await book.read(projects.find(p=>p.id===which.value)):record;
   if(!modal.open||run!==working)return;
   selection=next;render();save.disabled=false;
  }catch(error){if(run===working){summary.textContent='';feedback.textContent=error.message;}}
 }
 which?.addEventListener('change',change);
 starter?.addEventListener('change',redrawPickups);
 actions.append(el('small','Saved privately in your account. Measured resistance is recorded separately from the electrical model.'),save);
 form.append(summary,panel,feedback,actions);
 body.replaceChildren(form);change();
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(save.disabled)return;
  const values=Object.fromEntries(new FormData(form));
  save.disabled=close.disabled=true;
  for(const input of form.elements)input.disabled=true;
  feedback.textContent='Saving…';
  try{
   const payload=composeRecord({values,source:selection,local:current(),ids});
   const project=await book.save(payload,copy?null:selection?.project);
   if(!modal.open)return;
   const go=link('Open my collection ↗','/account/','gr-action');
   go.target='_blank';go.rel='noopener noreferrer';
   body.replaceChildren(el('h3',project.title),el('p','Saved to your account · revision '+project.version+'. You can keep editing this circuit.'),go);
   after?.(project);
   if(!incoming)modal.close();else close.focus();
  }catch(error){feedback.textContent=error.message;feedback.scrollIntoView({block:'nearest'});}
  finally{close.disabled=false;for(const input of form.elements)input.disabled=false;}
 });
 return modal;
}
export async function saveFromForge(local,context,onSave){
 if(document.getElementById('guitar-editor'))return;
 const box=dialog('Save to my guitars'),{body,modal}=box;
 let book,owner,subscription;
 modal.addEventListener('close',()=>{book?.close();subscription?.unsubscribe();});
 const one=cleanCircuit(local);
 async function ready(){
  body.replaceChildren(el('p','Checking your account…'));
  try{
   const {customerAuth:auth}=await import('../account/client.mjs?build=afbac1358e782b588d222960eebb03f170a026bb');
   if(!modal.open)return;
   if(!subscription)subscription=auth.onAuthStateChange((event,session)=>{
    if(owner&&(event==='SIGNED_OUT'||session?.user?.id!==owner)){body.replaceChildren();book?.close();modal.close();}
   }).data.subscription;
   const {data,error}=await auth.getUser();
   if(!modal.open)return;
   if(error||!confirmed(data?.user)){
    const account=link('Sign in or create an account ↗','/account/','gr-action');account.target='_blank';account.rel='noopener noreferrer';
    const retry=el('button','I’ve signed in');retry.addEventListener('click',ready);
    body.replaceChildren(el('p','Sign in in a new tab, then come back here to save this circuit. Your design stays open.'),account,retry);return;
   }
   owner=data.user.id;
   book=await openBook(auth,owner);
   if(!modal.open){book.close();return;}
   const projects=await book.list();
   if(modal.open)editor({book,box,projects,context,incoming:one,after:onSave});
  }catch(error){if(modal.open)body.replaceChildren(el('p',error.message));}
 }
 await ready();
}
