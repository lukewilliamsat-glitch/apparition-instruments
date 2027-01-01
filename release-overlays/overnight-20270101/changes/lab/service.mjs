import {pending} from './pending.mjs';
import {$,esc,select,num,input,btn,actions,printPage,download,money,tell,today,uid,fmt,device,fail} from './ui.mjs';
import {tasks,measures,validBook,due,calendar,costs,delta,height} from './service-model.mjs';
import {shelf,shelfView,customer} from './shelf.mjs';
const root=$('#lab'),pence=v=>Math.round(100*Number(v));
const blank=name=>({id:uid(),name:name.trim().slice(0,100),strings:45,setup:180,start:today(),events:[],plans:[]});
const timing=(g,k)=>{const d=due(g,k);return `<div><small>${tasks[k]}</small><br><strong class="${d<=today()?'gold':'mint'}">${d<=today()?'Due · ':''}${fmt(d)}</strong></div>`};
function history(e){return `<div class="row"><div class="line"><b>${fmt(e.date)} · ${tasks[e.kind]}</b><span>${money(e.cost)}</span></div>
 <p>${esc(e.notes)} ${esc(e.tuning)}</p>
 <small>${Object.entries(e.mm).map(([k,v])=>measures[k]+' '+v+' mm').join(' · ')}</small></div>`}
function compare(a,b){
 if(!a||!b)return '<p>Log two visits with measurements to compare them.</p>';
 const rows=delta(a,b);
 return `<table><thead><tr><th>mm</th><th>From</th><th>To</th><th>Change</th></tr></thead><tbody>${rows.map(([label,x,y,d])=>`<tr><th>${label}</th><td>${x??'—'}</td><td>${y??'—'}</td><td>${d>0?'+':''}${d??'—'}</td></tr>`).join('')}</tbody></table>`;
}
const guide=`<section class="box"><h2>Pickup height</h2><p>Fret the last fret. Measure from the top of the pole to the underside of the outer string. Enter a target for your pickup from its maker, then repeat on the other side.</p>
<div class="fields">${num('gap','Current gap · mm',3,.1,20)}${num('target','Target · mm',2.5,.1,20)}</div>
<div id="height"></div><small>Illustrative values. Adjust in small steps, remeasure and listen for warble, contact or uneven output. Screw direction and travel vary by mount.</small></section>`;
function heightGuide(){
 const current=+$('[name=gap]').value,target=+$('[name=target]').value;
 try{
  const answer=height(current,target),scale=90/Math.max(4,current,target),at=n=>33+n*scale;
  $('#height').innerHTML=`<svg viewBox="0 0 350 160" aria-hidden="true"><path d="M16 30H334" stroke="#ede2cd" stroke-width="6"/><path d="M32 ${at(current)+9}h98v22H32z" fill="#827359"/><rect x="62" y="${at(current)}" width="38" height="15" rx="4" fill="#efc98a"/><path d="M32 ${at(target)}H315" stroke="#94e6ce" stroke-dasharray="5 4" stroke-width="2"/><path d="M149 33v${current*scale}" stroke="#edc58a" stroke-width="3"/><text x="180" y="20" fill="#efe8d8">String</text><text fill="#94e6ce" x="180" y="${at(target)+20}">Target ${target} mm</text></svg><p class="mint">${answer}</p>`
 }catch(e){$('#height').textContent=e.message}
}
function start(){
 const book=device('service',[],validBook);
 let id=pending('service')||book.data[0]?.id,selection=[],vault=[],owner,transfer;
 try{transfer=JSON.parse(sessionStorage.getItem('apparition.pack.plan'));if(!transfer||!Number.isSafeInteger(transfer.cost)||transfer.cost<0||typeof transfer.name!=='string')transfer=null}catch{}
 const get=()=>book.data.find(g=>g.id===id);
 const form=()=>$('form[data-do=visit]');
 const inProgress=()=>form()?.dataset.dirty==='true';
 const allowChange=()=>!inProgress()||confirm('Discard the unsaved visit changes?');
 root.addEventListener('input',e=>{if(e.target.closest('form[data-do=visit]'))form().dataset.dirty='true'});
 window.addEventListener('beforeunload',e=>{if(inProgress()){e.preventDefault();e.returnValue=''}});
 root.addEventListener('submit',e=>{
  if(e.target.dataset.do!=='visit'&&!allowChange()){e.stopImmediatePropagation();e.preventDefault()}
 },true);
 root.addEventListener('click',e=>{
  const ctl=e.target.closest('button[data-do]');
  if(ctl&&['done','remove','delete','copy','dropPlan'].includes(ctl.dataset.do)&&!allowChange()){
   e.preventDefault();e.stopImmediatePropagation()
  }
 },true);
 const commit=(g,msg)=>{
  const all=book.data,i=all.findIndex(x=>x.id===g.id);
  if(i<0)all.push(g);else all[i]=g;
  book.save(all);id=g.id;selection=[];paint();tell(msg);
 };
 function indices(g){
  const list=g.events.filter(e=>Object.keys(e.mm).length);
  return selection.length?selection.map(i=>list.find(e=>e.id===i)):[list[1],list[0]];
 }
 function paint(){
  const all=book.data;if(!get())id=all[0]?.id;const g=get();
  const measured=g?.events.filter(e=>Object.keys(e.mm).length)||[];
  const choices=Object.fromEntries(measured.map((e,i)=>[e.id,fmt(e.date)+' · '+tasks[e.kind]+' #'+(measured.length-i)]));
  const [from,to]=g?indices(g):[];
  root.innerHTML=`<div class="split">
  <div class="stack"><section class="box"><div class="line"><h2>My guitars</h2><a href="/lab/desk/">Dashboard →</a></div>
   ${all.length?select('guitar','Current guitar',Object.fromEntries(all.map(x=>[x.id,x.name])),id):'<p>Add a guitar to start a service record.</p>'}
   <form data-do="new" class="rule stack">${input('name','Guitar name')}<button class="primary">Add guitar</button></form>
   <details><summary>Copy from Guitar Vault</summary><p>Copy the selected guitar’s title, setup and repair log to this browser. No changes go back to the original.</p>${btn('vault','List my guitars')}<div id="vault"></div></details>
   ${g?`<details><summary>Rename this guitar</summary><form data-do="rename">${input('name','New name',g.name,'maxlength="100" required')}<button>Save name</button></form></details>`:''}
   <small>Local to this browser. Use account backup to move the book between devices.</small></section>
   ${g?`<section class="box"><h2>Next service</h2><div class="pair">${timing(g,'strings')+timing(g,'setup')}</div>
    <p>From the most recent matching visit, or ${fmt(g.start)} if none.</p>${btn('calendar','Export reminders (.ics)')}
    <details><summary>Change intervals</summary><form data-do="timing"><div class="fields">${num('strings','String days',g.strings,1,1500,1)+num('setup','Setup days',g.setup,1,1500,1)}</div><button>Save intervals</button></form></details>
    <small>Import the calendar file to set reminders. Re-export after each visit.</small></section>`:''}
    ${guide}${shelfView}
  </div><div class="stack">
  ${g?`<section class="box"><div class="line"><h2>${esc(g.name)}</h2>${btn('print','Print setup sheet')}</div>
   <form data-do="visit"><h3 id="entryTitle">New visit</h3><div class="fields">${select('kind','Work performed',tasks,'setup')+input('date','Visit date',today(),'type="date" min="1900-01-01" max="'+today()+'" required')+num('cost','Visit total · £',0)}</div>
    ${input('tuning','Tuning and strings','','maxlength="90" placeholder="Drop C · 12–60"')}
    <div class="fields">${Object.entries(measures).map(([k,label])=>input(k,label+' · mm','','type="number" min="0" max="'+(k==='relief'?2:20)+'" step="0.01"')).join('')}</div>
    <small>Measure action at fret 12. Measure relief at fret 8 with the first and last frets held. Leave unknown measurements blank.</small>
    <label>Work and observations<textarea name="notes" maxlength="600" rows="3" required></textarea></label>
    <div class="actions rule"><button class="primary">Log visit</button><span id="cancelEdit"></span><a href="/workshop/studio/#setup-lab">Open Setup Lab</a></div></form></section>
   <section class="box"><div class="line"><h2>Modification plan</h2><span class="stat">${money(costs(g.plans))}</span></div>
   <p>Outstanding estimate, including labour. Completed items leave the estimate. Record actual costs in the visit log.</p>
   ${g.plans.map(m=>`<div class="row line"><div><b>${esc(m.name)}</b><br>${money(m.parts)} parts + ${money(m.labour)} labour</div><div class="actions">${btn('done',m.done?'Reopen':'Mark done',m.id)+btn('dropPlan','Remove estimate',m.id)}</div></div>`).join('')}
   <form data-do="plan" class="rule">${input('name','Modification',transfer?.name||'','maxlength="150" required')}<div class="fields">${num('parts','Parts · £',(transfer?.cost||0)/100)+num('hours','Hours',0,0,500,.25)+num('rate','Rate · £/h',0,0,1000)}</div><div class="actions"><button>Add estimate</button><a href="/lab/upgrade/">Build a package</a><a href="/lab/aftercare/">Installation jobs</a><a href="/lab/photos/">Compare photos</a></div></form></section>
   <section class="box"><h2>Setup comparison</h2><a href="/lab/desk/">See measurement history →</a>${measured.length>=2?`<div class="fields">${select('from','From',choices,from?.id)+select('to','To',choices,to?.id)}</div>`:''}<div id="comparison">${compare(from,to)}</div></section>
   <section class="box"><div class="line"><h2>Service history</h2><strong>${money(g.events.reduce((v,e)=>v+e.cost,0))} spent</strong></div>${g.events.map(e=>history(e)+'<div class="actions">'+btn('edit','Edit visit',e.id)+btn('remove','Remove visit',e.id)+'</div>').join('')||'<p>No visits yet.</p>'}
    <details><summary>Remove this guitar</summary><p>Removes this local guitar, visits and plans.</p>${btn('delete','Delete local guitar',g.id)}</details></section>`:
    `<section class="box"><span class="stamp">The service sheet</span><h2>Start with a baseline</h2><p>Give your guitar a name, then log its setup before you make any changes. The second set of measurements unlocks side-by-side comparisons.</p><div class="fields">${['Log a visit','Set reminders','Cost a modification'].map((n,i)=>`<div class="note">0${i+1}<br>${n}</div>`).join('')}</div>
    <a href="/lab/learn/">Diagnose an issue before starting</a></section>`}
  </div></div>`;
  heightGuide()
 }
 root.addEventListener('input',e=>{if(['gap','target'].includes(e.target.name))heightGuide()});
 root.addEventListener('change',e=>{
  if(e.target.name==='guitar'){if(!allowChange()){e.target.value=id;return}id=e.target.value;selection=[];paint()}
  if(['from','to'].includes(e.target.name)){selection=[$('[name=from]').value,$('[name=to]').value];$('#comparison').innerHTML=compare(...indices(get()))}
 });
 actions(root,{
  ...shelf('service',book,()=>{selection=[];paint()},allowChange),
  new(d){if(!d.name.trim())throw Error('Give the guitar a name.');commit(blank(d.name),'Guitar added.')},
  timing(d){commit({...get(),strings:+d.strings,setup:+d.setup},'Intervals saved.')},
  calendar(){download('Apparition-reminders.ics',calendar(get()),'text/calendar')},
  plan(d){const g=get();if(!d.name.trim())throw Error('Name the modification.');g.plans.push({id:uid(),name:d.name.trim(),parts:pence(d.parts),labour:Math.round(+d.hours*pence(d.rate)),done:false});commit(g,'Estimate saved.');transfer=null;sessionStorage.removeItem('apparition.pack.plan');paint()},
  done(k){const g=get(),m=g.plans.find(x=>x.id===k);m.done=!m.done;commit(g,'Plan updated.')},
  rename(d){if(!d.name.trim())throw Error('Name this guitar.');commit({...get(),name:d.name.trim()},'Guitar renamed.')},
  dropPlan(k){if(confirm('Remove this estimate from the plan? The service log will stay unchanged.')){
   const g=get();g.plans=g.plans.filter(x=>x.id!==k);commit(g,'Estimate removed.')
  }},
  edit(k){
   if(!allowChange())return;
   const x=get().events.find(e=>e.id===k),f=form();
   if(!x||!f)throw Error('Select a visit in the current record.');
   const values={date:x.date,kind:x.kind,notes:x.notes,tuning:x.tuning,cost:(x.cost/100).toFixed(2)};
   for(const name of Object.keys(measures))values[name]=x.mm[name]??'';
   for(const [key,value] of Object.entries(values))f.elements.namedItem(key).value=value;
   f.dataset.edit=k;f.dataset.dirty='false';
   $('#entryTitle').textContent='Edit visit · '+fmt(x.date);
   $('button.primary',f).textContent='Save changes';
   $('#cancelEdit').innerHTML=btn('cancel','Cancel edit');
   f.scrollIntoView({block:'start'});f.elements.namedItem('kind').focus({preventScroll:true});
  },
  cancel(){if(allowChange())paint()},
  visit(d,f){
   const g=get(),mm={};for(const key of Object.keys(measures))if(d[key]!=='')mm[key]=+d[key];
   if(!d.notes.trim())throw Error('Add a short description of the work.');
   const key=f.dataset.edit;
   const event={id:key||uid(),date:d.date,kind:d.kind,mm,notes:d.notes,tuning:d.tuning,cost:pence(d.cost)};
   if(key){
    const i=g.events.findIndex(x=>x.id===key);if(i<0)throw Error('Reopen this entry before editing.');
    g.events[i]=event
   }else g.events.unshift(event);
   g.events.sort((a,b)=>b.date.localeCompare(a.date));commit(g,key?'Visit updated.':'Visit saved.')
  },
  remove(k){if(confirm('Remove this visit from the device record?')){const g=get();g.events=g.events.filter(e=>e.id!==k);commit(g,'Visit removed.')}},
  delete(k){if(confirm('Delete this guitar and its local history?')){book.save(book.data.filter(g=>g.id!==k));id=null;selection=[];paint()}},
  print(){
   const g=get(),latest=g.events.find(e=>Object.keys(e.mm).length),[a,b]=indices(g);
   printPage(g.name,`<h2>Setup & service sheet</h2>${latest?history(latest):''}
    <table><thead><tr><th>Measurement · mm</th><th>Latest</th><th>Target</th><th>Final</th></tr></thead><tbody>${Object.entries(measures).map(([k,t])=>`<tr><th>${t}</th><td>${latest?.mm[k]??'—'}</td><td></td><td></td></tr>`).join('')}</tbody></table>
    <h2>Work planned</h2>${g.plans.filter(m=>!m.done).map(m=>`<p>${esc(m.name)} · ${money(m.parts+m.labour)}</p>`).join('')}<p>Outstanding estimate · ${money(costs(g.plans))}</p>
    <p>String change due ${fmt(due(g,'strings'))} · Setup due ${fmt(due(g,'setup'))}</p>
    <p>Technician ________________________ &nbsp; Date ___________ &nbsp; Checked ___________</p>
    ${a&&b?'<h2>'+fmt(a.date)+' to '+fmt(b.date)+'</h2>'+compare(a,b):''}<h2>Service log</h2>${g.events.map(history).join('')}`)
  },
  async vault(){
   const u=await customer(),{openBook}=await import('../forge-pro/guitar-record.mjs');
   const b=await openBook(u.auth,u.subject);try{vault=await b.list();owner=u.subject}finally{b.close()}
   $('#vault').innerHTML=vault.length?select('project','Vault guitar',Object.fromEntries(vault.map((x,i)=>[i,x.title])),0)+btn('copy','Copy to device'):'No active guitars.'
  },
  async copy(){
   const x=vault[+$('[name=project]').value],u=await customer();
   if(u.subject!==owner)throw Error('Your account changed. List your guitars again.');
   const [{openBook},{readSetups},{readRepairs}]=await Promise.all([import('../forge-pro/guitar-record.mjs'),import('../workshop/setup-record.mjs'),import('../workshop/repair-record.mjs')]);
   const b=await openBook(u.auth,owner);let row;try{row=await b.read(x)}finally{b.close()}
   const g=blank(x.title);
   for(const e of readSetups(row))g.events.push({id:uid(),date:e.date,kind:'setup',notes:e.notes.slice(0,600),tuning:e.tuning+' · '+e.gauges.join('–'),cost:0,mm:Object.fromEntries(Object.entries(e.measurements).filter(([k])=>Object.hasOwn(measures,k)))});
   for(const e of readRepairs(row))g.events.push({id:uid(),date:e.date,kind:'repair',notes:(e.symptom+' · '+e.finding+' '+e.resolution).slice(0,600),tuning:'',cost:0,mm:{}});
   if((await customer()).subject!==owner)throw Error('Account changed.');
   g.events.sort((a,b)=>b.date.localeCompare(a.date));commit(g,'Copied supported measurements and repair summaries. Historical costs excluded.')
  }
 });
 paint()
}
try{start()}catch(e){fail(e)}
