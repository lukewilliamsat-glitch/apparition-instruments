import {pending} from '../pending.mjs';
import {$,esc,select,input,num,btn,actions,printPage,download,money,tell,today,uid,fmt,device,fail} from '../ui.mjs';
import {validBook} from '../service-model.mjs';
import {kinds,layouts,tasks,labels,metrics,guide,readGuide,job,validJobs,progress,status,finish,measure,recordVisit,stages} from './model.mjs';
import {art} from './art.mjs';
const root=$('#lab'),origin='https://apparitioninstruments.co.uk';
const precaution=`<details><summary>Before you open the guitar</summary><p>Work on the instrument only. Disconnect cables and battery power. Never work inside an amplifier or mains equipment. Use the exact maker’s diagram, protect the finish and stop if anything is uncertain.</p>
<p>For soldering, use suitable local fume extraction and eye protection. Keep your face clear of fumes. If you lack the equipment or experience, use a technician.</p><a class="textlink" target="_blank" rel="noopener" href="https://www.hse.gov.uk/asthma/solderers.htm">HSE soldering guidance ↗</a></details>`;
const pad=n=>String(n+1).padStart(2,'0');
const qr=async path=>{
 const {default:QR}=await import('../../initiation/qr.mjs');
 const c=document.createElement('canvas');
 await QR.toCanvas(c,origin+path,{width:480,errorCorrectionLevel:'M',margin:4});
 return c.toDataURL('image/png');
};
const nextStep=x=>{const n=x.checks.indexOf(false);return n<0?3:Math.floor(n/2)};
const links=(kind,family)=>`<div class="actions"><a href="/luthier-hub/${kind==='harness'&&family!=='lp'?'wiring-circuits-explained':tasks[kind].ref}/" target="_blank" rel="noopener">Related guide ↗</a>
 ${kind==='pot'?'<a href="/lab/taper/">Measure the taper →</a>':''}
 ${kind==='bleed'?'<a href="/treble-bleed-designer/" target="_blank" rel="noopener">Model a bleed ↗</a>':''}
 ${kind==='harness'?'<a href="/wiring-generator/" target="_blank" rel="noopener">Wiring generator ↗</a>':''}
 <a href="/lab/learn/" target="_blank" rel="noopener">Trace a fault ↗</a><a href="/lab/photos/" target="_blank" rel="noopener">Mark up photos ↗</a></div>`;
// Clean up a previous printout when returning to another job.
window.addEventListener('afterprint',()=>document.querySelector('.paper')?.remove());
function start(){
 const open=readGuide(location.search);
 let jobs,service,storageWarning='';
 try{jobs=device('aftercare',[],validJobs)}catch(e){
  storageWarning=e.message;
  jobs={data:[],save(){throw Error(storageWarning)}}
 }
 let kind=open.kind||'bleed',family=open.family||'other',title='',step=0,id=null,revision=0;
 const current=()=>jobs.data.find(x=>x.id===id);
 const save=(next,create=false)=>{
  let rows=jobs.data;
  if(create)rows.unshift(next);
  else {const at=rows.findIndex(x=>x.id===next.id);if(at<0||rows[at].closed)throw Error('Reopen the current job.');rows[at]=next}
  jobs.save(rows);
 };
 const focus=()=>{const h=$('#job-title');if(h)h.focus()};
 function choose(){
  revision++;
  root.innerHTML=`<div class="file"><section class="box">
   <div class="line"><span class="stamp">01 · Bench ticket</span><small>Passive parts or active system</small></div>
   <h2>What are you fitting?</h2>
   <div class="choices" aria-label="Job types">${Object.entries(kinds).map(([k,v])=>`<button data-do="choose" type="button" aria-pressed="${kind===k}" data-key="${k}">${art(k)}${v}</button>`).join('')}</div>
   <form data-do="create">${select('family','Guitar layout',layouts,family)}
    <div id="preview"></div>
    ${input('title','Guitar or project name',title,'required maxlength="90" placeholder="e.g. Wine red single-cut"')}
    <div class="actions rule"><button class="primary" ${storageWarning?'disabled':''}>Start checklist</button>${btn('guide','Open public guide')}</div>
   </form>
   ${storageWarning?'<p class="note">'+esc(storageWarning)+' You can still read and print a public guide.</p>':''}
   <p><small>Named jobs stay in this browser profile, including after sign-out. Up to 40 jobs. The public guide works without creating a job.</small></p>
   ${precaution}</section>
   <aside class="stack"><section class="box"><div class="line"><span class="stamp">On this device</span><span>${jobs.data.length} / 40</span></div><h2>Saved jobs</h2>
   ${jobs.data.map(x=>`<div class="row"><b>${esc(x.title)}</b><p>${kinds[x.kind]} · ${fmt(x.day)}<br>${status(x)} · ${progress(x)}/8</p><div class="actions">${btn('resume',x.closed?'View record':'Continue',x.id)}${btn('delete','Delete',x.id)}</div></div>`).join('')||'<p>Your next unfinished check will be waiting here.</p>'}
   <div class="actions"><a href="/lab/desk/">Workshop dashboard →</a></div></section>
   <div class="box"><span class="stamp">After the work</span><h2>Keep the evidence</h2><p>Record a reading before and after, hold a job for a fault, then log the work against a guitar in your service book.</p><a class="textlink" href="/lab/service/">My service book →</a></div></aside></div>`;
  preview()
 }
 function preview(){
  $('#preview').innerHTML=`<p>${tasks[kind].fit}</p>`;
  for(const el of root.querySelectorAll('[data-do=choose]'))el.setAttribute('aria-pressed',String(el.dataset.key===kind))
 }
 function shared(x){
  return `<section class="box"><span class="stamp">Public reference</span><h2>Guide & QR code</h2>
  <p>Shares only the job type and layout. Scan on a second device to open a clean guide.</p>
  <div class="actions">${btn('qr','Show QR code')+btn('copy','Copy link')}</div><div id="qr" class="qr"></div>
  <div class="actions rule">${btn('print','Print blank checklist')+ (x.id?btn('record','Print my record'):'')}</div></section>`
 }
 function logPanel(x){
  if(!x.closed)return '';
  try{
   service=device('service',[],validBook);
   const book=service.data,existing=book.find(g=>g.events.some(e=>e.id==='job-'+x.id));
   const foot='<div class="actions"><a href="/lab/service/">Open service book →</a></div>';
   if(existing)return `<div class="note">Recorded in ${esc(existing.name)}.${foot}</div>`;
   return `<section class="box"><h2>Send to service book</h2>
   ${book.length?`<p>This creates one local visit. Your account backup stays unchanged until you choose to replace it.</p>
    <form data-do="visit">${select('guitar','Choose a guitar',{'':'Select a guitar…',...Object.fromEntries(book.map(g=>[g.id,g.name]))},'')}
    <div id="estimate" class="rule"></div>
    <div class="rule">${num('cost','Actual spend · £',0,0,1000000)}</div>
    <p id="variance" aria-live="polite"></p>
    <label class="tick"><input type="checkbox" name="notes">Include my notes</label>
    <button class="primary">Add service entry</button></form>`:'<p>Add a guitar in your service book first, then reopen this job.</p>'}${foot}</section>`
  }catch{return '<p class="note">The service book could not be opened. Keep your local record.</p>'}
 }
 function availablePlans(){
  const guitar=service.data.find(g=>g.id===$('[name=guitar]').value);
  return guitar?.plans.filter(m=>!m.done)||[]
 }
 function estimates(){
  const rows=availablePlans();
  $('#estimate').innerHTML=rows.length?select('plan','Complete an estimate too?',{'':'Leave estimates unchanged',...Object.fromEntries(rows.map(m=>[m.id,m.name+' · '+money(m.parts+m.labour)]))},''):'';
  variance()
 }
 function variance(){
  const plan=availablePlans().find(m=>m.id===$('[name=plan]')?.value),cost=$('[name=cost]');
  const out=$('#variance');out.textContent='';
  if(!plan||!cost.validity.valid)return;
  const diff=Math.round(100*Number(cost.value))-plan.parts-plan.labour;
  out.textContent=diff===0?'Matches the estimate.':money(Math.abs(diff))+(diff>0?' over estimate.':' under estimate.')
 }
 function notes(x){
  const choices=Object.fromEntries(Object.entries(metrics).map(([k,m])=>[k,m[0]+(m[1]?' · '+m[1]:'')]));
  if(x.closed)return `<section class="box"><h2>Final notes</h2><p class="notes">${esc(x.notes||'No notes recorded.')}</p><span class="metric">${esc(measure(x))}</span></section>`;
  return `<section class="box"><h2>Bench notes</h2>
   <p>Compare the same two points under the same conditions. Use an isolated, unpowered component for resistance or capacitance. Leave unknown readings blank.</p>
   <form data-do="notes">${select('metric','Measurement',choices,x.metric)}
   <div id="readings"></div><label>Findings and follow-up<textarea maxlength="420" rows="3" name="notes">${esc(x.notes)}</textarea></label>
   <div class="actions rule"><button>Save notes</button><span class="metric" id="change">${esc(measure(x))}</span></div></form></section>`
 }
 function readings(x){
  const t=$('#readings');if(!t)return;
  const m=$('[name=metric]').value,unit=metrics[m][1];
  t.innerHTML=m==='none'?'':`<div class="fields">${['before','after'].map((k,i)=>input(k,(i?'After':'Before')+' · '+unit,m===x.metric?x[k]??'':'',`type="number" min="0" max="${metrics[m][2]}" step="0.00001"`)).join('')}</div>`;
  $('#change').textContent=m===x.metric?measure(x):'';
 }
 function guideView(){
  ++revision;id=null;
  const x={kind,family};
  root.innerHTML=`<div class="file"><section class="box"><div class="clipboard">${art(kind)}<div><span class="stamp">Public guide</span><h2 id="job-title" tabindex="-1">${kinds[kind]}</h2>${layouts[family]}</div></div>
  <p class="note">This guide is a checklist. Confirm your actual terminal layout and instructions before work. Powered systems need their own wiring diagrams.</p>${precaution}
  ${stages(kind,family).map(([n,lines],i)=>`<div class="row"><h3>${pad(i)} · ${n}</h3><p>${lines.join('</p><p>')}</p></div>`).join('')}
  ${links(kind,family)}<div class="actions rule">${btn('back','Start a job or view my records','','primary')}</div></section>${shared(x)}</div>`;
 }
 function work(){
  ++revision;
  const x=current();if(!x){choose();return}
  const parts=stages(x.kind,x.family),[name,lines]=parts[step];
  root.innerHTML=`<div class="file"><div class="stack"><section class="box">
  <div class="line"><span class="stamp">${kinds[x.kind]} · ${fmt(x.day)}</span>${btn('back','All jobs')}</div>
  <h2 id="job-title" tabindex="-1">${esc(x.title)}</h2><p>${layouts[x.family]}</p>
  <div class="line"><b class="${x.held?'gold':'mint'}" id="state">${status(x)}</b><span id="counter">${progress(x)} of 8 checked</span></div>
  <progress class="progress" aria-label="Checklist progress" max="8" value="${progress(x)}"></progress>
  ${x.closed?`<p>Closed on ${fmt(x.closed)}. This record reflects your checks.</p>${parts.map(([name,lines])=>`<details><summary>✓ ${name}</summary><p>${lines.join('</p><p>')}</p></details>`).join('')}`:`
  <div class="steps">${labels.map((title,i)=>`<button type="button" data-do="step" aria-pressed="${i===step}" data-key="${i}"><span>${pad(i)} <b data-count="${i}">${x.checks.slice(i*2,i*2+2).filter(Boolean).length}/2</b></span>${title}</button>`).join('')}</div>
  <h3>${name}</h3>
  ${lines.map((line,i)=>`<label class="tick"><input type="checkbox" data-check="${step*2+i}" ${x.checks[step*2+i]?'checked':''}>${line}</label>`).join('')}
  <div class="rail">${btn('hold',x.held?'Resolve hold':'Put on hold')}${step<3?btn('step','Next step →',step+1,'primary'):`<button data-do="close" class="primary" ${x.held||progress(x)<8?'disabled':''}>Finish job</button>`}</div>
  <p id="hint" class="note" role="status"></p>`}
  ${precaution}<div class="rule">${links(x.kind,x.family)}</div></section>${notes(x)}</div>
  <aside class="stack">${logPanel(x)}${shared(x)}<div class="box"><h2>Need a second opinion?</h2><p>Make a local text file of the job, readings and notes. Review it before sharing. Nothing is sent automatically.</p><div class="actions">${btn('support','Download notes')}<a href="/contact/">Contact us →</a></div></div></aside></div>`;
  if(!x.closed){readings(x);refresh(x)}
 }
 function refresh(x){
  const n=progress(x),i=x.checks.indexOf(false);
  $('#counter').textContent=n+' of 8 checked';$('.progress').value=n;
  $('#state').textContent=status(x);$('#state').className=x.held?'gold':'mint';
  $('[data-count="'+step+'"]').textContent=x.checks.slice(step*2,step*2+2).filter(Boolean).length+'/2';
  if($('[data-do=close]'))$('[data-do=close]').disabled=n!==8||x.held;
  $('#hint').textContent=x.held?'Job on hold. Record the issue in your notes, then resolve the hold when the fault is cleared.':i<0?'All steps checked. Finish on the Final checks tab.':'Saved on this device. Next unchecked item in '+labels[Math.floor(i/2)]+'.';
  $('[data-do=hold]').textContent=x.held?'Resolve hold':'Put on hold'
 }
 function notesData(d){
  const parse=v=>v==null||String(v).trim()===''?null:+v;
  return {notes:d.notes,metric:d.metric,before:parse(d.before),after:parse(d.after)}
 }
 function unsaved(){
  const f=$('form[data-do=notes]'),x=current();
  if(!f||!x)return false;
  const data=notesData(Object.fromEntries(new FormData(f)));
  return !f.checkValidity()||Object.entries(data).some(([k,v])=>x[k]!==v)
 }
 function guard(){if(unsaved())throw Error('Save your bench notes first or restore the original values.')}
 const shown=()=>current()||{kind,family};
 const link=()=>guide(shown().kind,shown().family);
 async function print(include){
  guard();
  const x=shown(),ref=link(),v=revision;
  let stamp='';
  try{const img=new Image();img.src=await qr(ref);await img.decode();stamp=`<img alt="Guide QR" src="${img.src}">`}catch{}
  if(revision!==v||include&&JSON.stringify(x)!==JSON.stringify(current()))throw Error('The view changed. Print again.');
  guard();
  const parts=stages(x.kind,x.family);
  const head=`<div class="stub">${stamp}<div><b>${kinds[x.kind]} · ${layouts[x.family]}</b><p>Public guide<br>${esc(origin+ref)}</p>${include?`<p>${fmt(x.day)} · ${status(x)}</p>`:''}</div></div>`;
  const rows=parts.map(([name,lines],i)=>`<section><h2>${pad(i)} · ${name}</h2>${lines.map((s,j)=>`<p>[${include&&x.checks[i*2+j]?'x':'　'}] ${s}</p>`).join('')}</section>`).join('');
  printPage(include?x.title:'Installation checklist',head+rows+`<h2>Bench notes</h2><p class="notes">${include?esc(measure(x)+'\n'+x.notes):'_______________________________________'}</p>`)
 }
 root.addEventListener('change',e=>{
  const el=e.target;
  if(el.name==='family')family=el.value;
  if(el.name==='metric')readings(current());
  if(el.name==='guitar')estimates();
  if(el.name==='plan')variance();
  if(el.hasAttribute('data-check')){
   const x=current();x.checks[Number(el.dataset.check)]=el.checked;
   try{save(x);refresh(x)}catch(error){el.checked=!el.checked;tell(error.message)}
  }
 });
 root.addEventListener('input',e=>{if(e.target.name==='cost')variance();if(e.target.name==='title')title=e.target.value});
 window.addEventListener('beforeunload',e=>{if(unsaved()){e.preventDefault();e.returnValue=''}});
 actions(root,{
  choose(k){kind=k;preview()},
  guide(){guideView();focus()},
  back(){guard();id=null;history.replaceState(null,'',location.pathname);choose();root.querySelector('button').focus()},
  create(d){
   if(!d.title.trim())throw Error('Name the guitar or job first.');
   const x=job(uid(),kind,d.family,d.title,today());save(x,true);title='';id=x.id;step=0;work();focus()
  },
  resume(k){id=k;const x=current();if(!x)throw Error('Job unavailable.');step=nextStep(x);work();focus()},
  delete(k){if(confirm('Remove this job and its notes from this browser? Existing service entries will remain.')){jobs.save(jobs.data.filter(x=>x.id!==k));choose()}},
  step(k){guard();step=+k;work();$('[data-do=step][data-key="'+k+'"]').focus()},
  hold(){const x=current();x.held=!x.held;save(x);refresh(x)},
  close(){guard();const x=current();if(confirm('Finish and lock this record? You can still add it to the service book.')){save(finish(x,today()));work();focus()}},
  notes(d){const x={...current(),...notesData(d)};save(x);$('#change').textContent=measure(x);tell('Bench notes saved on this device.')},
  async copy(){try{await navigator.clipboard.writeText(origin+link());tell('Public guide link copied.')}catch{$('#qr').textContent=origin+link()}},
  async qr(_,button){
   const box=$('#qr'),url=link();
   if(box.firstChild){box.replaceChildren();button.textContent='Show QR code';return}
   box.innerHTML=`<p>${esc(origin+url)}</p>`;button.textContent='Hide QR code';
   const data=await qr(url);
   if(box.isConnected&&box.firstChild)box.innerHTML+=`<img src="${data}" alt="QR for this public guide"><a class="textlink" href="${data}" download="Apparition-installation-QR.png">Save QR image ↓</a>`
  },
  print(){return print(false)},record(){return print(true)},
  visit(d){
   const b=service,x=current(),g=b.data.find(v=>v.id===d.guitar),cost=Math.round(+d.cost*100);
   if(!g)throw Error('Choose a guitar first.');
   const latest=device('aftercare',[],validJobs).data.find(row=>row.id===x.id);
   if(JSON.stringify(latest)!==JSON.stringify(x))throw Error('Job changed in another tab. Reload and check the record.');
   const next=recordVisit(b.data,x,d.guitar,cost,!!d.notes,d.plan||null);
   const extra=d.plan?' and mark “'+g.plans.find(m=>m.id===d.plan).name+'” complete':'';
   if(confirm(`Add this job to ${g.name} for ${money(cost)}${extra}?`)){b.save(next);work();tell('Local service entry added.')}
  },
  support(){
   guard();const x=current();
   download('Apparition-job-notes.txt',[x.title,fmt(x.day)+' · '+status(x),kinds[x.kind]+' · '+layouts[x.family],progress(x)+' / 8 checks',...stages(x.kind,x.family).flatMap(([name,lines],i)=>[name,...lines.map((t,j)=>(x.checks[2*i+j]?'[x] ':'[ ] ')+t)]),measure(x),x.notes,origin+link()].join('\n'),'text/plain')
  }
 });
 const wanted=pending('aftercare');
 if(open.kind)guideView();else if(!open.error&&wanted&&jobs.data.some(x=>x.id===wanted)){
  id=wanted;step=nextStep(current());work()
 }else{choose();if(open.error)tell('Unrecognised guide. Select the correct job and layout.')}
}
try{start()}catch(e){fail(e)}
