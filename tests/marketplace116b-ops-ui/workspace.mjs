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
  if(!response.ok){let error;try{error=(await response.json()).error;}catch{}throw Error(error||'Marketplace is unavailable.');}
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
  comparisons=[],compared=false,finances=null,importReceipts=[],
  financeReviews=new Map(),chosenFinance=new Map(),financeOutcomes=[],
  section=sections.find(x=>slug(x)===url.hash.slice(1))||'Overview',busy=false,open=true,lastAttempt=0;
 let privacyRows=null,privacyTriage=null,settingsState=null,settingsUnavailable=false;
 const selected=new Set(),selectedLocal=new Set(),requests=new Map(),settingsDrafts=new Map();
 const today=new Date(),date=new Date(today-14*86400000);
 let from=day(date.toISOString()),through=day(today.toISOString()),search='',filter='all',mappingEditing=null,openComparison=null;
 let financeFrom=from,financeThrough=through;
 const localFilter={q:'',from:'',through:'',status:'all'};
 const stamp=value=>value?new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'}).format(new Date(value)):'Unavailable';
 const el=(tag,value)=>{const node=document.createElement(tag);if(value!==undefined)node.textContent=String(value);return node;};
 const link=(label,href)=>{const node=el('a',label);node.href=href;return node;};
 const button=(label,fn,disabled=false)=>{const node=el('button',label);node.type='button';node.disabled=disabled;node.addEventListener('click',fn);return node;};
 const checkbox=(label,value,fn,disabled=false)=>{const input=el('input');input.type='checkbox';input.checked=value;input.disabled=disabled;input.setAttribute('aria-label',label);input.addEventListener('change',()=>fn(input.checked));return input;};
 const field=(label,type,value,fn)=>{const wrap=el('label',label),input=el('input');input.type=type;input.value=value;input.addEventListener('input',()=>fn(input.value));wrap.append(input);return wrap;};
 const select=(label,options,value,fn)=>{const wrap=el('label',label),input=el('select');for(const [key,label] of options){const option=el('option',label);option.value=key;input.append(option);}input.value=value;input.addEventListener('change',()=>fn(input.value));wrap.append(input);return wrap;};
 const group=(...nodes)=>{const div=el('div');div.className='market-toolbar';div.append(...nodes);return div;};
 const table=(head,records)=>{const wrap=el('div'),view=el('table'),thead=el('thead'),title=el('tr'),body=el('tbody');wrap.className='market-scroll';
  for(const h of head){const th=el('th',h);th.scope='col';title.append(th);}thead.append(title);view.append(thead,body);
  for(const record of records){const tr=el('tr');for(const content of record){const td=el('td');td.append(content?.nodeType?content:document.createTextNode(String(content??'Unavailable')));tr.append(td);}body.append(tr);}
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
  if(next==='Add new orders'&&overview?.connected&&!rows.length)await work(()=>loadOrders(false));
  if(next==='Sync existing orders'&&!local.length)await work(()=>loadLocals(0));
 }
 function dialog(title,nodes,buttons){
  const pane=el('dialog');pane.append(el('h2',title),...nodes,group(...buttons(pane)));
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
    el('p','Additional sending requires verified transactional eligibility. eBay Messages is available for permitted order updates.'),body,picked
  ],pane=>[button('Preview email template',()=>window.open('/admin/email-templates/','_blank','noopener,noreferrer')),
    button('Send selected dispatch emails',()=>{},true),button('Send later',async()=>{try{if(choice.size)await call('defer',{ids:[...choice]});pane.close();await refresh();}catch(error){message(error.message);}}),
    button('Close',()=>pane.close())]);
 }
 async function loadOrders(incremental){
  const result=await call('orders',{from:new Date(from+'T00:00:00Z').toISOString(),to:new Date(Math.min(Date.now(),Date.parse(through+'T00:00:00Z')+86400000)).toISOString(),incremental});
  rows=result.rows;ordersLoaded=true;for(const ref of [...selected])if(!rows.some(row=>row.ref===ref&&eligible(row)))selected.delete(ref);
  await refresh();
  if(result.dispatched)notificationDialog(result.dispatched);
  return rows.length+' eBay orders checked.';
 }
 const eligible=row=>env==='production'&&row.issue.length===0&&!row.local;
 function orderList(){
  const searchBar=field('Search orders','search',search,value=>{search=value;results();});
  const filters=select('Status',[['all','All returned'],['eligible','Eligible'],['blocked','Needs review'],['recorded','Already recorded']],filter,value=>{filter=value;results();});
  const wrap=el('div');
  content.append(group(field('From','date',from,v=>{from=v;}),field('Through','date',through,v=>{through=v;}),
   button('Retrieve orders',()=>work(()=>loadOrders(false)),busy||!overview?.connected),searchBar,filters,link('Enter manual marketplace order','/admin/orders/?new=external')),wrap);
  function results(){
   const filtered=rows.filter(row=>(filter==='all'||filter==='eligible'&&eligible(row)||filter==='blocked'&&row.issue.length&&!row.local||filter==='recorded'&&row.local)&&
    [row.ref,...row.lines.map(l=>l.title+' '+l.sku)].join(' ').toLowerCase().includes(search.toLowerCase()));
   const available=filtered.filter(eligible),chosen=rows.filter(row=>selected.has(row.ref)&&eligible(row));
   const all=checkbox('Select all displayed eligible orders',available.length>0&&available.every(row=>selected.has(row.ref)),value=>{for(const row of available)value?selected.add(row.ref):selected.delete(row.ref);results();},!available.length);
   wrap.replaceChildren(group(all,el('span','Select all displayed eligible orders'),
    el('span',chosen.length+' selected · '+money(chosen.reduce((n,row)=>n+row.cost,0))),
    button('Import selected orders',()=>confirmImport(chosen),busy||!overview?.commercialWriteApproved||!chosen.length||chosen.length>10)));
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
     row.lines.reduce((n,line)=>n+line.qty,0),money(row.cost),row.fulfilment,row.local?'Already recorded':row.issue.join(' · ')||'Eligible'])));
   if(importReceipts.length)wrap.append(table(['eBay order','Outcome'],importReceipts.map(row=>[row.ref,row.id?link(row.reference,'/admin/orders/?id='+encodeURIComponent(row.id)):row.error])));
  }
  results();
 }
 function confirmImport(rows){
  dialog('Import '+rows.length+' orders',[
   el('p','Selected order value '+money(rows.reduce((n,row)=>n+row.cost,0))),
   table(['Reference','Mapped inventory','Value'],rows.map(row=>[row.ref,row.lines.map(x=>x.qty+' × '+x.mapping.sku).join(', '),money(row.cost)]))
  ],pane=>[button('Cancel',()=>pane.close()),button('Confirm import',()=>{pane.close();void work(async()=>{
   const selection=rows.map(row=>{if(!requests.has(row.ref))requests.set(row.ref,inputId());return {ref:row.ref,fingerprint:row.fingerprint,requestId:requests.get(row.ref)};});
   importReceipts=(await call('import',{selection})).results;
   for(const row of importReceipts)if(row.id){selected.delete(row.ref);const target=rows.find(x=>x.ref===row.ref);target.local={id:row.id};}
   await refresh();return importReceipts.filter(row=>row.id).length+' orders recorded or already present.';
  });})]);
 }
 function applyFinancial({includeDifferences=false}={}){
  const selection=[];
  for(const [id,fields] of chosenFinance){
   const review=financeReviews.get(id);
   if(!review)continue;
   const subset=review.fields.filter(f=>fields.has(f.name)&&(f.state==='missing'||includeDifferences&&f.state==='different'));
   if(subset.length)selection.push({id,revision:review.revision,basis:review.basis,requestId:inputId(),
    fields:subset.map(({name,value,ids})=>({name,value,ids}))});
  }
  if(!selection.length){message('Select eligible financial changes first.');return;}
  const run=()=>work(async()=>{
   financeOutcomes=[];
   for(let first=0;first<selection.length;first+=20){
    const batch=selection.slice(first,first+20);
    financeOutcomes.push(...(await call('financeApply',{selection:batch,includeDifferences})).results);
    message(Math.min(first+batch.length,selection.length)+' of '+selection.length+' financial records processed.');
   }
   for(const item of financeOutcomes)if(item.outcome==='committed'){financeReviews.delete(item.id);chosenFinance.delete(item.id);}
   return financeOutcomes.filter(x=>x.outcome==='committed').length+' financial revisions saved.';
  });
  const list=table(['Order','Selected change','Previously recorded','eBay amount'],selection.flatMap(order=>{
   const review=financeReviews.get(order.id);
   return order.fields.map(f=>[review.ref,f.name,money(review.fields.find(x=>x.name===f.name).prior),money(f.value)]);
  }));
  dialog('Apply financial evidence',[
   el('p','Review the selected figures before saving.'),list
  ],pane=>[button('Cancel',()=>pane.close()),button('Confirm financial revisions',()=>{pane.close();void run();})]);
 }
 async function loadLocals(offset){
  const page=await call('locals',{...localFilter,offset});
  local=page.rows;localTotal=page.total??page.rows.length;localNext=page.next??null;localOffset=offset;
  return '';
 }
 const locallyEligible=row=>Boolean(row.external_reference);
 async function selectFiltered(){
  selectedLocal.clear();
  let offset=0;
  do{
   const page=await call('locals',{...localFilter,offset});
   for(const row of page.rows.filter(locallyEligible))selectedLocal.add(row.id);
   message(selectedLocal.size+' eligible orders selected.');
   if(page.next==null||page.next<=offset)break;
   offset=page.next;
  }while(open);
  return selectedLocal.size+' eligible orders selected across the filter.';
 }
 async function compareLocal(ids=[...selectedLocal]){
  comparisons=[];compared=false;
  for(let at=0;at<ids.length;at+=30){
   const result=await call('compare',{refs:ids.slice(at,at+30)});
   comparisons.push(...result.rows);
   message(comparisons.length+' of '+ids.length+' local orders reviewed.');
  }
  compared=true;await refresh();
  return comparisons.length+' local orders reviewed.';
 }
 function existing(){
  const records=local,eligiblePage=records.filter(locallyEligible);
  const searchBar=field('Search references','search',localFilter.q,v=>{localFilter.q=v;});
  searchBar.querySelector('input').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void work(()=>loadLocals(0));}});
  content.append(group(searchBar,field('From','date',localFilter.from,v=>{localFilter.from=v;}),field('Through','date',localFilter.through,v=>{localFilter.through=v;}),
   select('Reconciliation status',[['all','All statuses'],['unchecked','Not checked'],['evidence','Evidence retrieved'],['attention','Requires attention'],['missing','Missing reference']],localFilter.status,v=>{localFilter.status=v;}),
   button('Apply filters',()=>work(async()=>{selectedLocal.clear();return loadLocals(0);}),busy)));
  const compareButton=button('Retrieve matching eBay orders',()=>work(compareLocal),busy||!overview?.connected||!selectedLocal.size);
  content.append(group(compareButton,
   button('Select eligible orders on this page',()=>{eligiblePage.forEach(row=>selectedLocal.add(row.id));render();},busy||!eligiblePage.length),
   button('Select all filtered eligible orders',()=>work(selectFiltered),busy||!localTotal),
   button('Clear order selection',()=>{selectedLocal.clear();render();},busy||!selectedLocal.size),
   el('span',selectedLocal.size+' selected · '+localTotal+' filtered')));
  if(records.length)content.append(table(['Select','Order','eBay reference','Date','Reconciliation'],
   records.map(row=>[checkbox('Compare '+row.reference,selectedLocal.has(row.id),value=>{value?selectedLocal.add(row.id):selectedLocal.delete(row.id);render();},!locallyEligible(row)),
    link(row.reference,'/admin/orders/?id='+encodeURIComponent(row.id)),row.external_reference,day(row.order_date),row.reconciliation||'Not checked'])));
  else content.append(el('p','No local eBay orders match the filters.'));
  if(localOffset||localNext!==null)content.append(group(
   button('Previous page',()=>work(()=>loadLocals(Math.max(0,localOffset-60))),busy||!localOffset),
   button('Next page',()=>work(()=>loadLocals(localNext)),busy||localNext===null)));
  content.append(group(
   button('Select all eligible financial changes',()=>{for(const [id,review] of financeReviews)chosenFinance.set(id,new Set(review.fields.filter(f=>['missing','different'].includes(f.state)).map(f=>f.name)));render();},busy||!financeReviews.size),
   button('Accept missing financial information',()=>applyFinancial(),busy||!financeReviews.size),
   button('Accept selected differences',()=>applyFinancial({includeDifferences:true}),busy||!financeReviews.size),
   button('Retain existing values',()=>{chosenFinance.clear();render();message('Selections cleared.');},busy||!financeReviews.size)));
  if(financeOutcomes.length)content.append(table(['Order','Outcome'],financeOutcomes.map(row=>[local.find(x=>x.id===row.id)?.reference||row.id,row.outcome||row.error])));
  if(compared){
   const matched=comparisons.filter(row=>row.provider),unmatched=comparisons.length-matched.length;
   content.append(el('p',matched.length+' matched · '+matched.filter(row=>row.provider.cost!==row.local.total_pence||row.provider.postage!==row.local.delivery_pence).length+' with differences · '+unmatched+' unreturned'));
  }else content.append(el('p',overview?.connected?'Select orders to compare their details.':'Provider comparison opens after seller connection.'));
  for(const row of comparisons){
   const {local,provider}=row;
   const body=el('div');
   body.append(link('Open '+local.reference,'/admin/orders/?id='+encodeURIComponent(local.id)));
   if(provider)body.append(table(['Field','Apparition','eBay','Difference','Treatment'],[
    ['Buyer total',local.total_pence,provider.cost],['Product income',local.subtotal_pence,provider.base],['Postage income',local.delivery_pence,provider.postage]
   ].map(([name,current,value])=>[name,money(current),money(value),value===null?'Unavailable':money(value-current),value===null?'Await evidence':current===value?'Matches':'Review'])));
   if(provider){
    const review=financeReviews.get(local.id),selectedFields=chosenFinance.get(local.id)??new Set();
    body.append(button('Compare signed financial evidence',()=>work(async()=>{
     openComparison=local.id;financeReviews.set(local.id,await call('financeCompare',{id:local.id}));
     return 'Financial comparison loaded.';
    }),busy||!overview?.signing));
    if(review)body.append(table(['Select','Financial field','Apparition','eBay','Difference','Treatment'],review.fields.map(f=>[
      checkbox('Apply '+f.name+' to '+local.reference,selectedFields.has(f.name),value=>{value?selectedFields.add(f.name):selectedFields.delete(f.name);chosenFinance.set(local.id,selectedFields);},!['missing','different'].includes(f.state)),
      f.name,money(f.prior),money(f.value),f.prior===null||f.value===null?'—':money(f.value-f.prior),f.reason||f.state
    ])));
   }
   if(!provider)body.append(el('p','eBay returned no record for this exact reference. Check its format or API history.'));
   const panel=details(local.reference+' · '+(provider?'Matched':'Unreturned'),body);
   if(openComparison===local.id)panel.open=true;
   content.append(panel);
  }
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
  const cards=el('div'),summary=el('dl'),automation=overview?.automation??[],retrieval=automation.find(r=>r.operation==='Order retrieval');
  cards.className='market-cards';summary.className='market-connection';
  for(const [label,count,target] of [
   ['New eligible orders',ordersLoaded?rows.filter(eligible).length:'Unavailable','Add new orders'],
   ['Orders requiring attention',overview?.connected&&overview?.sync?.last_success?overview.issueCount:'Unavailable','Requires attention'],
   ['Financial reconciliation',compared?comparisons.length:'Unavailable','Sync existing orders'],
   ['Pending dispatch notifications',overview?.notifications?.length??'Unavailable','Dispatch']
  ]){
   const card=button('',()=>go(target),busy);card.append(el('span',label),el('strong',count??'Unavailable'));cards.append(card);
  }
  for(const [label,value] of [
   ['Seller',overview?.seller||'Connection pending'],['Marketplace','EBAY_GB · '+env],['Last successful retrieval',stamp(overview?.sync?.last_success)],
   ['Next scheduled retrieval',retrieval?.enabled?stamp(retrieval.next_due):'Disabled'],['Financial signing',overview?.signing?'Configured':'Unavailable'],
   ['Automation',automation.length?automation.filter(r=>r.enabled).length+' of '+automation.length+' enabled':'Unavailable']
  ]){
   const term=el('div');term.append(el('dt',label),el('dd',value));summary.append(term);
  }
  content.append(group(button('Add new orders',()=>go('Add new orders'),busy),button('Sync existing orders',()=>go('Sync existing orders'),busy),
   button('Sync now',()=>work(()=>loadOrders(true)),busy||!overview?.connected)),cards,summary);
 }
 function attention(){
  const issues=overview?.issues??[];
  if(!issues.length){
   content.append(el('p',overview?.connected?'No unresolved exceptions are recorded for this seller.':'Provider exceptions will appear after connection and retrieval.'));return;
  }
  const localLink=issue=>link('Open local order','/admin/orders/?id='+encodeURIComponent(issue.issue_key.split(':')[1]||''));
  content.append(table(['Reference','Issue','Status','Resolution'],issues.map(issue=>{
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
    if(type==='financial')actions.append(button('Review financial difference',async()=>{
     const id=issue.issue_key.split(':')[1];
     openComparison=id;await go('Sync existing orders');
     await work(async()=>{await compareLocal([id]);financeReviews.set(id,await call('financeCompare',{id}));return 'Financial comparison loaded.';});
    },busy||!overview?.connected));
   }else actions.append(button(type==='provider'?'Retry order retrieval':'Review provider order',()=>go('Add new orders'),busy));
   actions.append(button('Dismiss with reason',()=>{
    let reason='';
    dialog('Dismiss exception',[field('Reason','text','',v=>{reason=v;})],pane=>[button('Back',()=>pane.close()),button('Dismiss',()=>{
     if(reason.trim().length<5){pane.querySelector('input').focus();return;}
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
     if(!confirmed||!/^PRIV-[A-Z0-9]{4,60}$/.test(reference)){pane.querySelector('input').focus();return;}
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
   env=v;window.sessionStorage.setItem('marketplace116-env',v);overview=null;privacyRows=null;privacyTriage=null;settingsState=null;settingsUnavailable=false;rows=[];ordersLoaded=false;local=[];comparisons=[];compared=false;finances=null;
   financeReviews.clear();chosenFinance.clear();selected.clear();selectedLocal.clear();settingsDrafts.clear();void work(refresh);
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
  content.append(table(['Operation','Enabled','Interval','Last success','Next run','Status','Action'],
   (settingsState?.automation??[]).map(row=>{
    const form=settingsDrafts.get(row.operation)??{operation:row.operation,enabled:row.enabled,minutes:row.minutes,revision:row.revision};
    settingsDrafts.set(row.operation,form);
    const interval=select('Minutes for '+row.operation,[[5,'5 min'],[10,'10 min'],[15,'15 min'],[30,'30 min'],[60,'60 min']],form.minutes,v=>{form.minutes=Number(v);});
    interval.querySelector('select').disabled=busy||env!=='production';
    return [names[row.operation]||row.operation,
     checkbox('Enable '+row.operation,form.enabled,v=>{form.enabled=v;},busy||env!=='production'||!row.canEnable&&!row.enabled),interval,
     stamp(row.last_success),row.enabled?stamp(row.next_due):'Disabled',
     row.last_error||(!row.canEnable?'Awaiting approved provider capability':row.enabled?'Scheduled':'Disabled'),
     button('Save '+row.operation,()=>work(async()=>{await call('settings',{setting:form});settingsDrafts.delete(row.operation);await refresh();return 'Automation preference saved.';}),busy||env!=='production')];
   })));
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
  await refresh();if(section==='Sync existing orders')await loadLocals(0);
  if(section==='Add new orders'&&overview?.connected)return loadOrders(false);
  return '';
 });
 return {lock(){open=false;controller.abort();root.replaceChildren();},destroy(){this.lock();}};
}
