import {$,esc,money,btn,actions,select,input,device,fmt,today,download,printPage,tell,fail} from '../ui.mjs';
import {overview,relative,allReminders,series,visitsCSV,pack,inspect,additions,vaults} from './model.mjs';
import {tasks,measures} from '../service-model.mjs';
import {status,kinds,progress} from '../aftercare/model.mjs';
const root=$('#lab');
const options={agenda:'Service dates',plans:'Modifications',history:'Visit history',trend:'Measurements',jobs:'Bench jobs'};
const button=(k,id,label='Open')=>btn('open',label,k+'/'+id);
const stats=(title,n,detail)=>`<div class="box"><div class="stamp">${title}</div><div class="stat">${esc(n)}</div><small>${detail}</small></div>`;
function graph(data){
 if(!data.length)return '<p>There are no readings for this measurement yet.</p>';
 const points=data.slice(-24),values=points.map(p=>p.val);
 const lo=Math.min(...values),hi=Math.max(...values);
 const x=i=>56+(points.length===1?235:470*i/(points.length-1));
 const y=v=>hi===lo?96:165-(v-lo)*132/(hi-lo);
 const plot=`<div class="plot"><svg role="img" viewBox="0 0 560 208" aria-label="Last measurements in visit order, with exact values in the table">
 <g fill="#fbf6e8" font-family="Jet" font-size="14">${(hi===lo?[lo]:[lo,(hi+lo)/2,hi]).map(v=>`<path d="M52 ${y(v)}H537" stroke="#484e49"/><text x="45" text-anchor="end" y="${y(v)+5}">${+v.toFixed(2)}</text>`).join('')}
 <text x="56" y="17">mm</text><text x="56" y="193">${points[0].day}</text><text x="527" y="193" text-anchor="end">${points.at(-1).day}</text></g>
 <polyline fill="none" stroke="#f0c785" stroke-width="2" points="${points.map(({val},i)=>x(i)+','+y(val)).join(' ')}"/>
 ${points.map(({val},i)=>`<circle cx="${x(i)}" cy="${y(val)}" r="4" fill="#9de6d6"/>`).join('')}</svg></div>`;
 const diff=+(values.at(-1)-values[0]).toFixed(3);
 return `<div class="line"><b>Latest · ${values.at(-1)} mm</b><strong class="mint">${points.length===1?'First reading':(diff>0?'+':'')+diff+' mm since first shown'}</strong></div>${plot}
 <p><small>Last ${points.length} recorded values, equally spaced by visit. Missing readings are skipped.</small></p>
 <table><thead><tr><th>Date</th><th>Reading</th><th>Since previous</th></tr></thead>
 <tbody>${points.map(({val,day},i)=>`<tr><td>${fmt(day)}</td><td>${val} mm</td><td>${i?(val>values[i-1]?'+':'')+(+(val-values[i-1]).toFixed(3))+' mm':'—'}</td></tr>`).reverse().join('')}</tbody></table>`
}
function start(){
 let selected='',tab='agenda',metric='relief',time='all',filter='all',term='',limit=20,restore=null;
 const stores={},errors=[];
 for(const [k,[name,test]] of Object.entries(vaults)){
  try{stores[k]=device(k,[],test)}
  catch{errors.push(name)}
 }
 const warning=errors.length?`<p class="note">Could not load ${errors.join(', ')}. Its data is excluded from these totals. Keep your original copy.</p>`:'';
 const guitars=()=>stores.service?.data||[];
 const view=()=>selected?guitars().filter(g=>g.id===selected):guitars();
 const report=()=>overview(view(),today());
 const visits=()=>report().visits.filter(v=>(filter==='all'||v.kind===filter)&&[v.notes,v.tuning,v.guitar,tasks[v.kind]].join(' ').toLowerCase().includes(term.trim().toLowerCase()));
 function paint(){
  const all=guitars(),jobs=stores.aftercare?.data||[],pairs=stores.tapers?.data||[];
  const available=Object.fromEntries(Object.keys(stores).map(k=>[k,vaults[k][0]]));
  const allNames=Object.fromEntries(all.map(g=>[g.id,g.name]));
  root.innerHTML=warning+`<div class="file"><div class="stack">
   <section class="box"><div class="line"><span class="stamp">This browser · ${all.length} guitars</span><a class="textlink" href="/lab/service/">Open service book →</a></div>
   ${all.length?select('instrument','Service records',{'':'All guitars',...allNames},selected):'<h2>Start your first record</h2><p>Add a guitar to the service book to see its schedule, spending and measurements here.</p>'}
   <div class="trio rule" id="totals"></div></section>
   <section class="box"><div class="actions" role="group" aria-label="Dashboard views">${Object.entries(options).map(([k,title])=>`<button data-do="tab" data-key="${k}" aria-pressed="${tab===k}">${title}</button>`).join('')}</div>
   <div id="detail" class="rule"></div></section>
  </div><aside class="stack"><section class="box"><span class="stamp">Bench jobs · all guitars</span><h2>${jobs.filter(x=>!x.closed).length} unfinished</h2>
   ${jobs.filter(x=>!x.closed).slice(0,3).map(x=>`<div class="line row"><div><b>${esc(x.title)}</b><br><small>${status(x)} · ${progress(x)}/8</small></div>${button('aftercare',x.id,'Resume')}</div>`).join('')}
   <div class="actions rule"><a href="/lab/aftercare/">New job →</a>${btn('tab','See all jobs','jobs')}</div></section>
   <section class="box"><span class="stamp">On this device</span><h2>Pot comparisons</h2>
    ${pairs.length?pairs.slice(0,3).map(x=>`<div class="line row"><span>${esc(x.label)}</span>${button('tapers',x.id)}</div>`).join(''):'<p>Measure a pair of controls and plot their response curves.</p>'}<div class="actions rule"><a href="/lab/taper/">Pot taper lab →</a></div></section>
   <section class="box"><h2>Workshop files</h2><p>Local data is visible to others using this browser profile, even after sign-out. Exports can include names, notes, readings and costs. Keep them private.</p>
    ${Object.keys(available).length?`<form data-do="backup">${select('collection','Entire collection',available,'service')}<div class="actions rule"><button>Export private JSON</button></div></form>
    <details><summary>Recover missing records</summary><p>Preview a file from this dashboard. Only new records can be added. Existing records and your online account stay unchanged.</p>
     <label>Workshop JSON · up to 3 MB<input type="file" id="restore" accept=".json,application/json"></label>
     <div id="merge" aria-live="polite"></div></details>`:''}
    <p><small>To transfer a service book through your account, use Account backup in the service book. Photo pairs are separate. Export each one from the <a href="/lab/photos/">photo bench</a>.</small></p>
   </section></aside></div>`;
  detail()
 }
 function list(){
  const rows=visits();
  $('#visits').innerHTML=`<div class="line"><b>${rows.length} visits · ${money(rows.reduce((a,v)=>a+v.cost,0))}</b>${rows.length?btn('csv','Export filtered CSV'):''}</div>
  ${rows.slice(0,limit).map(e=>`<article class="row"><small>${fmt(e.date)} · ${tasks[e.kind]}</small><div class="line"><b>${esc(e.guitar)}</b><span>${money(e.cost)}</span></div>
   <p class="notes">${esc(e.notes)}</p><small>${esc(e.tuning)}</small></article>`).join('')}
  ${rows.length>limit?btn('more','Show 20 more'):''}`
 }
 function detail(){
  const info=report(),all=view(),block=$('#detail');
  for(const b of root.querySelectorAll('button[aria-pressed][data-do=tab]'))b.setAttribute('aria-pressed',String(b.dataset.key===tab));
  $('#totals').innerHTML=stats('Due now',info.urgent,'Services and string changes')+stats('Spent',money(info.spend),'Last 365 days')+stats('Planned',money(info.outstanding),'Unfinished modifications');
  if(tab==='jobs'){
   block.innerHTML='<h2>All bench jobs</h2><p>Shows every installation record on this device, regardless of the guitar filter.</p>'+((stores.aftercare?.data||[]).map(x=>`<div class="line row"><div><b>${esc(x.title)}</b><p>${kinds[x.kind]} · ${fmt(x.day)} · ${status(x)}</p></div>${button('aftercare',x.id,x.closed?'Read':'Resume')}</div>`).join('')||'<p>No jobs yet.</p>');return
  }
  if(!all.length){block.innerHTML='<p>No service records for this selection.</p><a href="/lab/service/">Add a guitar →</a>';return}
  if(tab==='agenda'){
   const schedule=info.schedule.filter(s=>time==='all'||s.days<=+time);
   block.innerHTML=`<div class="line"><h2>Next on the bench</h2>${select('time','Show dates',{all:'All dates',0:'Due now',30:'Next 30 days and overdue',90:'Next 90 days and overdue'},time)}</div>
   ${schedule.map(x=>`<div class="line row"><div><strong>${esc(x.name)} · ${tasks[x.key]}</strong><p>${fmt(x.day)} · <span class="${x.days<=0?'gold':'mint'}">${relative(x.days)}</span></p></div>${button('service',x.id,'Service book')}</div>`).join('')||'<p>Nothing is due in this period.</p>'}
   <div class="actions rule">${btn('calendar','Export all dates (.ics)')+btn('print','Print schedule')}</div><small>The calendar includes both reminders per selected guitar, regardless of the date filter. Ignore or reschedule past dates. This is a snapshot.</small>`
  }else if(tab==='plans'){
   block.innerHTML=`<h2>Outstanding work</h2>${info.next.map(x=>`<div class="row"><small>${esc(x.guitar)}</small><div class="line"><b>${esc(x.name)}</b><strong>${money(x.parts+x.labour)}</strong></div><p>${money(x.parts)} parts · ${money(x.labour)} labour</p>${button('service',x.guitarId,'Review plan')}</div>`).join('')||'<p>No outstanding work.</p>'}<div class="actions"><a href="/lab/upgrade/">Plan a package →</a></div>`
  }else if(tab==='history'){
   block.innerHTML=`<h2>Visit history</h2><div class="fields">${input('term','Search visits',term,'type="search" maxlength="100"')+select('filter','Visit type',{all:'All work',...tasks},filter)}</div><div id="visits"></div>`;
   list()
  }else{
   block.innerHTML='<h2>Measurement history</h2>'+(selected?select('metric','Measurement · mm',measures,metric)+graph(series(all[0],metric)):'<p>Choose one guitar above to chart its measurements over time.</p>')
  }
 }
 root.addEventListener('input',e=>{if(e.target.name==='term'){term=e.target.value;limit=20;list()}});
 root.addEventListener('change',async e=>{
  const t=e.target;
  if(t.id==='restore'){
   const file=t.files[0],host=$('#merge');restore=null;host.replaceChildren();
   if(!file)return;
   try{
    if(file.size>3000000)throw Error('Choose a file under 3 MB.');
    const data=inspect(await file.text());
    if(t.files[0]!==file||!host.isConnected)return;
    const store=stores[data.kind];if(!store)throw Error('The collection is unavailable on this device.');
    const merge=additions(data.kind,store.data,data.rows);restore={store,merge};
    host.innerHTML=`<p>${vaults[data.kind][0]} · ${merge.count} new · ${merge.same} identical · ${merge.skipped} changed records skipped</p>
     ${merge.count?btn('merge','Add '+merge.count+' missing records','','primary'):''}`
   }catch(ex){if(t.files[0]===file)host.textContent=ex.message}
   return
  }
  if(!['instrument','time','metric','filter'].includes(t.name))return;
  if(t.name==='instrument')selected=t.value;
  if(t.name==='time')time=t.value;
  if(t.name==='metric')metric=t.value;
  if(t.name==='filter')filter=t.value;
  limit=20;detail();
  if(t.name!=='instrument')$('[name="'+t.name+'"]').focus()
 });
 actions(root,{
  tab(k,el){tab=k;detail();if(!el.hasAttribute('aria-pressed'))$('#detail').scrollIntoView({block:'start'})},
  open(key){
   const [name,id]=key.split('/');
   if(!stores[name]?.data.some(x=>x.id===id))throw Error('Refresh to see the latest records.');
   sessionStorage.setItem('apparition.lab.open.'+name,id);
   location.assign('/lab/'+(name==='tapers'?'taper':name)+'/')
  },
  calendar(){download('Apparition-workshop.ics',allReminders(view()),'text/calendar')},
  csv(){download('Apparition-service-history.csv',visitsCSV(visits()),'text/csv;charset=utf-8')},
  more(){limit+=20;list()},
  print(){
   const rows=report().schedule.filter(x=>time==='all'||x.days<=+time);
   printPage('Workshop schedule',rows.map(x=>`<div class="row"><b>${fmt(x.day)}</b> · ${esc(x.name)} · ${tasks[x.key]} · ${relative(x.days)}</div>`).join('')||'<p>No services due in this selection.</p>')
  },
  backup(d){
   const rows=stores[d.collection].data;if(!rows.length)throw Error('This collection is empty.');
   download('Apparition-'+d.collection+'.json',pack(d.collection,rows))
  },
  merge(){
   if(!restore)return;
   const {store,merge}=restore;
   if(!confirm('Add '+merge.count+' records to this browser? Existing copies will stay as they are.'))return;
   store.save(merge.rows);restore=null;paint();tell('Missing records added to this device.')
  }
 });
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 window.addEventListener('storage',e=>{if(!e.key||Object.keys(vaults).some(k=>e.key==='apparition.lab.'+k+'.1'))tell('A different tab changed your records. Reload to see them.')});
 paint()
}
try{start()}catch(e){fail(e)}
