import {createArmouryRepository} from './ironclad/repository.mjs?build=ledger-0f807f73dcfe9191';
import {collectPages} from './ironclad/stock-read.mjs?build=grand1';
import {boundedJSON} from './command/bounded-json.mjs?build=sentinel77a-c1';
import {productionTransport} from './quartermaster/workshop.mjs?build=nocturne89-nexus';
import {publicBackendConfig} from '../backend/public-config.mjs?build=sentinel77a-c1';
import {financeRepository} from './omniscience/watchtower-repository.mjs?build=grand1';
import {previousPeriod} from './omniscience/dashboard.mjs?build=nocturne90-dashboard';
import {explanation,financeURL} from './omniscience/scope.mjs?build=grand1';
import {controls} from './panels.mjs?v=1';
import {mountQueue} from './queue.mjs?build=grand1';
const packing='/admin/quartermaster/?section=queue';
const finance='/admin/omniscience/';
const purchases='/admin/ironclad/?view=purchases';
const stock='/admin/ironclad/?view=inventory&status=low';
const activity='/admin/quartermaster/?section=activity';
const events={receipt:'Packaging received',reservation:'Packaging reserved',release:'Reservation released',
 adjustment:'Inventory corrected',pack:'Pack completed',postage:'Postage recorded',finance:'Workshop costs approved'};
const eventTime=new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/London'});

function value(n) {return Number.isSafeInteger(n)&&n>=0?String(n):'Unavailable';}

export function purchaseCount(orders,partial) {
 if(![orders,partial].every(a=>Array.isArray(a)&&a.length<=25))throw Error('Purchase results are unavailable.');
 const amount=orders.length+partial.length;
 return amount+(orders.length===25||partial.length===25?'+':'');
}

function sources(auth) {
 const armoury=createArmouryRepository({auth}),financial=financeRepository({auth});
 const workshop=productionTransport({backend:publicBackendConfig,auth,boundedJSON});
 return {
  workshop:signal=>workshop('hq',{p_section:'overview'},signal),
  packing:signal=>workshop('hq',{p_section:'queue',p_sort:'oldest'},signal),
  purchasing:async signal=>purchaseCount(...await Promise.all([
   armoury.read('purchases',{status:'ordered',limit:25},signal),
   armoury.read('purchases',{status:'partial',limit:25},signal)
  ])),
  stock:async signal=>{
   const list=await armoury.read('inventory',{status:'low',limit:25},signal);
   if(!Array.isArray(list)||list.length>25)throw Error('Stock status is unavailable.');
   return list.length+(list.length===25?'+':'');
  },
  inventory:signal=>collectPages(page=>armoury.read('inventory',page,signal),'component_id',signal),
  checks:armoury.checks,foundry:signal=>armoury.foundry('list',{},null,signal),
  exceptions:financial.exceptions,sales:(signal,range)=>financial.period(range,signal)
 };
}

export function mountAdminWorkspace({document:d=globalThis.document,auth,reads}={}){
 const root=d.getElementById('overview-content'),status=d.getElementById('overview-status');
 if(!root||!status)return null;
 const {node,box,icon,card,period}=controls(d),load=reads||sources(auth);
 const life=new AbortController(),board=node('div',null,'cp-board'),head=node('div',null,'cp-wide cp-row');
 const current=node('div',null,'cp-wide cp-grid'),performance=box(),queue=box();
 const paid=box(),review=box(),recent=box(),actions=box('Quick actions');
 const link=(title,href,kind='arrow')=>{const a=node('a',title,'cp-link');a.href=href;a.prepend(icon(kind));return a};
 const shortcuts=node('div',null,'cp-actions');
 shortcuts.append(link('Pack orders',packing,'package'),link('Receive purchase',purchases,'truck'),
  link('Stock health','/admin/ironclad/?view=health','layers'),link('Manufacturing','/admin/ironclad/?view=manufacturing','layers'),
  link('Review low stock',stock,'layers'),link('Financial records',finance,'file'));
 actions.append(shortcuts);
 const reportLink=link('Business financials',finance);
 head.append(node('h2','Business overview'));
 const nav=node('div',null,'cp-wide cp-row');
 nav.append(node('small','CURRENT WORKSHOP QUEUE'),link('Open Orders','/admin/orders/'),reportLink);
 const stack=node('div',null,'gc-stack');
 stack.append(performance,paid,review);
 board.append(head,nav,current,stack,queue,recent,actions);
 root.replaceChildren(board);status.textContent='';
 function workshop(data){
  const valid=data?.schema===1&&data.totals&&Array.isArray(data.rows)&&data.rows.length<=5;
  const t=valid?data.totals:{};
  current.replaceChildren(...[
   ['Awaiting packing',t.awaiting,packing+'&filter=awaiting','package','amber'],
   ['Packing in progress',t.packing,packing+'&filter=packing','package','blue'],
   ['Packed, awaiting dispatch',t.packed,packing+'&filter=packed','truck','green'],
   ['Low packaging stock',t.low,'/admin/quartermaster/?section=packaging&filter=low','layers','red']
  ].map(([title,n,url,kind,tone])=>Object.assign(card(title,value(n),kind,n>0?tone:'','a'),{href:url})));
  const rows=valid?data.rows.filter(r=>Object.hasOwn(events,r?.kind)&&Number.isFinite(Date.parse(r.happened))):[];
  recent.replaceChildren(node('h3','Recent workshop activity'));
  if(!rows.length)recent.append(node('small',valid?'No recent activity':'Activity unavailable'));
  for(const r of rows){
   const event=node('div',events[r.kind],'cp-event');
   event.prepend(icon(r.kind==='postage'?'truck':r.kind==='finance'?'file':'package'));
   event.append(node('small',eventTime.format(new Date(r.happened))));recent.append(event);
  }
  recent.append(link('All workshop activity',activity));
  if(data&&!valid)throw Error('Invalid workshop overview.');
 }
 workshop(null);
 mountQueue({d,queue,node,link,load,lifetime:life.signal,workshop});
 let request;
 async function refresh(range,label){
  request?.abort();request=new AbortController();const {signal}=request;
  reportLink.href=financeURL(range);
  for(const a of shortcuts.querySelectorAll('a'))if(a.pathname===finance)a.href=reportLink.href;
  const reset=message=>{
   performance.replaceChildren(node('h3','Gross buyer payments'),node('small',label+' · '+message));
   paid.replaceChildren(node('h3','Paid orders'),node('small',message));
   review.replaceChildren(node('h3','Financial records to review'),node('small',message));
  };
  reset('Loading…');
  const reload=node('button','Refresh sales');
  reload.type='button';reload.onclick=()=>refresh(range,label);
  paid.append(reload);
  try{
   const data=await load.sales(signal,range);if(signal.aborted)return;
   if(!data?.complete||!data.scope)throw Error('Incomplete period');
   const {groups,rows:all}=data.scope,rows=all.filter(x=>!x.currentEvidence.excluded);
   const flagged=rows.filter(r=>!['complete','estimated'].includes(r.currentEvidence.kind));
   const estimated=rows.filter(r=>r.currentEvidence.kind==='estimated').length;
   paid.replaceChildren(node('h3','Paid orders'),node('strong',rows.length,'cp-number'),
    node('small',label+' · Excluded tests and archives · '+(all.length-rows.length)),reload);
   review.replaceChildren(node('h3','Financial records to review'),node('strong',flagged.length,'cp-number'),
    node('small',(rows.length-estimated-flagged.length)+' complete · '+estimated+' estimated · '+flagged.length+' unresolved'));
   if(flagged.length){
    const details=node('details');
    details.append(node('summary','Review orders'));
    for(const row of flagged.sort((a,b)=>b.day.localeCompare(a.day)))
     details.append(link((row.reference||'Order')+' · '+explanation(row.currentEvidence),'/admin/orders/?id='+encodeURIComponent(row.id),'file'));
    review.append(details);
   }
   review.append(link('Review this period',financeURL(range)));
   performance.replaceChildren(node('h3','Gross buyer payments'),node('small',range.from+' – '+range.to+' · UK trading dates'));
   if(!rows.length){performance.append(node('p','No commercial payments in this period.'));return;}
   const comparisons=[];
   for(const g of groups.filter(g=>g.orders)){
    const format=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:g.currency}).format(n/100);
    const total=node('div',null,'cp-row'),delta=node('small');
    total.append(node('strong',format(g.gross)+' '+g.currency,'cp-number'),delta);
    performance.append(total,node('small',format(g.refund)+' refunded · '+format(g.net)+' after refunds'));
    comparisons.push({g,delta});
    const days=1+(Date.parse(range.to)-Date.parse(range.from))/86400000,step=Math.ceil(days/31);
    const bins=Array(Math.ceil(days/step)).fill(0);
    for(const row of rows)if(row.currency===g.currency)bins[Math.floor((Date.parse(row.day)-Date.parse(range.from))/86400000/step)]+=row.total;
    const max=Math.max(1,...bins),bars=node('div',null,'cp-bars'),axis=node('div',null,'cp-row');
    bins.forEach((amount,i)=>{
     const bar=node('span'),date=new Date(Date.parse(range.from)+i*step*86400000).toISOString().slice(0,10);
     bar.title='From '+date+' · '+format(amount);bar.setAttribute('aria-label',bar.title);bar.setAttribute('role','img');bar.style.height=amount/max*100+'%';bars.append(bar);
    });
    axis.append(node('small',range.from),node('small',step===1?'Daily':step+'-day intervals'),node('small',range.to));
    performance.append(bars,axis);
   }
   try{
    const prev=await load.sales(signal,previousPeriod(range));if(signal.aborted||!prev?.complete)return;
    for(const {g,delta} of comparisons){
     const old=prev.scope.groups.find(v=>v.currency===g.currency)?.gross;
     if(old>0)delta.textContent=new Intl.NumberFormat('en-GB',{style:'percent',signDisplay:'exceptZero',maximumFractionDigits:1}).format(g.gross/old-1)+' vs previous period';
    }
   }catch{/* The comparison can fail independently. */}
  }catch{if(!signal.aborted){reset('Current evidence unavailable. Reload or choose a shorter period.');paid.append(reload);}}
 }
 head.append(period(refresh));
 const cancel=()=>{life.abort();request?.abort();};
 const hide=event=>{if(!event.persisted)cancel();};
 d.defaultView?.addEventListener('pagehide',hide);
 const dispose=()=>{cancel();d.defaultView?.removeEventListener('pagehide',hide);root.replaceChildren();status.textContent='';};
 return {lock:dispose,destroy:dispose};
}
