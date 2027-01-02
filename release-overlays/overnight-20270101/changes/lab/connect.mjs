import {device,esc,select,tell,btn} from './ui.mjs';
import {valid,append,version} from './projects/model.mjs';
import {decode} from '../circuit-forge/iv/model.mjs';
const current='apparition.work.current.1';
export const store=()=>device('projects',[],valid);
export function choose(id){try{if(id)sessionStorage.setItem(current,id);else sessionStorage.removeItem(current)}catch{}}
export function active(rows){try{return rows.find(r=>r.id===sessionStorage.getItem(current))}catch{return null}}
export function connect(){
 const host=document.querySelector('#project-strip');
 let storage;
 try{storage=store()}catch{host.innerHTML='<p class="note">Projects unavailable. Other tools still work without storage.</p>';return {}}
 const rows=storage.data,p=active(rows);
 const last=p?.history[0],config=last?.config;
 const name=p?esc(p.name):'No project selected';
 host.innerHTML=`<section class="project-bar"><div><small>Workshop · on this device</small><br><b>${name}</b>
 ${p?`<small> · V${p.history.length} · ${esc(last.label)}</small>`:''}</div><div class="actions">
 ${rows.length?select('switchProject','Use project',{'':'Independent study',...Object.fromEntries(rows.map(r=>[r.id,r.name]))},p?.id||''):''}
 <a class="textlink" href="/lab/projects/">${p?'Open timeline':'Manage projects'} →</a></div></section>`;
 const change=host.querySelector('select');
 if(change)change.onchange=()=>{
  if(!confirm('Switch projects and reload this tool? Unsaved inputs will be lost.')){change.value=p?.id||'';return}
  choose(change.value);location.assign(location.pathname)
 };
 function save(patch,label,notes=''){
  if(!p)throw Error('Select or create a guitar project first.');
  const title=prompt('Save as a planned version of '+p.name+' on this device',label);
  if(!title?.trim())return;
  const r=version({...config,...patch},title,'plan',notes);
  storage.save(append(storage.data,p.id,r));
  const n=storage.data.find(row=>row.id===p.id).history.length;
  host.querySelector('b').nextElementSibling.textContent=' · V'+n+' · '+r.label;
  tell('Version '+n+' saved on this device. Open Projects to sync it.');return true
 }
 return {config,pair:decode(location.hash)||(config?decode(config.rig):null),project:p,save,button:p?btn('checkpoint','Save project version'):''}
}
export {cells,table,csv} from './tables.mjs';
