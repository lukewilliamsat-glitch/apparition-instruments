import {explanation} from './scope.mjs?build=grand1';
export function commercialPanel(view,{e,table,money,range,inspect,signal}){
 const section=e('section');section.className='gc-commercial';
 section.append(e('h2','Commercial sales'),e('p',range.from+' – '+range.to+' · UK trading dates · Same order scope as COMMAND. HERALD uses GBP and completed days.'));
 const orderLink=row=>{
  const a=e('a',row.reference||'Open order');a.href='/admin/orders/?id='+encodeURIComponent(row.id);return a;
 };
 if(!view.groups.length)section.append(e('p','No paid orders in this period.'));
 for(const g of view.groups){
  const price=n=>money(n,g.currency);
  const card=e('article');
  card.append(e('h3',g.currency+' · '+g.orders+' commercial '+(g.orders===1?'order':'orders')),
   e('strong',price(g.net)+' after refunds'),e('p',price(g.gross)+' gross payments · '+price(g.refund)+' refunded'));
  if(g.orders){
   card.append(e('p',g.complete+' complete'+(g.complete?' ('+price(g.completeMinor)+' contribution)':'')+
    ' · '+g.estimated+' estimated'+(g.estimated?' ('+price(g.estimatedMinor)+' contribution)':'')+' · '+g.unresolved+' unresolved'));
   if(g.estimatedCosts||g.missing||g.provisional||g.held)card.append(e('p','Acquisition costs · '+g.estimatedCosts+' estimated, '+g.missing+' missing. Advertising · '+g.provisional+' provisional, '+g.held+' held. These checks can overlap.'));
  }
  if(g.excluded)card.append(e('p','Saved payments '+price(g.ledgerMinor)+' less '+price(g.excludedMinor)+' excluded · '+g.tests+' classified as tests and '+g.archived+' other archived orders.'));
  section.append(card);
 }
 const details=(title,rows,labels,values)=>{
  if(!rows.length)return;
  const group=e('details');group.append(e('summary',title+' · '+rows.length));
  group.ontoggle=()=>{
   if(!group.open||group.querySelector('table'))return;
   table(group,title,labels,rows.map(values));
   for(const tr of group.querySelectorAll('tbody tr')){
    for(const [i,td] of [...tr.cells].entries())td.dataset.field=labels[i];
   }
  };
  section.append(group);
 };
 const all=view.rows.slice().sort((a,b)=>b.day.localeCompare(a.day));
 const review=all.filter(x=>!x.currentEvidence.excluded&&x.currentEvidence.kind!=='complete');
 const headers=['Day','Order','Status','Acquisition','Advertising','Breakdown'];
 function breakdown(row){
  const wrap=e('div'),button=e('button','Check costs'),info=e('div');
  button.type='button';button.setAttribute('aria-label','Check costs for '+row.reference);
  info.setAttribute('role','status');wrap.append(button,info);
  button.onclick=async()=>{
   button.disabled=true;info.textContent='Checking…';
   try{
    const x=await inspect(row,signal);
    if(signal.aborted||!wrap.isConnected)return;
    info.replaceChildren();
    const note=t=>info.append(e('p',t));
    if(x.missing.length)note('Missing · '+x.missing.join(', '));
    if(x.provisional.length)note('Estimated or pending · '+x.provisional.join(', '));
    if(x.review)note('Open the order to check conflicting evidence.');
    for(const [name,n] of x.costs)note(name+' · '+money(n,row.currency));
    button.textContent='Recheck';
   }catch{if(!signal.aborted&&wrap.isConnected)info.textContent='Costs changed or unavailable. Reload the period.';}
   finally{button.disabled=false;}
  };
  return wrap;
 }
 const format=r=>{
  const v=r.currentEvidence;
  return [r.day,orderLink(r),explanation(v),v.acquisition==null?'Missing':money(v.acquisition,r.currency)+(v.acquisitionEstimated?' estimated':''),
   v.adPolicy==='hold'?'Conflict':v.adPolicy==='provisional'?'Provisional':v.adStatus==='linked-amount'?'Linked':v.adStatus==='review'?'Check fees':'—',breakdown(r)];
 };
 details('Unresolved orders',review.filter(x=>x.currentEvidence.kind!=='estimated'),headers,format);
 details('Estimated orders',review.filter(x=>x.currentEvidence.kind==='estimated'),headers,format);
 details('Excluded payments',all.filter(x=>x.currentEvidence.excluded),['Day','Order','Reason','Gross','Refund'],
  r=>[r.day,orderLink(r),r.currentEvidence.kind==='archived'?'Archived':'Test',money(r.total,r.currency),money(r.refund,r.currency)]);
 return section;
}
