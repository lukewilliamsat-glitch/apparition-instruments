import {workspace} from './planner.mjs';
import {projection} from './pricing.mjs';
import {assemble,search,finder,results,handover} from './thread.mjs';
import {empty,validate,stages} from './model.mjs';
import {panel,names,forecastView} from './views.mjs';
import {$,esc,btn,actions,uid,today,tell,download} from '../../lab/ui.mjs';
import {api} from '../../lab/shelf.mjs';
import {adminAuthSessionKey} from '../admin-auth.mjs?build=sentinel77a-c1';
const pennies=v=>Math.round(100*Number(v));
const scenario=d=>({id:uid(),name:d.name,bps:pennies(d.rate),minutes:+d.minutes,volume:+d.volume,...Object.fromEntries(['price','delivery','parts','pack','postage','fixed','hourly','overhead'].map(k=>[k,pennies(d[k])]))});
export async function mountAdminWorkspace({document,auth}){
 const root=document.querySelector('#desk'),events=new AbortController(),{signal}=events;
 let data=empty(),rev=null,dirty=false,tab='summary',focus='',session=null,locked=false,busy=false,queue=[],timer;
 let index=[],position=0,chosen='';
 const planner=workspace({show,request:(...args)=>request(...args),board:()=>data,available:()=>tab==='production'&&!locked&&!busy,authorise:()=>refresh()});
 const warn=e=>{if((dirty||planner.dirty)&&!locked){e.preventDefault();e.returnValue=''}};
 const lock=()=>{
  if(locked)return;
  locked=true;planner.clear();events.abort();clearTimeout(timer);dirty=false;data=empty();session=null;queue=[];index=[];chosen="";
  root.replaceChildren();root.textContent='Workspace locked. Reload and verify access.';
  $('#notice')?.replaceChildren();
 };
 const refresh=async()=>{
  let next;
  try{next=await auth.authorizeRead({signal})}catch{lock();throw Error('Admin verification required.')}
  if(locked||session&&next.subject!==session.subject){lock();throw Error('Session changed.')}
  session=next;clearTimeout(timer);timer=setTimeout(lock,Math.max(0,next.expiresAt-Date.now()));return next
 };
 const off=auth.subscribe?.(lock);
 window.addEventListener('beforeunload',warn,{signal});
 window.addEventListener('storage',e=>{if(e.key===null||e.key===adminAuthSessionKey)lock()},{signal});
 window.addEventListener('pagehide',lock,{signal});
 const request=async(path,body)=>{
  if(busy||locked)throw Error('Wait for the current request or reload.');
  busy=true;root.inert=true;
  try{
   const proof=await refresh(),result=await api(path,proof,body,signal);
   if(locked)throw Error('Session changed.');
   return result;
  }finally{busy=false;root.inert=false}
 };
 function match(){
  if(locked||tab!=='history')return;
  const rows=search(index,$('[name=match]',root).value,$('[name=progress]',root).value);
  $('#hits').textContent=rows.length+' of '+index.length+' builds'+(rows.length>12?' · page '+(position+1)+' of '+Math.ceil(rows.length/12):'');
  $('#chains').innerHTML=results(rows,position,chosen,today(),rev!==null&&!dirty)
 }
 function show(){
  if(locked)return;
  const state=rev===null?'Offline draft · memory only':'Board revision '+rev;
  root.innerHTML=`<div class="line"><b>${state}${dirty?' · unsaved':''}</b>
  <div class="actions">${btn('open','Open shared board')+(rev!==null&&dirty?btn('save','Save board','','primary'):'')+btn('export','Export private copy')}</div></div>
  <p>Planning records only. No supplier messages, order changes, stock postings or dispatch. Open the shared board before editing to save online.</p>
  <div class="actions lab-nav">${Object.entries(names).map(([k,n])=>`<button data-do="tab" data-key="${k}" aria-pressed="${tab===k}">${n}</button>`).join('')}</div>
  <div class="stack">${tab==='history'?finder():tab==='production'?planner.view():panel(data,tab,focus)}</div>`;
  if(tab==='history'){
   index=assemble(data,today());
   const pos=index.findIndex(r=>r.build.id===chosen);
   position=pos<0?0:Math.floor(pos/12);match()
  }else{chosen='';index=[]}
  if(tab==='finance')preview()
 }
 function preview(){
  const form=$('form[data-do=scenario]',root);
  if(!form)return;
  const valid=[...form.elements].every(el=>!el.name||el.name==='name'||el.validity.valid);
  const row=scenario(Object.fromEntries(new FormData(form))),target=$('[name=target]',root);
  $('#live').innerHTML=valid?forecastView(row):'Check all amounts.';
  $('#projection').innerHTML=valid&&target.validity.valid?projection(row,pennies(target.value)):'Enter valid figures and a period target.'
 }
 root.addEventListener('input',e=>{
  if(['match','progress'].includes(e.target.name)){position=0;chosen='';match();return}
  if(e.target.name==='search')for(const row of root.querySelectorAll('.row'))row.hidden=!row.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase());
  if(tab==='finance')preview();
  if(tab==='production')planner.inputChanged(e.target)
 },{signal});
 root.addEventListener('change',e=>{if(e.target.name==='filter'){focus=e.target.value;show()}},{signal});
 const change=fn=>{
  if(locked||busy)return;
  const b=structuredClone(data);fn(b);data=validate(b);dirty=true;show();tell('Draft updated. Save the board to retain changes.')
 };
 const add=(key,row)=>change(b=>b[key].unshift({id:uid(),...row}));
 const get=(rows,id)=>rows.find(x=>x.id===id);
 const qc=(v,verdict)=>{
  const note=prompt('Record the QC result or measurement.');if(!note?.trim())return;
  change(b=>{const l=get(b.lots,v);if(l.verdict!=='Hold')throw Error('Already inspected.');l.qc+=' · '+note;l.verdict=verdict})
 };
 async function queueList(status){
  const box=$('#queue');queue=[];
  box.textContent='Loading…';
  try{
   const rows=await request('ai_lab_reviews?select=id,revision,part,body,stars,status,edited_at&status=eq.'+status+'&order=edited_at.asc&limit=100');
   if(!Array.isArray(rows))throw Error('Invalid queue.');
   queue=rows;box.innerHTML=rows.map((r,index)=>`<article class="row"><b>${esc(r.part)} · ${esc(r.stars)} / 5 · ${esc(r.status)}</b><p>${esc(r.body)}</p>
   <div class="actions">${r.status!=='approved'?btn('approve','Publish review',index):''}${r.status!=='declined'?btn('decline','Decline review',index):''}</div></article>`).join('')||'<p>No matching reviews.</p>'
  }catch(e){box.textContent='Queue unavailable.';throw e}
 }
 async function decide(index,decision){
  const r=queue[index];if(!r||!confirm((decision==='approved'?'Publish':'Decline')+' this exact review?'))return;
  const ok=await request('rpc/ai_lab_moderate',{review_id:r.id,expected:r.revision,decision});
  if(ok!==true)throw Error('Decision not confirmed.');
  tell('Decision recorded.');await queueList(r.status)
 }
 actions(root,{
  ...planner.handlers,
  tab(k){if(tab==='production'&&!planner.acknowledge('tab'))return;tab=k;focus=k==='support'?'active':'';show();$('[data-key="'+k+'"]',root)?.focus()},
  inspect(id){chosen=id;match();$('#build-view h3')?.focus()},
  range(n){position=Number(n);chosen='';match();$('#chains button[data-do=inspect]')?.focus()},
  history(id){tab='history';chosen=id;show();$('#build-view h3')?.focus()},
  async handover(d,form){
   if(locked||dirty||busy||rev===null)throw Error('Open a saved board before creating a card.');
   const x=get(data.builds,d.build),expected=rev;
   if(!x||!d.kind||!d.family)throw Error('Choose a guide and layout.');
   const value=handover(x,d.kind,d.family,today());
   const {render}=await import('./card.mjs');
   const blob=await render(value);
   if(locked||dirty||rev!==expected||!root.contains(form))return;
   // Recheck authorisation and the remote revision before releasing the file.
   const rows=await request('ai_lab_board?select=revision&id=eq.1');
   if(locked||dirty||rev!==expected||!root.contains(form))return;
   if(!Array.isArray(rows)||rows.length!==1||rows[0]?.revision!==expected)throw Error('Shared board changed. Reopen it before downloading.');
   const a=document.createElement('a');
   a.href=URL.createObjectURL(blob);a.download='Apparition-aftercare.png';
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000);tell('Customer card prepared. Check the guide and dates before sharing.')
  },
  async open(){
   if(tab==='production'&&!planner.acknowledge('open'))return;
   if(dirty&&!confirm('Replace unsaved edits with the shared board?'))return;
   const rows=await request('ai_lab_board?select=revision,payload&id=eq.1');
   if(!Array.isArray(rows)||rows.length>1||rows.length&&!Number.isSafeInteger(rows[0].revision))throw Error('Unable to read the board.');
   data=validate(rows[0]?.payload??empty());rev=rows[0]?.revision||0;dirty=false;show();tell('Shared board opened.')
  },
  async save(){
   if(tab==='production'&&!planner.acknowledge('save'))return;
   const next=await request('rpc/ai_lab_commit',{expected:rev,content:data});
   if(next!==rev+1)throw Error('Save unconfirmed. Keep a private copy.');
   rev=next;dirty=false;show();tell('Saved revision '+next)
  },
  export(){download('Apparition-board-private.json',JSON.stringify({revision:rev,board:data},null,2))},
  supplier(d){add('suppliers',{name:d.name,terms:d.terms,lead:+d.lead})},
  editSupplier(id){
   const s=get(data.suppliers,id),terms=prompt('Supplier terms or reference',s.terms);if(!terms)return;
   const lead=prompt('Typical lead time in days',s.lead);if(!lead)return;
   change(b=>Object.assign(get(b.suppliers,id),{terms,lead:+lead}))
  },
  order(d){add('orders',{...d,qty:+d.qty,unit:pennies(d.unit),shipping:pennies(d.shipping),ordered:false})},
  ordered(id){change(b=>get(b.orders,id).ordered=true)},
  discard(id){change(b=>b.orders=b.orders.filter(o=>o.ordered||o.id!==id))},
  lot(d){if(d.date>today())throw Error('Arrival date is in the future.');add('lots',{...d,qty:+d.qty})},
  pass(id){qc(id,'Pass')},reject(id){qc(id,'Reject')},
  build(d){add('builds',{name:d.name,type:d.type,parts:[{lot:d.lot,qty:+d.qty}],record:[]})},
  append(d){change(b=>{const x=get(b.builds,d.build);if(x.record.length)throw Error('Assembly already started.');const l=x.parts.find(p=>p.lot===d.lot);if(l)l.qty+=+d.qty;else x.parts.push({lot:d.lot,qty:+d.qty})})},
  step(id){
   const stage=stages[get(data.builds,id).record.length+1];if(!stage)return;
   const note=prompt(stage+' · enter the result and bench reference');if(!note?.trim())return;
   change(b=>get(b.builds,id).record.push({date:today(),note}))
  },
  cost(id){focus=id;tab='finance';show()},
  ticket(d){add('tickets',{...d,status:'Open',notes:[]})},
  update(d){change(b=>{const t=get(b.tickets,d.id);t.notes.push({date:today(),body:d.note});t.status=d.status;t.due=d.due})},
  useFloor(value){
   const n=Number(value);
   if(!Number.isSafeInteger(n)||n<0||n>10000000)return;
   const price=$('form[data-do=scenario] [name=price]',root);price.value=(n/100).toFixed(2);preview();price.focus()
  },
  reuse(id){
   const row=get(data.scenarios,id),form=$('form[data-do=scenario]',root);
   if(!row||!form||!confirm('Replace the figures in the calculator? Saved scenarios will stay unchanged.'))return;
   for(const el of form.elements){
    if(!el.name)continue;
    el.value=el.name==='name'?'':el.name==='rate'?row.bps/100:['minutes','volume'].includes(el.name)?row[el.name]:row[el.name]/100
   }
   preview();form.elements.name.focus();tell('Figures loaded. Use a new name to save a second scenario.')
  },
  scenario(d){add('scenarios',scenario(d))},
  removeScenario(id){change(b=>b.scenarios=b.scenarios.filter(s=>s.id!==id))},
  queue:queueList,approve(i){return decide(i,'approved')},decline(i){return decide(i,'declined')}
 },e=>{if(!locked)tell(e.message)});
 try{await refresh();show()}catch{lock()}
 return {lock,destroy(){off?.();lock()}}
}
