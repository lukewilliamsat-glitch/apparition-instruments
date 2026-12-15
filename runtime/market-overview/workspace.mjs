import {controls} from '../panels.mjs?v=1';
import {createFinancialRepository} from '../orders/financial-record.mjs?build=nexus-b1-integrity';
import {preview} from '../orders/nexus.mjs?build=nexus-autonomy';
import {historyWindows} from './history.mjs?build=marketplace116a';
import {publicBackendConfig} from '../../backend/public-config.mjs?build=sentinel77a-c1';
import {boundedJSON} from '../command/bounded-json.mjs?build=sentinel77a-c1';

const sections=['Overview','Add new orders','Sync existing orders','Product mappings','Requires attention','Dispatch','Finances','Activity','Privacy','Settings'];
const cash=new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'});
const money=v=>Number.isSafeInteger(v)?cash.format(v/100):'Unavailable';
const day=v=>v?String(v).slice(0,10):'Unavailable';
const slug=v=>v.toLowerCase().replaceAll(' ','-');
const inputId=()=>crypto.randomUUID();

export function createClient(auth,endpoint=publicBackendConfig.url,fetcher=fetch){
 return async(action,data={},signal)=>{
  const timeout=AbortSignal.timeout(70000);
  const lifetime=signal?AbortSignal.any([timeout,signal]):timeout;
  const token=await auth.accessToken({signal:lifetime,bounded:true});
  const response=await fetcher(endpoint+'/functions/v1/marketplace116',{method:'POST',credentials:'omit',redirect:'error',
   headers:{Authorization:'Bearer '+token,apikey:publicBackendConfig.publishableKey,'Content-Type':'application/json'},
   body:JSON.stringify({action,...data}),signal:lifetime});
  if(!response.ok){
   let error;
   try{error=(await response.json()).error;}catch{}
   const problem=new Error(error||(response.status===401?'Sign in again to continue.':'Marketplace is temporarily unavailable.'));
   problem.status=response.status;
   throw problem;
  }
  return boundedJSON(response,850000,{signal:lifetime});
 };
}

export async function mountAdminWorkspace({document,auth,services}){
 const root=document.querySelector('[data-marketplace]'),client=services?.marketplace||createClient(auth);
 return mountMarketplace({document,root,client});
}
export function mountMarketplace({document,root,client}){
 const window=document.defaultView,controller=new AbortController();
 const url=new URL(window.location.href),callback=url.searchParams.get('code'),consentState=url.searchParams.get('state');
 if(callback||consentState||url.searchParams.has('error')){
  for(const key of ['code','state','error','error_description','expires_in'])url.searchParams.delete(key);
  window.history.replaceState(null,'',url.href);
 }
 let env=sessionValue(),overview=null,rows=[],ordersLoaded=false,local=[],localTotal=0,localNext=null,localOffset=0,
  finances=null,importReceipts=[],importBatch=[],
  section=sections.find(x=>slug(x)===url.hash.slice(1))||'Overview',busy=false,open=true,lastAttempt=0;
 let privacyRows=null,privacyTriage=null,settingsState=null,settingsUnavailable=false;
 const selected=new Set(),selectedLocal=new Set(),settingResults=new Map();
 const today=new Date(),date=new Date(today-14*86400000);
 let from=day(date.toISOString()),through=day(today.toISOString()),search='',filter='all',mappingEditing=null;
 let financeFrom=from,financeThrough=through;
 const localFilter={q:'',from:'',through:'',status:'all'};
 const stamp=value=>value?new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'}).format(new Date(value)):'Unavailable';
 const el=(tag,value)=>{const node=document.createElement(tag);if(value!==undefined)node.textContent=String(value);return node;};
 const link=(label,href)=>{const node=el('a',label);node.href=href;return node;};
 function bind(node,event,fn){
  node.addEventListener(event,async event=>{
   try{await fn(event);}
   catch(error){
    if(!open)return;
    const alert=node.closest('dialog')?.querySelector('[role="alert"]');
    const failure=error instanceof Error&&error.message?' '+error.message:'';
    if(alert)alert.textContent='This action could not be completed.'+failure;
    else message('This action could not be completed.'+failure);
   }
  });
 }
 const button=(label,fn,disabled=false)=>{const node=el('button',label);node.type='button';node.disabled=disabled;bind(node,'click',fn);return node;};
 const checkbox=(label,value,fn,disabled=false)=>{const input=el('input');input.type='checkbox';input.checked=value;input.disabled=disabled;input.setAttribute('aria-label',label);bind(input,'change',()=>fn(input.checked));return input;};
 const field=(label,type,value,fn)=>{const wrap=el('label',label),input=el('input');input.type=type;input.value=value;bind(input,'input',()=>fn(input.value));wrap.append(input);return wrap;};
 const select=(label,options,value,fn)=>{const wrap=el('label',label),input=el('select');input.setAttribute('aria-label',label);for(const [key,label] of options){const option=el('option',label);option.value=key;input.append(option);}input.value=value;bind(input,'change',()=>fn(input.value));wrap.append(input);return wrap;};
 const group=(...nodes)=>{const div=el('div');div.className='market-toolbar';div.append(...nodes);return div;};
 const table=(head,records)=>{const wrap=el('div'),view=el('table'),thead=el('thead'),title=el('tr'),body=el('tbody');wrap.className='market-scroll';
  for(const h of head){const th=el('th',h);th.scope='col';title.append(th);}thead.append(title);view.append(thead,body);
  for(const record of records){const tr=el('tr');for(const [index,content] of record.entries()){
   const td=el('td'), caption=el('span',head[index]), value=el('div');caption.className='market-cell-caption';caption.setAttribute('aria-hidden','true');
   value.append(content?.nodeType?content:document.createTextNode(String(content??'Unavailable')));
   td.append(caption,value);tr.append(td);
  }body.append(tr);}
  wrap.append(view);return wrap;};
 const details=(caption,content)=>{const item=el('details');item.append(el('summary',caption),content);return item;};
 const status=el('p');status.className='market-status';status.setAttribute('role','status');
 const heading=el('h1','Marketplace'),tabs=el('nav'),content=el('section');
 const shell=el('div');shell.className='market-layout';tabs.className='market-tabs';tabs.setAttribute('aria-label','Marketplace sections');
 shell.append(heading,tabs,status,content);root.replaceChildren(shell);
 function sessionValue(){try{return window.sessionStorage.getItem('marketplace116-env')==='sandbox'?'sandbox':'production';}catch{return 'production';}}
 function message(value){if(open)status.textContent=value;}
 const call=(action,data={})=>client(action,{...data,env},controller.signal);
 async function refreshSettings(){
  try{settingsState=await call('settingsStatus');settingsUnavailable=false;}
  catch(error){settingsState=null;settingsUnavailable=true;throw error;}
  finally{if(open)render();}
 }
 async function refresh(){
  if(section==='Settings'){await refreshSettings();return;}
  overview=await call('overview');if(open)render();
 }
 async function work(fn){if(busy||!open)return;busy=true;const n=++lastAttempt;message('Working…');render();
  try{const result=await fn();if(n===lastAttempt)message(result??'');}
  catch(error){if(n===lastAttempt)message(error.message);}
  finally{busy=false;if(open)render();}
 }
 async function go(next){
  section=next;window.history.replaceState(null,'','#'+slug(next));render();
  if(next==='Settings'){await work(refreshSettings);return;}
  if(!overview&&next!=='Privacy'){await work(refresh);}
  if(next==='Add new orders'&&overview?.connected)await work(async()=>{
   if(!rows.length)await loadOrders(false);
   if(env==='production')await refreshImportReceipts();
  });
  if(next==='Sync existing orders')await work(async()=>{await loadLocals(localOffset);await restoreSync();});
 }
 function dialog(title,nodes,buttons){
  const pane=el('dialog'),heading=el('h2',title),alert=el('p'),body=el('div'),footer=group(...buttons(pane));
  heading.id='market-dialog-title';pane.setAttribute('aria-labelledby',heading.id);
  alert.setAttribute('role','alert');body.className='market-dialog-body';footer.classList.add('market-dialog-actions');
  body.append(...nodes,alert);pane.append(heading,body,footer);
  pane.addEventListener('close',()=>pane.remove(),{once:true});shell.append(pane);pane.showModal();return pane;
 }
 function notificationDialog(count){
  const queue=overview?.notifications??[],choice=new Set(),body=el('div'),picked=el('p');
  const rerender=()=>{body.replaceChildren(
    group(checkbox('Select all notifications',queue.length>0&&queue.every(row=>choice.has(row.order_id)),value=>{for(const row of queue)value?choice.add(row.order_id):choice.delete(row.order_id);rerender();}),el('span','Select all for review')),
    table(['Select','Order','Status','Communication'],queue.map(row=>[checkbox('Review '+row.reference,choice.has(row.order_id),value=>{value?choice.add(row.order_id):choice.delete(row.order_id);rerender();}),
      link(row.reference,'/admin/orders/?id='+encodeURIComponent(row.order_id)),row.status,'Use eBay Messages'])));
    picked.textContent=choice.size+' selected for review';};
  rerender();
  dialog(count?'Dispatch synchronisation complete':'Dispatch notifications',[
    el('p',count?count+' newly dispatched order'+(count===1?'':'s'):queue.length+' pending for review'),
    el('p','Use eBay Messages for permitted order updates. Direct dispatch emails are unavailable for this marketplace.'),body,picked
  ],pane=>[link('Preview email template','/admin/email-templates/'),button('Send later',async()=>{
     if(!choice.size){pane.querySelector('[role="alert"]').textContent='Select at least one notification first.';return;}
     await call('defer',{ids:[...choice]});pane.close();await refresh();message('Selected notifications deferred.');
    }),button('Close',()=>pane.close())]);
 }
 async function loadOrders(incremental){
  const start=Date.parse(from+'T00:00:00Z'),end=Math.min(Date.now(),Date.parse(through+'T00:00:00Z')+86400000);
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end||end-start>90*86400000)throw Error('Choose a valid order date range of up to 90 days.');
  const result=await call('orders',{from:new Date(start).toISOString(),to:new Date(end).toISOString(),incremental});
  rows=result.rows;ordersLoaded=true;for(const ref of [...selected])if(!rows.some(row=>row.ref===ref&&eligible(row)))selected.delete(ref);
  await refresh();
  if(result.dispatched)notificationDialog(result.dispatched);
  return rows.length+' eBay orders checked.';
 }
 const importIssues=row=>row.commercial?.issues??['Refresh eBay retrieval to review this order.'];
 const eligible=row=>env==='production'&&overview?.manualImportReady&&importIssues(row).length===0&&!row.local;
 const importErrors={
  'stock-review':'Choose whether historical stock was already accounted for.',
  'provider-unavailable':'eBay order evidence was unavailable. Retrieve the orders and try again.',
  'missing-order':'eBay did not return this exact order. Verify the external reference.',
  'review-changed':'Order evidence or its mapping changed. Retrieve the order and review it again.',
  'staging-failed':'The order evidence could not be saved. Retrieve the order and try again.',
  'retry-after-check':'No commit was recorded for this attempt. Retrieve the order and retry if it remains eligible.',
  'stock-busy':'Stock is busy. Refresh availability and retry.',
  'insufficient-stock':'There is insufficient available stock. Review the shared stock in IRONCLAD.',
  'privacy-review':'Review the linked account privacy case before retrying.',
  'transaction-rejected':'The order transaction was rolled back. Review the mapping, available stock and financial evidence.'
 };
 function markRecorded(receipts){
  for(const result of receipts){
   if(!result.id)continue;
   const row=rows.find(x=>x.ref===result.ref);
   if(row)row.local={id:result.id};
   selected.delete(result.ref);
  }
 }
 async function refreshImportReceipts(){
  const {results}=await call('importReceipts');
  if(!Array.isArray(results))throw Error('Saved import outcomes could not be loaded.');
  importReceipts=results;
  const saved=new Map(results.map(row=>[row.requestId,row]));
  importBatch=importBatch.map(row=>saved.get(row.requestId)??row);
  markRecorded(results);
 }
 function importSummary(receipts){
  const count=state=>receipts.filter(x=>x.state===state).length;
  return [receipts.length+' selected',count('imported')+' imported',count('existing')+' already recorded',
   count('failed')+' failed',count('pending')+' unconfirmed',count('unattempted')+' not attempted'].join(' · ');
 }
 function importOutcome(row){
  if(row.state==='imported')return 'Imported';
  if(row.state==='existing')return 'Already recorded';
  if(row.state==='unattempted')return 'Not attempted';
  if(row.state==='pending')return 'Outcome unconfirmed. Check saved outcomes and retrieve the order before retrying.';
  return importErrors[row.code]??'Requires review before retrying.';
 }
 function orderList(){
  const searchBar=field('Search orders','search',search,value=>{search=value;results();});
  const filters=select('Status',[['all','All returned'],['eligible','Eligible'],['blocked','Needs review'],['recorded','Already recorded']],filter,value=>{filter=value;results();});
  const wrap=el('div');
  content.append(group(field('From','date',from,v=>{from=v;}),field('Through','date',through,v=>{through=v;}),
   button('Retrieve orders',()=>work(()=>loadOrders(false)),busy||!overview?.connected),searchBar,filters,link('Enter manual marketplace order','/admin/orders/?new=external')),wrap);
  function results(){
   const filtered=rows.filter(row=>(filter==='all'||filter==='eligible'&&eligible(row)||filter==='blocked'&&importIssues(row).length&&!row.local||filter==='recorded'&&row.local)&&
    [row.ref,...row.lines.map(l=>l.title+' '+l.sku)].join(' ').toLowerCase().includes(search.toLowerCase()));
   const available=filtered.filter(eligible),chosen=rows.filter(row=>selected.has(row.ref)&&eligible(row));
   const all=checkbox('Select all displayed eligible orders',available.length>0&&available.every(row=>selected.has(row.ref)),value=>{for(const row of available)value?selected.add(row.ref):selected.delete(row.ref);results();},!available.length);
   wrap.replaceChildren(group(all,el('span','Select all displayed eligible orders'),
    el('span',chosen.length+' selected · '+money(chosen.reduce((n,row)=>n+row.cost,0))),
    button('Import selected orders',()=>confirmImport(chosen),busy||!overview?.manualImportReady||!chosen.length)));
   if(!filtered.length){
    const empty=el('div');empty.className='market-empty';
    empty.append(el('p',overview?.connected?(ordersLoaded?'No orders match this range or filter.':'Retrieve eBay orders to start.'):
     'Order retrieval requires a connected eBay seller.'));
    if(!overview?.connected)empty.append(button('Open Settings',()=>go('Settings')));
    wrap.append(empty);
   }
   else wrap.append(table(['Select','eBay order','Date','Products and mapping','Qty','Amount','Fulfilment','Eligibility'],
    filtered.map(row=>[checkbox('Select '+row.ref,selected.has(row.ref),value=>{value?selected.add(row.ref):selected.delete(row.ref);results();},!eligible(row)),
     row.local?link(row.ref,'/admin/orders/?id='+encodeURIComponent(row.local.id)):row.ref,day(row.date),
     row.lines.map(line=>line.title+' · '+(line.variation?line.variation+' · ':'')+(line.mapping.sku||line.mapping.issue||'Mapping')).join(' / '),
     row.lines.reduce((n,line)=>n+line.qty,0),money(row.cost),row.fulfilment,row.local?'Already recorded':importIssues(row).join(' · ')||(row.commercial.mode==='historical'?'Eligible for historical import':'Eligible for active fulfilment')])));
   const receipts=importBatch.length?importBatch:importReceipts;
   if(env==='production'&&overview?.connected)wrap.append(button('Check saved import outcomes',()=>work(refreshImportReceipts),busy));
   if(importBatch.length)wrap.append(el('p',importSummary(importBatch)));
   if(receipts.length)wrap.append(table(['eBay order','Outcome','Apparition order','Recorded'],receipts.map(row=>
    [row.ref,importOutcome(row),row.id?link(row.reference,'/admin/orders/?id='+encodeURIComponent(row.id)):'—',row.at?stamp(row.at):'—'])));
  }
  results();
 }
 function confirmImport(chosen){
  const stockOptions=[['review','Requires review'],['accounted','Stock already accounted for'],['deduct','Stock not accounted for — deduct now']];
  let batchStock='review';
  const decisions=new Map();
  const historic=chosen.filter(row=>row.commercial.mode==='historical');
  const nodes=[el('p',chosen.length+' orders · '+money(chosen.reduce((n,row)=>n+row.cost,0)))];
  if(historic.length)nodes.push(select('Historical stock treatment',stockOptions,'review',v=>{batchStock=v;}),
   el('p','Historical fulfilments will be recorded as completed. Choose the stock treatment for the batch or for individual orders.'));
  nodes.push(table(['Reference','Mapped inventory','Value','Stock treatment'],chosen.map(row=>[row.ref,
   row.lines.map(x=>x.qty+' × '+x.mapping.sku).join(', '),money(row.cost),row.commercial.mode==='historical'?
    select('Stock for '+row.ref,[['batch','Use batch choice'],...stockOptions],'batch',v=>{v==='batch'?decisions.delete(row.ref):decisions.set(row.ref,v);}):'Deduct through IRONCLAD'])));
  dialog('Review selected orders',nodes,pane=>[button('Cancel',()=>pane.close()),button('Confirm import',()=>{pane.close();void work(async()=>{
   const selection=chosen.map(row=>({
    ref:row.ref,fingerprint:row.commercial.fingerprint,requestId:inputId(),
    stock:row.commercial.mode==='new'?'deduct':decisions.get(row.ref)??batchStock
   }));
   importBatch=selection.map(({ref,requestId})=>({ref,requestId,state:'unattempted'}));
   for(let at=0;at<selection.length;at+=3){
    const slice=selection.slice(at,at+3),ids=new Set(slice.map(row=>row.requestId));
    importBatch=importBatch.map(row=>ids.has(row.requestId)?{...row,state:'pending'}:row);
    try{
     const batch=await call('importCommercial',{selection:slice});
     if(!Array.isArray(batch.results))throw Error('The import receipt was unavailable.');
     const updated=new Map(batch.results.map(row=>[row.requestId,row]));
     importBatch=importBatch.map(row=>updated.get(row.requestId)??row);
     markRecorded(batch.results);
    }catch{
     await refreshImportReceipts().catch(()=>{});
     if(importBatch.some(row=>ids.has(row.requestId)&&row.state==='pending'))break;
    }
    message(importSummary(importBatch));
   }
   await refresh();
   return importSummary(importBatch);
  });})]);
 }
 async function loadLocals(offset){
  if(offset===0)appliedSyncFilters={...localFilter};
  const page=await call('syncList',{...appliedSyncFilters,offset});
  local=await preview(page.rows,createFinancialRepository({auth}));localTotal=page.total;localNext=page.next??null;localOffset=offset;
 }
 let syncReceipt=null,syncRun=null,appliedSyncFilters={...localFilter};
 async function restoreSync(){
  if(!overview?.connected||env!=='production')return;
  const {active}=await call('syncActive');
  syncRun=active?.run??null;
  if(active)syncReceipt=active;
 }
 const syncLabels={unchecked:'Awaiting first sync',updated:'Updated',current:'Up to date',attention:'Requires attention',missing:'Missing eBay reference'};
 const syncMetrics=[['checked','Orders checked'],['matched','Orders matched'],['updated','Orders updated'],
  ['unchanged','Already up to date'],['fields','Financial fields updated'],['attention','Require attention'],
  ['unavailable','Provider information unavailable'],['failed','Failed operations']];
 async function synchronise(ids){
  if(!syncRun)syncRun=(await call('syncStart',ids?{ids}:{...appliedSyncFilters})).run;
  const accepted=await call('syncBackground',{run:syncRun});
  let stalls=0,elapsed=0;
  if(accepted.done||accepted.expired)syncReceipt=accepted;
  else do{
   syncReceipt=await call(accepted.background?'syncProgress':'syncStep',{run:syncRun});
   if(syncReceipt.done||syncReceipt.expired)break;
   message((syncReceipt.phase??'Synchronising')+' · '+syncReceipt.checked+' of '+syncReceipt.orders+' orders processed'+
    (syncReceipt.observed!==undefined?' · '+syncReceipt.observed+' eBay lookups completed':''));
   stalls=syncReceipt.waiting||syncReceipt.retry?stalls+1:0;
   if(stalls>=4||elapsed>=86)return 'Synchronisation paused. Use Resume synchronisation to continue the same run.';
   if(accepted.background||stalls){await new Promise(resolve=>setTimeout(resolve,2000));elapsed+=2;}
  }while(open);
  if(syncReceipt.expired){syncRun=null;return 'This run expired. Completed changes are retained. Select orders or start a new filtered run.';}
  if(!syncReceipt.done)return 'Synchronisation paused. Resume the same run to continue.';
  syncRun=null;await loadLocals(localOffset);await refresh();
  return 'Synchronisation finished.';
 }
 function orderSyncHistory(row){
  const panel=el('details'),body=el('div');panel.append(el('summary','Audit history'),body);
  let loaded=false;
  panel.addEventListener('toggle',async()=>{
   if(!panel.open||loaded)return;
   loaded=true;body.replaceChildren(el('p','Loading synchronisation history…'));
   try{
    const {rows}=await call('syncHistory',{id:row.id});body.replaceChildren();
    if(!rows.length)body.append(el('p','No synchronisation history.'));
    for(const {finished_at,outcome,provider} of rows){
     const entry=el('details');entry.append(el('summary',new Date(finished_at).toLocaleString('en-GB')+' · '+(outcome.issues?.length?syncLabels.attention:syncLabels[outcome.state]??'Checked')));
     if(provider?.ref){
      entry.append(el('p',[provider.payment,provider.fulfilment,provider.cancellation].filter(Boolean).map(status=>status.toLowerCase().replaceAll('_',' ')).join(' · ')));
      for(const item of provider.tracking??[])entry.append(el('p',[item.carrier,item.tracking,item.shippedAt].filter(Boolean).join(' · ')));
     }
     if(outcome.changes?.length)entry.append(table(['Field','Previous','Verified value'],outcome.changes.map(x=>[x.field,money(x.previous),x.summary??money(x.value)])));
     for(const [label,value] of Object.entries(outcome.fieldStatus??{}))entry.append(el('p',label[0].toUpperCase()+label.slice(1)+' · '+value));
     for(const issue of outcome.issues??[])entry.append(el('p',issue));
     body.append(entry);
    }
   }catch(error){loaded=false;body.replaceChildren(el('p',error.message));}
  });
  return panel;
 }
 function existing(){
  const apply=()=>work(async()=>{selectedLocal.clear();await loadLocals(0);});
  const searchBar=field('Search orders','search',localFilter.q,v=>{localFilter.q=v;});
  searchBar.querySelector('input').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();void apply();}});
  content.append(group(searchBar,field('From','date',localFilter.from,v=>{localFilter.from=v;}),
   field('Through','date',localFilter.through,v=>{localFilter.through=v;}),
   select('Synchronisation status',[['all','All statuses'],...Object.entries(syncLabels)],localFilter.status,v=>{localFilter.status=v;}),
   button('Apply filters',apply,busy)));
  const disabled=busy||!overview?.connected||env!=='production';
  content.append(syncRun?group(button('Resume synchronisation',()=>work(()=>synchronise()),disabled)):group(
   button('Synchronise all orders',()=>work(()=>synchronise()),disabled||!localTotal),
   button('Synchronise selected orders',()=>work(()=>synchronise([...selectedLocal])),disabled||!selectedLocal.size),
   el('span',selectedLocal.size+' selected · '+localTotal+' within filters')));
  if(syncReceipt)content.append(table(['Result','Count'],syncMetrics.map(([key,label])=>[label,String(syncReceipt[key]??0)])));
  if(local.length)content.append(table(['Select','Order','eBay reference','Date','Status','Last synchronised','Current ECLIPSE contribution','History'],local.map(row=>[
   checkbox('Select '+row.reference,selectedLocal.has(row.id),value=>{value?selectedLocal.add(row.id):selectedLocal.delete(row.id);render();},busy),
   link(row.reference,'/admin/orders/?id='+encodeURIComponent(row.id)),row.external_reference||'—',day(row.order_date),
   syncLabels[row.sync_state]??syncLabels.unchecked,row.synchronised_at?new Date(row.synchronised_at).toLocaleString('en-GB'):'—',
   row.nexusPreview,orderSyncHistory(row)])));
  else content.append(el('p','No existing eBay orders match these filters.'));
  if(localOffset||localNext!==null)content.append(group(
   button('Previous page',()=>work(()=>loadLocals(Math.max(0,localOffset-60))),busy||!localOffset),
   button('Next page',()=>work(()=>loadLocals(localNext)),busy||localNext===null)));
 }
  function maps(){
  const rows=overview?.catalogue??[],overrides=overview?.mappings??[],names=overview?.mappingNames??{};
  const editable={listing:'',sku:'',target:'',kind:'component',active:true,variationId:'',revision:0};
  const values=mappingEditing??editable;
  const matches=el('div'),form=el('div'),selector=el('select'),optionNote=el('p');
  let q='',productQuery='',searchGeneration=0;
  selector.setAttribute('aria-label','Apparition catalogue product');
  function choices(products=[]){
   const current=names[values.target]||products.find(x=>x.id===values.target);
   const items=current&&!products.some(r=>r.id===current.id)?[current,...products]:products;
   selector.replaceChildren(...[['','Choose a product'],...items.map(p=>[p.id,p.name+' · '+p.sku+(p.category?' · '+p.category:'')])].map(([key,label])=>Object.assign(el('option',label),{value:key})));
   selector.value=values.target;
  }
  const find=async()=>{
   const ticket=++searchGeneration;
   optionNote.textContent='Searching catalogue…';
   try{const result=await call('products',{kind:values.kind,q:productQuery});if(ticket!==searchGeneration||!form.isConnected)return;
    choices(result.rows);optionNote.textContent=result.rows.length?'':'No matching products.';
   }catch(error){if(ticket===searchGeneration)optionNote.textContent=error.message;}
  };
  const productInput=field('Search product name, SKU or category','search','',v=>{productQuery=v;});
  productInput.querySelector('input').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void find();}});
  const selectedLabel=el('label','Apparition product');selectedLabel.append(selector);
  selector.addEventListener('change',()=>{values.target=selector.value;});
  const activeLabel=el('label','Active');activeLabel.append(checkbox('Mapping active',values.active,v=>{values.active=v;}));
  form.append(group(field('eBay listing ID','text',values.listing,v=>{values.listing=v;}),
   field('eBay seller SKU','text',values.sku,v=>{values.sku=v;}),
   field('Verified variation ID','text',values.variationId||'',v=>{values.variationId=v;}),
   select('Product type',[['component','Component'],['assembly','Fixed assembly']],values.kind,v=>{values.kind=v;values.target='';void find();})),
   group(productInput,button('Search catalogue',find,busy),selectedLabel,activeLabel,
    button('Save mapping',()=>work(async()=>{await call('mapping',{mapping:values});mappingEditing=null;await refresh();return 'Mapping saved.';}),!overview?.connected||busy)),optionNote);
  const editor=details(mappingEditing?'Edit mapping':'Create mapping',form);
  editor.open=!!mappingEditing;
  editor.addEventListener('toggle',()=>{if(editor.open)void find();});
  content.append(group(field('Search mappings','search',q,v=>{q=v.toLowerCase();paint();})),matches,editor);
  const ebayListing=value=>{
   if(!/^[0-9]{6,20}$/.test(value))return el('span',value);
   return Object.assign(link(value,'https://www.ebay.co.uk/itm/'+value),{rel:'noopener noreferrer',target:'_blank'});
  };
  const edit=row=>{
   mappingEditing={...editable,listing:row.listing,sku:row.sku,target:row.target,kind:row.kind||'component',
    active:row.active!==false,revision:row.revision??0,variationId:row.variation_id??''};
   render();
  };
  function paint(){
   const entries=[...rows.map(row=>({...row,default:true})),...overrides];
   matches.replaceChildren(table(['Apparition product','eBay listing','eBay seller SKU','Apparition SKU','Units per sale','Status','Actions'],
    entries.filter(r=>[...Object.values(r),names[r.target]?.name,names[r.target]?.sku].join(' ').toLowerCase().includes(q)).map(r=>{
     const chosen=names[r.target]??{},mechanism=el('div');
     mechanism.append(el('p','Inventory ID '+r.target),el('p','Historical alias '+(r.alias||'None recorded')),
      el('p','Variation '+(r.variation_id||'Unverified')),el('p','Version '+(r.revision||'Catalogue')),
      ...(r.issue?[el('p',r.issue)]:[]));
     return [chosen.name||'Catalogue name unavailable',ebayListing(r.listing),r.sku,chosen.sku||'Unavailable',r.units||1,
      r.active===false?'Disabled':r.issue||'Mapped',group(button('Edit mapping',()=>edit(r),busy||!!r.issue),details('Mapping details',mechanism))];
    })));
  }
  choices();paint();
 }
 function financial(){
  content.append(group(field('From transaction date','date',financeFrom,v=>{financeFrom=v;}),field('Through transaction date','date',financeThrough,v=>{financeThrough=v;}),
   button('Read signed transactions and payouts',()=>work(async()=>{
    const end=Math.min(Date.now(),Date.parse(financeThrough+'T00:00:00Z')+86400000-1);
    const slices=historyWindows(financeFrom+'T00:00:00Z',new Date(end).toISOString());
    const transactions=new Map(),payouts=new Map();
    for(const [index,window] of slices.entries()){
     const result=await call('finances',window);
     result.transactions.forEach(row=>transactions.set(row.id,row));result.payouts.forEach(row=>payouts.set(row.id,row));
     finances={transactions:[...transactions.values()],payouts:[...payouts.values()],complete:index+1===slices.length};
     message((index+1)+' of '+slices.length+' date windows retrieved.');
    }
    return 'Signed financial evidence retrieved.';
   }),busy||!overview?.connected||!overview?.signing)));
  if(!finances){content.append(el('p',overview?.signing?'Choose transaction dates within the available five-year history.':'UK Finances signing and seller consent are required.'));return;}
  if(!finances.complete)content.append(el('p','Partial retrieval. The displayed evidence covers completed windows.'));
  content.append(table(['Transaction','Order','Class','Amount','Direction','Payout'],
   finances.transactions.map(t=>[t.id,t.ref||'—',t.type,money(t.amount),t.direction||'—',t.payout||'—'])),
   table(['Payout','Date','Amount','Status'],finances.payouts.map(p=>[p.id,day(p.at),money(p.amount),p.status])));
 }
 function dashboard(){
  const {node,box,icon,card,period}=controls(document),o=overview;
  const board=node('div',null,'cp-board cp-market'),cards=node('div',null,'cp-wide cp-grid'),health=box('Marketplace health','cp-wide');
  const auto=o?.automation??[],retrieval=auto.find(r=>r.operation==='Order retrieval');
  const route=(label,target)=>button(label,()=>go(target),busy);
  for(const [title,n,key,target,tone] of [
   ['New eligible orders',ordersLoaded&&o?.connected&&o.manualImportReady?rows.filter(eligible).length:null,'package','Add new orders'],
   ['Orders requiring attention',o?.connected&&o.sync?.last_success?o.issueCount:null,'alert','Requires attention',o?.issueCount>0?'amber':''],
   ['Pending dispatch notifications',o?.notifications?.length,'truck','Dispatch'],
   ['Financial reconciliation',syncReceipt?.checked==null?'Open workspace':syncReceipt.checked+' checked','layers','Sync existing orders'],
   ['Automation enabled',auto.length?auto.filter(r=>r.enabled).length+' of '+auto.length:null,'pulse','Settings']
  ]){
   const item=card(title,n,key,tone,'button');item.type='button';item.disabled=busy;bind(item,'click',()=>go(target));cards.append(item)
  }
  const systems=node('div',null,'cp-grid');
  for(const [title,key] of [['Order retrieval','Order retrieval'],['Order import','Order import'],['Product mappings','maps'],['Dispatch synchronisation','Dispatch'],['Financial retrieval','Financial retrieval']]){
   const row=auto.find(a=>a.operation===key),tile=box(),maps=o?.mappings;
   let status='Unavailable',notes=[];
   if(key==='maps'&&Array.isArray(maps)){
    status=maps.filter(m=>m.active===true).length+' active overrides';notes.push('Saved product mappings')
   }else if(row){
    status=row.enabled?(row.last_error?'Review required':'Scheduled'):row.canEnable===false?'Awaiting capability':'Disabled';
    if(!o.connected&&row.enabled)status='Connection required';
    notes.push('Last success · '+stamp(row.last_success),'Next run · '+(row.enabled?stamp(row.next_due):'Disabled'));
    if(row.last_error)tile.classList.add('amber');
    else if(row.enabled&&row.last_success&&o.connected)tile.classList.add('green')
   }
   tile.append(node('strong',title),node('span',status,'cp-badge'),...notes.map(t=>node('small',t)));systems.append(tile)
  }
  health.append(systems);
  function panel(title,target,cls){
   const pane=box('',cls),head=node('div',null,'cp-row');
   head.append(node('h3',title),route('View all ↗',target));pane.append(head);return pane
  }
  const issues=panel('Requires attention','Requires attention','cp-issues'),audit=panel('Recent Marketplace activity','Activity','cp-audit'),evidence=panel('Financial evidence','Finances','cp-evidence');
  if(Array.isArray(o?.issues)&&o.issues.length)attention(issues,o.issues.slice(0,3));
  else issues.append(node('small',o?.connected&&o.sync?.last_success&&o.issueCount===0?'No unresolved exceptions.':'Exception details unavailable.'));
  const preview=node('div'),filter=period(range=>{
   const history=(o?.activity??[]).filter(r=>{
    if(!Number.isFinite(Date.parse(r.at)))return false;
    const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(r.at));
    return date>=range.from&&date<=range.to
   }).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,6);
   preview.replaceChildren(history.length?table(['When','Action','Details'],history.map(r=>{
    const action=node('span',String(r.action).replace(/[-_]/g,' '));action.title=r.action;
    const details=Object.entries(r.data??{}).filter(([,v])=>typeof v!=='object').map(([k,v])=>k+' '+v).join(' · ');
    return [stamp(r.at),action,details||'—']
   })):node('small',o?.activity?'No matching events in the recent feed.':'Activity unavailable.'))
  });
  audit.append(node('small','Filter recent activity only'),filter,preview);
  if(finances){
   evidence.append(node('small',(finances.complete?'Retrieved transactions':'Partial retrieval')+' · Reconciliation tracked separately'));
   evidence.append(table(['Transaction','Class','Amount','Direction'],finances.transactions.slice(0,4).map(t=>[t.id,t.type,money(t.amount),t.direction||'—'])))
  }else evidence.append(node('small','No signed transactions loaded in this session. Open Finances to retrieve evidence.'));
  const quick=box('Quick actions','cp-quick');
  for(const [name,target,key] of [['Add new orders','Add new orders','plus'],['Sync existing orders','Sync existing orders','pulse'],['Review mappings','Product mappings','layers'],['Open finances','Finances','file'],['Open dispatch','Dispatch','truck'],['Settings','Settings','arrow']]){
   const a=route(name,target);a.prepend(icon(key));quick.append(a)
  }
  const sync=button('Sync now',()=>work(()=>loadOrders(true)),busy||!o?.connected);
  sync.prepend(icon('pulse'));quick.append(sync);
  const strip=box('','cp-wide cp-grid');
  for(const [title,v] of [['Seller',o?.seller],['Marketplace','EBAY_GB · '+env],['Last successful retrieval',stamp(o?.sync?.last_success)],['Next scheduled retrieval',!retrieval?'Unavailable':retrieval.enabled?stamp(retrieval.next_due):'Disabled'],['Financial signing',o?.signing?'Configured':'Unavailable']]){
   const cell=node('div');cell.append(node('small',title),node('strong',v||'Unavailable'));strip.append(cell)
  }
  board.append(cards,health,issues,audit,quick,evidence,strip);content.append(board)
 }
 function attention(target=content,issues=overview?.issues??[]){
  if(!issues.length){
   content.append(el('p',overview?.connected?'No unresolved exceptions are recorded for this seller.':'Provider exceptions will appear after connection and retrieval.'));return;
  }
  const localLink=issue=>link('Open local order','/admin/orders/?id='+encodeURIComponent(issue.issue_key.split(':')[1]||''));
  target.append(table(['Reference','Issue','Status','Resolution'],issues.map(issue=>{
   const type=issue.kind,allocation=/matched|allocat|stock/i.test(issue.detail);
   const actions=group();
   if(type==='mapping'&&!allocation){
    actions.append(button('Resolve mapping',async()=>{
     const [listing,sku]=issue.detail.split(' · ');mappingEditing={listing,sku:sku==='No seller SKU'?'':sku,target:'',kind:'component',active:true,revision:0,variationId:''};
     await go('Product mappings');
    },busy));
   }else if(allocation)actions.append(link('Review inventory and measurements','/admin/ironclad/'));
   else if(type==='financial'||type==='local-order'){
    actions.append(localLink(issue));
    if(type==='financial')actions.append(button('Review synchronisation',()=>go('Sync existing orders'),busy));
   }else actions.append(button(type==='provider'?'Retry order retrieval':'Review provider order',()=>go('Add new orders'),busy));
   actions.append(button('Dismiss with reason',()=>{
    let reason='';
    dialog('Dismiss exception',[field('Reason','text','',v=>{reason=v;})],pane=>[button('Back',()=>pane.close()),button('Dismiss',()=>{
     if(reason.trim().length<5){pane.querySelector('[role="alert"]').textContent='Enter a reason of at least five characters.';pane.querySelector('input').focus();return;}
     pane.close();void work(async()=>{await call('dismiss',{key:issue.issue_key,reason:reason.trim()});await refresh();return 'Exception dismissed.';});
    })]);
   },busy));
   return [issue.ref||'Seller connection',issue.detail,type==='financial'?'Financial review':type==='provider'?'Retrieval blocked':'Review required',actions];
  })));
 }
 function privacyCases(){
  if(env!=='production'){content.append(el('p','Account-deletion cases are available in Production.'));return;}
  const loadCases=async()=>{
   const result=await call('privacyCases');privacyRows=result.rows;privacyTriage=result.triage??null;
   return 'Privacy cases loaded.';
  };
  content.append(el('p','Review verified deletion deliveries by account evidence and age.'),
    group(button('Refresh privacy cases',()=>work(loadCases),busy),link('Open the privacy review procedure','https://github.com/lukewilliamsat-glitch/apparition-instruments/blob/engineering/marketplace116b-phase-a/docs/operations/marketplace116b/PHASE-A.md#private-cases-and-erasure')));
  if(!privacyRows){content.append(el('p','Load the private case list to see its current state.'));return;}
  if(privacyTriage){
   const entry=privacyTriage;
   content.append(table(['Pending','Order evidence','Limited identifiers','Unlinked, coverage incomplete','Legacy orders without account evidence','Oldest pending'],
    [[entry.pending,entry.hasOrderEvidence,entry.thinIdentity,entry.unlinkedCoverageIncomplete,entry.legacyOrdersWithoutAccountEvidence,stamp(entry.oldest)]]),
    el('p','Unlinked cases remain open while account coverage is incomplete. The table below shows the most recent cases.'));
  }
  if(!privacyRows.length){content.append(el('p','No signed cases received.'));return;}
  content.append(table(['Received','Case','Status','Known matches','Action'],privacyRows.map(row=>{
   const action=row.test_candidate?button('Close confirmed provider test',()=>{
    let confirmed=false,reference='';
    dialog('Confirm the eBay test notification',[
     el('p','Match the receipt time to the test you sent through eBay. An unmatched case can be genuine.'),
     field('Internal privacy reference','text','',v=>{reference=v.trim();}),
     group(checkbox('I matched this case to the test sent from eBay',false,v=>{confirmed=v;}),
      el('label','I matched this case to the test sent from eBay'))
    ],pane=>[button('Cancel',()=>pane.close()),button('Confirm test',()=>{
     if(!confirmed||!/^PRIV-[A-Z0-9]{4,60}$/.test(reference)){pane.querySelector('[role="alert"]').textContent='Enter a valid PRIV reference and confirm the evidence first.';pane.querySelector('input').focus();return;}
     pane.close();
     void work(async()=>{
      await call('privacyCloseTest',{caseId:row.caseId,reference,confirmed:true});
      await loadCases();settingsState=null;return 'Confirmed provider test closed.';
     });
    })]);
   },busy):el('span',row.outcome==='pending_review'||!row.outcome?'Review under the privacy procedure':'Closed');
   return [stamp(row.arrived_at),row.caseId.slice(0,12),row.outcome??'pending_review',row.matched_count,action];
  })));
 }
 function settings(){
  const controls=group(select('Environment',[['production','Production'],['sandbox','Sandbox']],env,v=>{
   env=v;window.sessionStorage.setItem('marketplace116-env',v);overview=null;privacyRows=null;privacyTriage=null;settingsState=null;settingsUnavailable=false;rows=[];ordersLoaded=false;local=[];localOffset=0;localTotal=0;localNext=null;syncReceipt=null;syncRun=null;finances=null;
   selected.clear();selectedLocal.clear();settingResults.clear();void work(refresh);
  }),button('Connect or reauthorise eBay',()=>work(async()=>{const {url}=await call('connect');window.location.assign(url);}),busy||!settingsState?.configured));
  const connectionMessage=!settingsState
   ?settingsUnavailable?'Marketplace connection and automation settings could not be loaded.':'Loading Marketplace settings…'
   :settingsState.configured
    ?settingsState.connected?'Seller consent expires '+day(settingsState.expiresAt):'Seller consent is required.'
    :env==='production'&&!settingsState.privacyTestVerified?'Confirm the signed eBay test under Privacy before connecting.'
    :!settingsState.privacyRuntimeConfigured?'The eBay deletion callback configuration is unavailable.'
    :'Production OAuth application, seller or RuName configuration is unavailable.';
  content.append(controls,el('p',connectionMessage));
  if(!settingsState){if(settingsUnavailable)content.append(button('Retry Marketplace settings',()=>work(refreshSettings),busy));return;}
  if(env==='production'){
   content.append(group(button('Review privacy cases',()=>go('Privacy')),
    button('Verify UK seller connection',()=>work(async()=>{
     const r=await call('verifyConnection');
     return 'Verified UK seller '+r.seller+'.';
    }),busy||!settingsState?.connected)));
  }
  const names={'Dispatch':'Dispatch synchronisation','Listing stock':'Listing stock synchronisation'};
  const cards=el('div');cards.className='market-automation';
  for(const row of settingsState.automation){
   const card=el('article'),title=names[row.operation]??row.operation;
   const previous=settingResults.get(row.operation);
   const pending=previous?.kind==='saving',disabled=busy||pending||env!=='production';
   const interval=select('Minutes for '+row.operation,[[5,'5 min'],[10,'10 min'],[15,'15 min'],[30,'30 min'],[60,'60 min']],
    pending?previous.minutes:row.minutes,v=>saveSetting(row,{minutes:Number(v)}));
   interval.querySelector('select').disabled=disabled;
   const toggle=checkbox('Enable '+row.operation,pending?previous.enabled:row.enabled,v=>saveSetting(row,{enabled:v}),disabled||!row.canEnable&&!row.enabled);
   const toggleLabel=el('label',row.enabled?'Enabled':'Disabled');toggleLabel.prepend(toggle);
   const state=el('p',row.canEnable?row.enabled?'Scheduled':'Disabled':'Awaiting provider capability');
   state.className='market-automation-state';
   const feedback=el('p',previous?.message??'');feedback.setAttribute('role','status');
   card.append(el('h3',title),state,group(toggleLabel,interval),
    el('p','Last success · '+stamp(row.last_success)),
    el('p','Next run · '+(row.enabled?stamp(row.next_due):'Disabled')),feedback);
   if(row.last_error)card.append(el('p',row.last_error));
   cards.append(card);
  }
  content.append(cards);
 }
 async function saveSetting(row,change){
  if(env!=='production'||settingResults.get(row.operation)?.kind==='saving')return;
  const previous=settingsState,setting={operation:row.operation,enabled:row.enabled,minutes:row.minutes,revision:row.revision,...change};
  settingResults.set(row.operation,{...setting,kind:'saving',message:'Saving…'});render();
  try{
   const result=await call('settings',{setting});
   const actual=await call('settingsStatus');
   const saved=actual.automation.find(item=>item.operation===row.operation);
   if(env!=='production'||!open)return;
   settingsState=actual;
   if(!saved||saved.minutes!==setting.minutes||saved.enabled!==setting.enabled||saved.revision!==result.setting.revision)
    throw Error('The server returned a different value. Review the refreshed configuration and try again.');
   settingResults.set(row.operation,{kind:'saved',message:'Saved'});
  }catch(error){
   if(env!=='production'||!open)return;
   const actual=await call('settingsStatus').catch(()=>null);
   if(env!=='production'||!open)return;
   settingsState=actual??settingsState??previous;
   settingResults.set(row.operation,{kind:'error',message:'Unable to save. '+error.message});
  }finally{if(open&&section==='Settings')render();}
 }
 function render(){
  tabs.replaceChildren();
  for(const name of sections){const item=button(name,()=>go(name),busy);if(name===section)item.setAttribute('aria-current','page');tabs.append(item);}
  content.replaceChildren(el('h2',section));
  switch(section){
   case 'Overview':dashboard();break;
   case 'Add new orders':orderList();break;
   case 'Sync existing orders':existing();break;
   case 'Product mappings':maps();break;
   case 'Requires attention':attention();break;
   case 'Dispatch':content.append(group(button('Dispatch notifications',()=>notificationDialog(0),busy),link('Open Orders & Fulfilment','/admin/orders/')),
    el('p','Outbound dispatch updates require validated eBay write permissions. Packing and dispatch are managed in Orders.'));break;
   case 'Finances':financial();break;
   case 'Activity':content.append(table(['When','Action','Details'],(overview?.activity??[]).map(r=>[r.at,r.action,Object.entries(r.data??{}).filter(([,v])=>typeof v!=='object').map(([k,v])=>k+' '+v).join(' · ')])));break;
   case 'Privacy':privacyCases();break;
   case 'Settings':settings();break;
  }
 }
 render();void work(async()=>{
  if(callback&&consentState){
   section='Settings';
   try{await call('callback',{code:callback,state:consentState});}
   catch(error){await refreshSettings().catch(()=>{});throw error;}
  }
  await refresh();if(section==='Sync existing orders'){await loadLocals(0);await restoreSync();}
  if(section==='Add new orders'&&overview?.connected){
   const result=await loadOrders(false);
   if(env==='production')await refreshImportReceipts();
   return result;
  }
  return '';
 });
 return {lock(){open=false;controller.abort();root.replaceChildren();},destroy(){this.lock();}};
}
