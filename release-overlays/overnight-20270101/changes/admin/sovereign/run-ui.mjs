import {readBags,applyBags} from './bags.mjs';
import {btn,input,$,tell,esc,download,money,today} from '../../lab/ui.mjs';
import {table} from '../../lab/tables.mjs';
import {isCode,categories,display,label} from '../../verified/measurement.mjs';
import {individual,history,inspect,doc,fromBrief,measure,toInt,title} from './runs.mjs';
import {details,standalone,inspection,register,preview,sheet,cardLink} from './bench.mjs';

const empty=()=>({brief:null,category:'custom',profile:[]});
const pager=(key,page,rows)=>`<div class="actions">${page?btn(key,'Previous',Math.max(0,page-50)):''}${rows?.length>50?btn(key,'More',page+50):''}</div>`;
export function archive({plan,replace,dirty,mark,request,authorise,available,show}){
 let id=null,rev=0,name='',storedName='',meta=empty(),library=null,page=0,versions=null,cursor=0,registerRows=null,offset=0,compare='',saved=false,code='',generation=0;
 const clean=()=>{versions=null;registerRows=null;code=compare='';cursor=offset=0};
 function clear(){
  generation++;name=storedName='';id=null;rev=page=0;saved=false;meta=empty();library=null;clean();
  document.querySelector('#run-paper')?.remove()
 }
 const check=(n)=>{if(!available()||generation!==n)throw Error('Reopen the production planner.')};
 async function rpc(operation,run=id,expected=rev,payload=null){
  const n=generation;
  try{
   const result=await request('rpc/ai266_workshop',{operation,run,expected,payload});
   check(n);return result
  }catch(e){
   if(e.message.includes('newer revision'))throw Error('Check the current run and certificate list. A revision or unit number conflicts. Your working copy has been kept.');
   throw e
  }
 }
 function open(d,key=null,head=0,current=false){
  inspect(d);
  replace(d.plan,!current);
  clean();generation++;meta={brief:d.brief,category:d.category,profile:d.profile};id=key;rev=head;name=d.name;storedName=current?name:'';saved=current;
  show()
 }
 const warn=()=>!dirty()||confirm('Replace the current working plan? Save a private copy first if you need to keep changes.');
 const guard=()=>{if(!saved||!id||!rev||storedName!==name.trim())throw Error('Save or open a production revision first.')};
 function libraryView(){
  if(!library)return '';
  return `<section id="library266" class="box"><div class="line"><h3>Saved runs</h3>${btn('runClose','Close list')}</div>
  ${library.length?library.slice(0,50).map(x=>`<div class="line row"><b>${esc(x.title)}</b><small>V${esc(x.revision)} · ${esc(x.modified.slice(0,10))}</small>${btn('runRead','Open',x.id)}</div>`).join(''):'<p>No saved production plans yet.</p>'}
  ${pager('runList',page,library)}</section>`
 }
 function past(){
  if(!versions)return '';
  return `<section id="revisions266" class="box"><h3>Plan &amp; quote history</h3>
  <small>Compare a saved version with the applied material and quote settings, recalculated for today. Restoring a version creates a draft. Existing revisions stay intact.</small>
  ${versions.slice(0,50).map(x=>`<div class="line row"><b>V${esc(x.revision)} · ${esc(x.title)} · ×${esc(x.qty)}</b><small>${esc(x.created.slice(0,10))}</small>
   <div class="actions">${btn('runDiff','Compare',x.revision)}${btn('runRestore','Use as draft',x.revision)}</div></div>`).join('')}
  <div class="actions">${cursor?btn('runHistory','Latest'):''}${versions.length>50?btn('runHistory','Older',versions[49].revision):''}</div>${compare}</section>`
 }
 function view(){
  return `<section class="box stack" id="run-library">
  <div class="line"><div><span class="stamp">Private · workshop admins</span><h3>Production library</h3></div><b class="mint">${rev?'V'+rev+(saved?' · Saved':' · Working changes'):'Local draft'}</b></div>
  <div class="actions">${btn('runList','Open saved runs',0)}
  <form class="actions" data-do="runImport"><label>Harness brief or private run<input name="briefFile" type="file" required accept=".json,application/json"></label><button>Import</button></form>
  <a href="/lab/harness/" target="_blank" rel="noopener">Full harness ↗</a></div>
  ${meta.brief?`<details><summary>Harness brief · ${categories[meta.category]}</summary>${details(meta.brief)}<p>Check all listing IDs and physical dimensions. Cost each material below. Retail prices are excluded.</p></details>`:standalone}
  ${meta.profile.length?`<small>Inspection targets · ${meta.profile.map(r=>label(r.key,meta.category)+' '+display(r.key,r.nominal)).join(' · ')}</small>`:''}
  <form class="actions" data-do="runSave">${input('runName','Run name',name,'required maxlength="90" autocomplete="off"')}
  <button class="primary">${rev?'Save next revision':'Save new run'}</button>
  ${rev?btn('runCopy','Save as new run'):''}</form>
  <small>Apply each section before saving. Revisions contain material costs, quotes and inspection targets. Only authorised admins can open them. Avoid personal information.</small>
  <div id="draft-note" role="status" hidden></div>
  <div class="actions">${btn('runPaper','Print build sheet')}${btn('runBackup','Download full private run')}${rev?btn('runHistory','Quote & plan history')+btn('runRegister','Certificate history',0):''}</div>
  ${saved&&meta.profile.length?inspection(plan(),meta):'<small>Import a brief or set component targets and save a production revision to issue a certificate.</small>'}
  ${code?`<div class="box" id="issued266"><h3>Certificate issued</h3><code>${code}</code><div class="actions">${cardLink(code)}</div></div>`:''}
  ${registerRows?`<div id="registered266"><h3>Certificate history</h3>${register(registerRows)}${pager('runRegister',offset,registerRows)}</div>`:''}
  </section>${libraryView()}${past()}`
 }
 const thenScroll=selector=>{show();$(selector)?.scrollIntoView({block:'nearest'})};
 async function save(copy){
  const next=doc(plan(),name,meta);
  if(!confirm('Save “'+next.name+'” and all applied costs and supplier quotes for authorised admins?'))return;
  const key=copy?null:id,previous=copy?0:rev;
  const result=await rpc('save',key,previous,next);
  if(!isCode(result?.id)||key&&result.id!==key||result.revision!==previous+1)throw Error('Save unconfirmed. Reopen the library to check.');
  id=result.id;rev=result.revision;saved=true;library=null;name=storedName=next.name;clean();mark(false);show();tell('Production revision '+rev+' saved.')
 }
 const load=async(key,version=null)=>{
  const row=await rpc('read',key,version);
  if(row?.id!==key||!Number.isInteger(row.head)||row.head<1||row.revision!==(version||row.head))throw Error('Run revision unavailable.');
  inspect(row.content);return row
 };
 function inputChanged(el){
  if(el.name==='runName')name=el.value;
  if(el.name==='worksheet'){readBags(el,meta);return}
  const form=el.closest('form');
  if(form?.dataset.do==='runIssue'){
   if(!['inspected','functionTest','confirmed','common','bagSet'].includes(el.name))form.elements.confirmed.checked=false;
   preview(form,meta)
  }
 }
 function verifyChange(next){
  if(meta.brief)doc(next,name.trim()||'Untitled',meta);
  generation++;saved=false;compare='';code=''
 }
 const handlers={
  runTargets(d){
   if(meta.brief)return;
   const profile=individual(d.kind,d.kind==='bleed'?d.network:toInt(d.nominal),+d.count);
   meta={brief:null,category:d.kind,profile};verifyChange(plan());mark(true);show();tell('Inspection targets applied. Confirm the materials and save a revision.')
  },
  async runImport(d,form){
   const n=generation,f=d.briefFile;if(!f||f.size>450000)throw Error('Choose a brief or run up to 450 kB.');
   let parsed;
   try{parsed=JSON.parse(await f.text())}catch{throw Error('The selected file is unreadable.')}
   const imported=parsed?.format===title?inspect(parsed):null;
   const spec=imported?null:fromBrief(parsed,today());
   const next=imported||doc(spec.plan,categories[spec.category],spec);
   await authorise();check(n);
   if(!form.isConnected||!warn())return;
   open(next);tell(imported?'Private run restored as a new draft.':'Brief imported. Review each material and add your costs.')
  },
  runSave(d){name=d.runName;return save(false)},
  runCopy(){return save(true)},
  async runList(k){
   const list=await rpc('list',null,+k);
   if(!Array.isArray(list)||!list.every(row=>isCode(row.id)))throw Error('Production library unavailable.');
   page=+k;library=list;thenScroll('#library266')
  },
  runClose(){library=null;show()},
  async runRead(key){
   if(!library?.some(r=>r.id===key)||!warn())return;
   const row=await load(key);library=null;open(row.content,key,row.head,true);tell('Production run opened.')
  },
  async runHistory(k){
   if(!id)return;
   const rows=await rpc('history',id,+k||null);
   if(!Array.isArray(rows))throw Error('History unavailable.');
   versions=rows;cursor=+k;compare='';thenScroll('#revisions266')
  },
  async runRestore(k){
   if(!id||!warn())return;
   const row=await load(id,+k);if(row.head!==rev)throw Error('Run changed. Reopen the latest revision.');
   open(row.content,id,rev);tell('Version '+k+' restored as a draft. Save a new revision to retain it.')
  },
  async runDiff(k){
   if(!id)return;
   const row=await load(id,+k);
   compare=table(['Item','V'+k,'Applied now'],history(row.content.plan,plan(),today(),money),'Applied plan and quote differences');
   thenScroll('#revisions266 table')
  },
  async runPaper(){
   const n=generation;await authorise();check(n);
   const copy=document.createElement('div');copy.id='run-paper';copy.className='lab';
   copy.innerHTML=sheet(name,saved?rev:null,plan(),meta);
   document.body.append(copy);
   try{window.print()}finally{copy.remove()}
  },
  async runBackup(){
   const n=generation,full=doc(plan(),name||'Production draft',meta);
   await authorise();check(n);
   download('Apparition-production-private.json',JSON.stringify(full,null,2))
  },
  copyBags(k,button){applyBags(button.form,meta);preview(button.form,meta)},
  applyLimit(k,button){
   const f=button.form,v=f.elements.common;f.elements.confirmed.checked=false;
   if(!v.value||!v.reportValidity())return;
   for(const el of f.querySelectorAll('[name^=tol]'))if(!el.value)el.value=v.value;
   preview(f,meta)
  },
  async runIssue(d,form){
   guard();
   const {payload,result}=measure(meta,d);
   if(!payload.trace||!result.pass||!payload.confirmed||!payload.inspected||!payload.functionTest||!form.reportValidity())throw Error('Complete every inspection check.');
   if(!confirm('Issue a live certificate for unit '+payload.unit+' in “'+name+'”? The readings will be visible to anyone with the reference.'))return;
   const issued=await rpc('issue',id,rev,payload);
   if(!isCode(issued?.code))throw Error('Check certificate history before retrying.');
   code=issued.code;registerRows=null;thenScroll('#issued266');tell('Certificate issued for unit '+payload.unit+'.')
  },
  async runRegister(k){
   const records=await rpc('register',id,+k);
   if(!Array.isArray(records)||!records.every(r=>isCode(r.code)))throw Error('Inspection history unavailable.');
   registerRows=records;offset=+k;thenScroll('#registered266')
  },
  async runCard(key){
   if(!id||!isCode(key))return;
   const n=generation;
   const {receipt}=await import('./qr-card.mjs');check(n);
   const data=await request('rpc/ai266_verify',{code:key});check(n);
   const blob=await receipt(data,key);check(n);
   await authorise();check(n);
   download('Apparition-Verified-'+key+'.png',blob,'image/png')
  },
  async runWithdraw(key){
   if(!isCode(key)||!id)return;
   const reason=prompt('Private reason for withdrawing '+key+'? This permanently invalidates this reference.');
   if(!reason?.trim()||!confirm('Withdraw this certificate? A replacement will need a new reference.'))return;
   if(reason.length>160)throw Error('Use up to 160 characters.');
   const result=await rpc('revoke',id,rev,{code:key,reason});
   if(result?.revoked!==key)throw Error('Check the certificate history.');
   code='';registerRows=null;show();tell('Certificate withdrawn.')
  }
 };
 return {handlers,clear,view,inputChanged,verifyChange,get linked(){return !!meta.brief}}
}
