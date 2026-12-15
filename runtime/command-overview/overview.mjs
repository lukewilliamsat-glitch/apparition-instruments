import {createArmouryRepository} from './ironclad/repository.mjs?build=ascent78b-v1';
import {boundedJSON} from './command/bounded-json.mjs?build=sentinel77a-c1';
import {productionTransport} from './quartermaster/workshop.mjs?build=nocturne89-nexus';
import {publicBackendConfig} from '../backend/public-config.mjs?build=sentinel77a-c1';
import {financeRepository} from './omniscience/repository.mjs';
import {collectPeriod} from './omniscience/dashboard.mjs?build=nocturne90-dashboard';
import {reportRange,report} from './omniscience/model.mjs';
import {controls} from './panels.mjs?v=1';
import {previousPeriod} from './omniscience/dashboard.mjs?build=nocturne90-dashboard';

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
 const armoury=createArmouryRepository({auth}), financial=financeRepository({auth});
 const workshop=productionTransport({backend:publicBackendConfig,auth,boundedJSON});
 return {
  workshop:signal=>workshop('hq',{p_section:'overview'},signal),
  purchasing:async signal=>purchaseCount(...await Promise.all([
   armoury.read('purchases',{status:'ordered',limit:25},signal),
   armoury.read('purchases',{status:'partial',limit:25},signal)
  ])),
  stock:async signal=>{
   const list=await armoury.read('inventory',{status:'low',limit:25},signal);
   if(!Array.isArray(list)||list.length>25)throw Error('Stock status is unavailable.');
   return list.length+(list.length===25?'+':'');
  },
  sales:(signal,range)=>collectPeriod(financial.orders,range,signal)
 };
}

export function mountAdminWorkspace({document:d=globalThis.document,auth,reads}={}){
 const root=d.getElementById('overview-content'),status=d.getElementById('overview-status');
 if(!root||!status)return null;
 const {node,box,icon,card,period}=controls(d),load=reads||sources(auth);
 const life=new AbortController(),board=node('div',null,'cp-board'),head=node('div',null,'cp-wide cp-row');
 const current=node('div',null,'cp-wide cp-grid'),performance=box('Gross buyer payments'),queue=box('Operational queue · Live');
 const paid=box(),review=box(),recent=box('Recent workshop activity'),actions=box('Quick actions');
 const link=(title,href,kind='arrow')=>{const a=node('a',title,'cp-link');a.href=href;a.prepend(icon(kind));return a};
 const shortcuts=node('div',null,'cp-actions');
 shortcuts.append(link('Pack orders',packing,'package'),link('Receive purchase',purchases,'truck'),link('Review low stock',stock,'layers'),link('Review financial records',finance,'file'));
 actions.append(shortcuts);
 head.append(node('h2','Business overview'));
 const nav=node('div',null,'cp-wide cp-row');
 nav.append(node('small','CURRENT WORKSHOP QUEUE'),link('Open Orders','/admin/orders/'),link('Business financials',finance));
 board.append(head,nav,current,performance,queue,paid,review,recent,actions);
 root.replaceChildren(board);status.textContent='';
 for(const [title,key,url,kind] of [['Purchases awaiting receipt','purchasing',purchases,'truck'],['Low-stock components','stock',stock,'layers']]){
  const a=link(title,url,kind),n=node('strong','…');a.append(n);queue.append(a);
  Promise.resolve().then(()=>load[key](life.signal)).then(v=>n.textContent=v??'Unavailable').catch(()=>n.textContent='Unavailable')
 }
 const history=link('All workshop activity',activity);
 recent.append(history);
 function summary(t={}){
  const {awaiting:a,packing:b,packed:c,low:l}=t;
  const total=[a,b,c].every(n=>Number.isSafeInteger(n)&&n>=0)?a+b+c:null;
  current.replaceChildren(card('Open workshop orders',value(total),'package','blue'),card('Awaiting packing',value(a),'package',a>0?'amber':''),card('Packed, awaiting dispatch',value(c),'truck',c>0?'green':''),card('Low packaging stock',value(l),'layers',l>0?'red':''))
 }
 summary();
 Promise.resolve().then(()=>load.workshop(life.signal)).then(data=>{
  if(data?.schema!==1||!data.totals||!Array.isArray(data.rows)||data.rows.length>5)throw Error();
  summary(data.totals);
  const rows=data.rows.filter(r=>events[r.kind]&&Number.isFinite(Date.parse(r.happened)));
  if(!rows.length)recent.insertBefore(node('small','No recent activity'),history);
  for(const r of rows){
   const event=node('div',events[r.kind],'cp-event');
   event.prepend(icon(r.kind==='postage'?'truck':r.kind==='finance'?'file':'package'));
   event.append(node('small',eventTime.format(new Date(r.happened))));recent.insertBefore(event,history)
  }
 }).catch(()=>recent.insertBefore(node('small','Activity unavailable'),history));
 let request;
 async function refresh(range,label){
  request?.abort();request=new AbortController();const {signal}=request;
  const reset=message=>{
   performance.replaceChildren(node('h3','Gross buyer payments'),node('small',label+' · '+message));
   paid.replaceChildren(node('h3','Paid orders'),node('small',message));
   review.replaceChildren(node('h3','Financial records to review'),node('small',message));
  };
  reset('Loading…');
  try{
   const data=await load.sales(signal,range);if(signal.aborted)return;
   if(!data.complete)return reset('Report limit reached. Choose a shorter period.');
   const stats=report(data.rows),count=stats.detail.length,verified=stats.totals.reduce((sum,g)=>sum+g.recorded,0);
   paid.replaceChildren(node('h3','Paid orders'),node('strong',count,'cp-number'),node('small',label));
   review.replaceChildren(node('h3','Financial records to review'),node('strong',count-verified,'cp-number'),node('small',label+' · Incomplete evidence'));
   performance.replaceChildren(node('h3','Gross buyer payments'),node('small',label));
   if(!count){performance.append(node('p','No paid orders in this period.'));return}
   const comparisons=[];
   for(const g of stats.totals){
    const format=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:g.currency}).format(n/100);
    const total=node('div',null,'cp-row'),delta=node('small');
    total.append(node('strong',format(g.buyerPaid)+' '+g.currency,'cp-number'),delta);
    performance.append(total);comparisons.push({g,delta});
    const days=1+(Date.parse(range.to)-Date.parse(range.from))/86400000,step=Math.ceil(days/31);
    const bins=Array.from({length:Math.ceil(days/step)},()=>[]);
    for(const row of data.rows)if(row.currency===g.currency)bins[Math.floor((Date.parse(row.day)-Date.parse(range.from))/86400000/step)].push(row);
    const amounts=bins.map(rows=>report(rows).totals[0]?.buyerPaid??0),max=Math.max(1,...amounts);
    const bars=node('div',null,'cp-bars'),axis=node('div',null,'cp-row');
    amounts.forEach((amount,i)=>{
     const bar=node('span'),date=new Date(Date.parse(range.from)+i*step*86400000).toISOString().slice(0,10);
     bar.title='From '+date+' · '+format(amount);bar.setAttribute('aria-label',bar.title);bar.setAttribute('role','img');bar.style.height=amount/max*100+'%';bars.append(bar)
    });
    axis.append(node('small',range.from),node('small',step===1?'Daily':step+'-day intervals'),node('small',range.to));
    performance.append(bars,axis)
   }
   try{
    const prev=await load.sales(signal,previousPeriod(range));if(signal.aborted||!prev.complete)return;
    const earlier=report(prev.rows).totals;
    for(const {g,delta} of comparisons){
     const old=earlier.find(v=>v.currency===g.currency)?.buyerPaid;
     if(old>0)delta.textContent=new Intl.NumberFormat('en-GB',{style:'percent',signDisplay:'exceptZero',maximumFractionDigits:1}).format(g.buyerPaid/old-1)+' vs previous period'
    }
   }catch{/* Comparison is optional. */}
  }catch{if(!signal.aborted)reset('Report unavailable')}
 }
 head.append(period(refresh));
 const dispose=()=>{life.abort();request?.abort();root.replaceChildren();status.textContent=''};
 return {lock:dispose,destroy:dispose}
}
