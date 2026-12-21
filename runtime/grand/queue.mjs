import {coverage,health,packingRows,recipes,supervision} from './operations.mjs?build=grand1';
const stock='/admin/ironclad/?view=',market='/admin/marketplace/',pack='/admin/quartermaster/?section=';
const gbp=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(n/100);
export function mountQueue({d,queue,node,link,load,lifetime,workshop}){
 const title=node('div',null,'cp-row'),run=node('button','Refresh checks'),status=node('small');
 run.type='button';status.setAttribute('role','status');
 title.append(node('h3','Operational queue'),run);
 const body=node('div',null,'gc-checks');
 queue.replaceChildren(title,status,body);
 const slots={};
 for(const k of ['packing','purchasing','inventory','building','accounts','market']){
  slots[k]=node('div');body.append(slots[k]);
 }
 const task=(t,href,icon='arrow')=>link(t,href,icon);
 const records=(n,count)=>n+' active record'+(n===1?'':'s')+' · '+count+' unit'+(count===1?'':'s');
 const fold=(title,children)=>{
  const x=node('details');x.append(node('summary',title),...children);return x;
 };
 let last=0;
 async function check(){
  if(lifetime.aborted||run.disabled)return;
  run.disabled=true;status.textContent='Checking current records…';
  const s=AbortSignal.any([lifetime,AbortSignal.timeout(30000)]);
  const call=k=>Promise.resolve().then(()=>load[k](s));
  const report=call('checks').then(health),inventory=call('inventory'),hq=call('workshop');
  let failed=false;
  async function render(k,work,title,href){
   let result;
   try{result=await work();}
   catch{failed=true;result=[task(title+' unavailable · open workspace',href,'alert')];}
   if(lifetime.aborted)return;
   const slot=slots[k],old=slot.querySelector('details'),focused=slot.contains(d.activeElement);
   const prior=d.activeElement?.getAttribute('href');
   slot.replaceChildren(...result);
   const next=slot.querySelector('details');
   if(old?.open&&next)next.open=true;
   if(focused)([...slot.querySelectorAll('a')].find(a=>a.getAttribute('href')===prior)||next?.firstChild||run).focus({preventScroll:true});
  }
  await Promise.all([
   hq.then(x=>{if(!lifetime.aborted)workshop(x);}).catch(()=>{failed=true;if(!lifetime.aborted)workshop(null);}),
   render('packing',async()=>{
    const [p,t]=await Promise.all([call('packing'),hq.catch(()=>null)]);
    const rows=packingRows(p,t?.totals);
    return rows.length?[...rows.slice(0,3).map(r=>task(r.label,r.href,'package')),
     ...(p.has_more||rows.length>3?[task('All open orders',pack+'queue')]:[])]:[task('No orders waiting to pack or dispatch',pack+'queue','package')];
   },'Packing queue',pack+'queue'),
   render('purchasing',async()=>{
    const [p,l]=await Promise.all([call('purchasing'),call('stock')]);
    return [task('Purchases awaiting receipt · '+p,stock+'purchases','truck'),task('Low stock · '+l,stock+'inventory&status=low','layers')];
   },'Purchasing and replenishment',stock+'purchases'),
   render('inventory',async()=>{
    const [rows,r]=await Promise.all([inventory,report]),c=coverage(rows,r),links=[];
    if(c.review||r.receiptErrors||r.movementErrors)links.push(task('Check balances · '+c.review+' records, '+r.movementErrors+' movements, '+r.receiptErrors+' receipts',stock+'health','alert'));
    if(c.untracked)links.push(task('Opening counts · '+records(c.untrackedIds.length,c.untracked),stock+'health','layers'));
    if(c.missing)links.push(task('Missing costs · '+records(c.gaps.length,c.missing),stock+'review','file'));
    return links.length?links:[task('Active stock and receipt checks clear',stock+'health','pulse')];
   },'Stock checks',stock+'health'),
   render('building',async()=>{
    const [rows,data,checks]=await Promise.all([inventory,call('foundry'),report]),list=recipes(rows,data,checks.inactive);
    if(!list.length)return [task('Set up a manufacturing recipe',stock+'manufacturing','layers')];
    const parts=list.map(x=>task(x.name+' · '+(x.capacity==null?'Review stock before building':
     x.finished+' finished available · parts for up to '+x.capacity+(x.shared.length?' · shared '+x.shared.join(' and '):'')+(x.unpriced?' · input costs incomplete':'')+(x.gap?' · check '+x.gap+' unpriced finished units':'')),x.link,'layers'));
    return [fold('Manufacturing · '+list.length+' saved '+(list.length===1?'recipe':'recipes'),[
     node('small','Recipes can share parts. Check earlier builds and count loose parts before a new run. Allow for waste.'),...parts])];
   },'Manufacturing',stock+'manufacturing'),
   render('accounts',async()=>{
    const r=await report,links=[];
    if(r.reviewCount){
     for(const x of r.reviews.slice(0,2))links.push(task('Review purchase '+x.ref+' · '+gbp(x.amount)+' on units already used',stock+'purchases&q='+encodeURIComponent(x.ref),'file'));
     if(r.reviewCount>2)links.push(task('All purchase reviews · '+r.reviewCount,stock+'health'));
    }
    if(r.orderCount)links.push(fold('Saved order costs · '+r.orderCount+' to check',[
     node('small','All dates, including archived orders. Current estimates can still appear in reports.'),
     ...r.orders.map(o=>task(o.ref+' · '+o.issue,'/admin/orders/?id='+encodeURIComponent(o.id),'file')),
     task('Open stock health',stock+'health')]));
    if(r.market)links.push(task('Open marketplace reviews · '+r.market,market+'#requires-attention','alert'));
    return links;
   },'Saved record checks',stock+'health'),
   render('market',async()=>{
    const flags=supervision(await call('exceptions'));
    return [task(flags.length?'Marketplace jobs · '+flags.length+' to check':'Marketplace jobs · 6 of 6 current',market+'#settings',flags.length?'alert':'pulse'),
     ...flags.map(x=>task(x.operation+' · '+x.state+(x.pending?' · '+x.pending+' awaiting confirmation':''),market+'#settings','alert'))];
   },'Marketplace jobs',market+'#settings')
  ]);
  if(lifetime.aborted)return;
  last=Date.now();run.disabled=false;
  status.textContent=(failed?'Some checks unavailable · ':'Checked ')+new Date(last).toLocaleTimeString('en-GB')+' · refreshes every 5 min';
 }
 run.onclick=check;
 const tick=()=>{if(!d.hidden&&Date.now()-last>=300000)void check();};
 const timer=setInterval(tick,30000);
 d.addEventListener('visibilitychange',tick,{signal:lifetime});
 lifetime.addEventListener('abort',()=>clearInterval(timer),{once:true});
 void check();
}
