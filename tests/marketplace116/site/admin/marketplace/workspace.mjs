import {publicBackendConfig} from '../../backend/public-config.mjs?build=sentinel77a-c1';
import {boundedJSON} from '../command/bounded-json.mjs?build=sentinel77a-c1';

const sections=['Overview','Add new orders','Sync existing orders','Product mappings','Investigations','Dispatch','Finances','Activity','Settings'];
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
 let env=sessionValue(),overview=null,rows=[],local=[],comparisons=[],finances=null,orderIssues=new Set(),importReceipts=[],
  financeReviews=new Map(),chosenFinance=new Map(),financeOutcomes=[],
  section=sections.find(x=>slug(x)===url.hash.slice(1))||'Overview',busy=false,open=true,lastAttempt=0;
 const selected=new Set(),requests=new Map();
 const today=new Date(),date=new Date(today-14*86400000);
 let from=day(date.toISOString()),through=day(today.toISOString()),search='',filter='all',mappingEditing=null;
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
 const heading=el('h1','MARKETPLACE'),tabs=el('nav'),content=el('section');
 const shell=el('div');shell.className='market-layout';tabs.className='market-tabs';tabs.setAttribute('aria-label','Marketplace sections');
 shell.append(heading,tabs,status,content);root.replaceChildren(shell);
 function sessionValue(){try{return window.sessionStorage.getItem('marketplace116-env')==='sandbox'?'sandbox':'production';}catch{return 'production';}}
 function message(value){if(open)status.textContent=value;}
 const call=(action,data={})=>client(action,{...data,env},controller.signal);
 async function refresh(){overview=await call('overview');if(open)render();}
 async function work(fn){if(busy||!open)return;busy=true;const n=++lastAttempt;message('Working…');render();
  try{const result=await fn();if(n===lastAttempt)message(result??'');}
  catch(error){if(n===lastAttempt)message(error.message);}
  finally{busy=false;if(open)render();}
 }
 async function go(next){
  section=next;window.history.replaceState(null,'','#'+slug(next));render();
  if(next==='Add new orders'&&overview?.connected&&!rows.length)await work(()=>loadOrders(false));
  if(next==='Sync existing orders'&&!local.length)await work(async()=>{local=(await call('locals')).rows;return '';});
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
  rows=result.rows;for(const ref of [...selected])if(!rows.some(row=>row.ref===ref&&eligible(row)))selected.delete(ref);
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
   button('Retrieve orders',()=>work(()=>loadOrders(false)),busy||!overview?.connected),searchBar,filters),wrap);
  function results(){
   const filtered=rows.filter(row=>(filter==='all'||filter==='eligible'&&eligible(row)||filter==='blocked'&&row.issue.length&&!row.local||filter==='recorded'&&row.local)&&
    [row.ref,...row.lines.map(l=>l.title+' '+l.sku)].join(' ').toLowerCase().includes(search.toLowerCase()));
   const available=filtered.filter(eligible),chosen=rows.filter(row=>selected.has(row.ref)&&eligible(row));
   const all=checkbox('Select all displayed eligible orders',available.length>0&&available.every(row=>selected.has(row.ref)),value=>{for(const row of available)value?selected.add(row.ref):selected.delete(row.ref);results();},!available.length);
   wrap.replaceChildren(group(all,el('span','Select all displayed eligible orders'),
    el('span',chosen.length+' selected · '+money(chosen.reduce((n,row)=>n+row.cost,0))),
    button('Import selected orders',()=>confirmImport(chosen),busy||!chosen.length||chosen.length>10)));
   if(!filtered.length)wrap.append(el('p',overview?.connected?'No orders in this view.':'Connect the eBay seller in Settings.'));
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
  const blocked=selection.length>20;
  const run=()=>work(async()=>{
   financeOutcomes=(await call('financeApply',{selection,includeDifferences})).results;
   for(const item of financeOutcomes)if(item.outcome==='committed'){financeReviews.delete(item.id);chosenFinance.delete(item.id);}
   return financeOutcomes.filter(x=>x.outcome==='committed').length+' financial revisions saved.';
  });
  const list=table(['Order','Selected change','Previously recorded','eBay amount'],selection.flatMap(order=>{
   const review=financeReviews.get(order.id);
   return order.fields.map(f=>[review.ref,f.name,money(review.fields.find(x=>x.name===f.name).prior),money(f.value)]);
  }));
  dialog('Apply financial evidence',[
   el('p',blocked?'Select at most 20 orders.':'Review the selected figures before saving.'),list
  ],pane=>[button('Cancel',()=>pane.close()),button('Confirm financial revisions',()=>{pane.close();void run();},blocked)]);
 }
 function existing(){
  const checks=new Set();
  const records=local.slice(0,100);
  const compareButton=button('Retrieve matching eBay orders',()=>work(async()=>{
   comparisons=(await call('compare',checks.size?{refs:[...checks]}:{})).rows;return comparisons.length+' local orders reviewed.';
  }),busy||!overview?.connected);
  content.append(group(compareButton,button('Refresh local orders',()=>work(async()=>{local=(await call('locals')).rows;return '';}),busy),
   button('Select all eligible changes',()=>{for(const [id,review] of financeReviews)chosenFinance.set(id,new Set(review.fields.filter(f=>['missing','different'].includes(f.state)).map(f=>f.name)));render();},busy||!financeReviews.size),
   button('Accept missing financial information',()=>applyFinancial(),busy||!financeReviews.size),
   button('Accept selected differences',()=>applyFinancial({includeDifferences:true}),busy||!financeReviews.size),
   button('Retain existing values',()=>{chosenFinance.clear();render();message('Selections cleared.');},busy||!financeReviews.size)));
  if(financeOutcomes.length)content.append(table(['Order','Outcome'],financeOutcomes.map(row=>[local.find(x=>x.id===row.id)?.reference||row.id,row.outcome||row.error])));
  if(records.length)content.append(details('Choose local orders (up to 30)',table(['Select','Order','Reference','Date'],
   records.map(row=>[checkbox('Compare '+row.reference,false,value=>{value?checks.add(row.id):checks.delete(row.id);compareButton.disabled=checks.size>30||!overview?.connected;}),
    link(row.reference,'/admin/orders/?id='+encodeURIComponent(row.id)),row.external_reference,day(row.order_date)]))));
  const matched=comparisons.filter(row=>row.provider),unmatched=comparisons.length-matched.length;
  content.append(el('p',matched.length+' matched · '+matched.filter(row=>row.provider.cost!==row.local.total_pence||row.provider.postage!==row.local.delivery_pence).length+' with differences · '+unmatched+' unreturned'));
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
     financeReviews.set(local.id,await call('financeCompare',{id:local.id}));
     return 'Financial comparison loaded.';
    }),busy||!overview?.signing));
    if(review)body.append(table(['Select','Financial field','Apparition','eBay','Difference','Treatment'],review.fields.map(f=>[
      checkbox('Apply '+f.name+' to '+local.reference,selectedFields.has(f.name),value=>{value?selectedFields.add(f.name):selectedFields.delete(f.name);chosenFinance.set(local.id,selectedFields);},!['missing','different'].includes(f.state)),
      f.name,money(f.prior),money(f.value),f.prior===null||f.value===null?'—':money(f.value-f.prior),f.reason||f.state
    ])));
   }
   if(!provider)body.append(el('p','eBay returned no record for this exact reference. Check its format or API history.'));
   content.append(details(local.reference+' · '+(provider?'Matched':'Unreturned'),body));
  }
 }
 function maps(){
  const rows=overview?.catalogue??[],overrides=overview?.mappings??[];
  let q='';
  const matches=el('div');
  const form=el('form'),values=mappingEditing||{listing:'',sku:'',target:'',kind:'component',active:true,revision:0};
  const active=checkbox('Mapping active',values.active,v=>{values.active=v;});
  form.append(group(field('Listing ID','text',values.listing,v=>values.listing=v),field('Seller SKU','text',values.sku,v=>values.sku=v),
   field('Local inventory ID','text',values.target,v=>values.target=v),
   select('Product type',[['component','Component'],['assembly','Fixed assembly']],values.kind,v=>values.kind=v),
   active,el('span','Active'),button('Save mapping',()=>work(async()=>{await call('mapping',{mapping:values});mappingEditing=null;await refresh();return 'Mapping saved.';}),!overview?.connected||busy)));
  content.append(group(field('Search mappings','search',q,v=>{q=v.toLowerCase();paint();})),matches,details('Create or edit mapping',form));
  function paint(){matches.replaceChildren(table(['Listing','Canonical SKU','Legacy SKU','Local inventory','Units','Status'],rows.filter(r=>Object.values(r).join(' ').toLowerCase().includes(q)).map(r=>[
   r.listing,r.sku,r.alias||'—',link(r.target,'/admin/?edit=component&component='+encodeURIComponent(r.target)),r.units,r.issue||'Verified catalogue match'])),
   table(['Listing','Seller SKU','Local record','Version','Action'],overrides.map(r=>[r.listing,r.sku,r.target,r.revision,button(r.active?'Edit active mapping':'Edit disabled mapping',()=>{
    mappingEditing={...r};render();content.querySelector('details').open=true;
   })])));}
  paint();
 }
 function financial(){
  content.append(group(button('Read signed transactions and payouts',()=>work(async()=>{finances=await call('finances');return 'Signed financial evidence retrieved.';}),busy||!overview?.connected||!overview?.signing)));
  if(!finances){content.append(el('p',overview?.signing?'Retrieve the last 14 days of transactions and payouts.':'UK Finances signing key and seller consent are required.'));return;}
  content.append(table(['Transaction','Order','Class','Amount','Direction','Payout'],
   finances.transactions.map(t=>[t.id,t.ref||'—',t.type,money(t.amount),t.direction||'—',t.payout||'—'])),
   table(['Payout','Date','Amount','Status'],finances.payouts.map(p=>[p.id,day(p.at),money(p.amount),p.status])));
 }
 function render(){
  tabs.replaceChildren();
  for(const name of sections){const item=button(name,()=>go(name),busy);if(name===section)item.setAttribute('aria-current','page');tabs.append(item);}
  content.replaceChildren(el('h2',section));
  switch(section){
   case 'Overview':content.append(el('p',(overview?.seller||'Seller connection pending')+' · EBAY_GB · '+env),
    group(button('Add new orders',()=>go('Add new orders'),busy),button('Sync existing orders',()=>go('Sync existing orders'),busy),
     button('Sync now',()=>work(()=>loadOrders(true)),busy||!overview?.connected)),
    table(['Metric','Status'],[['Last order read',overview?.sync?.last_success??'Pending'],['Next scheduled read','Disabled'],
     ['New eligible orders',rows.filter(eligible).length],['Requires order review',rows.filter(r=>!r.local&&r.issue.length).length],
     ['Local comparisons',comparisons.length],['Pending dispatch notification review',overview?.notifications?.length??0],
     ['Stock updates','Disabled'],['Financial read',overview?.signing?'Signing configured':'Signing unavailable']]));break;
   case 'Add new orders':orderList();break;
   case 'Sync existing orders':existing();break;
   case 'Product mappings':maps();break;
   case 'Investigations':{
    const issues=[...rows.filter(r=>!r.local&&r.issue.length).map(r=>[r.ref,r.issue.join(' · ')]),...comparisons.filter(r=>!r.provider).map(r=>[r.local.external_reference||r.local.reference,'Exact eBay reference unreturned'])];
    content.append(table(['Reference','Issue','Select'],issues.map(([ref,issue])=>[ref,issue,checkbox('Investigate '+ref,orderIssues.has(ref),v=>v?orderIssues.add(ref):orderIssues.delete(ref))])),
     button('Record investigation selection',()=>work(async()=>{await call('investigate',{refs:[...orderIssues]});orderIssues.clear();await refresh();return 'Investigation recorded in Activity.';}),busy));break;}
   case 'Dispatch':content.append(group(button('Dispatch notifications',()=>notificationDialog(0),busy),link('Open Orders & Fulfilment','/admin/orders/')),
    el('p','Outbound dispatch updates require validated eBay write permissions. Packing and dispatch are managed in Orders.'));break;
   case 'Finances':financial();break;
   case 'Activity':content.append(table(['When','Action','Details'],(overview?.activity??[]).map(r=>[r.at,r.action,Object.entries(r.data??{}).filter(([,v])=>typeof v!=='object').map(([k,v])=>k+' '+v).join(' · ')])));break;
   case 'Settings':content.append(group(select('Environment',[['production','Production'],['sandbox','Sandbox']],env,v=>{
    env=v;window.sessionStorage.setItem('marketplace116-env',v);overview=null;rows=[];local=[];comparisons=[];finances=null;financeReviews.clear();chosenFinance.clear();selected.clear();void work(refresh);
   }),button('Connect or reauthorise eBay',()=>work(async()=>{const {url}=await call('connect');window.location.assign(url);}),busy||!overview?.configured)),
    el('p',overview?.configured?(overview?.connected?'Seller consent expires '+day(overview.expiresAt):'Seller consent is required.'):'Developer keyset and redirect credentials are pending.'),
    el('p','Production import cutover '+day(overview?.cutover)),
    table(['Automation','State','Interval'],(overview?.automation??[]).map(x=>[x.operation,x.enabled?'Enabled':'Disabled',x.minutes+' min'])));break;
  }
 }
 render();void work(async()=>{
  if(callback&&consentState)await call('callback',{code:callback,state:consentState});
  await refresh();if(section==='Sync existing orders')local=(await call('locals')).rows;
  if(section==='Add new orders'&&overview?.connected)return loadOrders(false);
  return '';
 });
 return {lock(){open=false;controller.abort();root.replaceChildren();},destroy(){this.lock();}};
}
