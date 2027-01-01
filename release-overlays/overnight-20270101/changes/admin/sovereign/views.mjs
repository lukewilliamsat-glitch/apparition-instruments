import {esc,select,num,input,btn,money,today,fmt} from '../../lab/ui.mjs';
import {assigned,receipts,stage,stages,statuses,kinds,landed,buildCost,forecast,insight,priorities,ticketStages} from './model.mjs';
export const names={summary:'Overview',purchasing:'Purchasing',trace:'Traceability',assembly:'Assembly',history:'Build history',finance:'Forecasts',production:'Production',support:'Support',moderate:'Reviews'};
const menu=rows=>Object.fromEntries(rows.map(r=>[r.id,r.name])),choices=a=>Object.fromEntries(a.map(k=>[k,k]));
const list=(rows,view,none='Nothing recorded.')=>rows.length?rows.map(x=>`<div class="row">${view(x)}</div>`).join(''):`<p>${none}</p>`;
const entry=(key,fields,title)=>`<form class="stack" data-do="${key}">${fields}<button class="primary">${title}</button></form>`;
const day=(n,t)=>input(n,t,today(),'type="date" required');
const metric=(k,v)=>`<div class="box"><small>${esc(k)}</small><div class="stat">${esc(v)}</div></div>`;
export function panel(b,tab,focus){
 const find=(rows,id)=>rows.find(x=>x.id===id);
 const supplier=o=>find(b.suppliers,o.supplier),order=l=>find(b.orders,l.order),lot=p=>find(b.lots,p.lot);
 const lotName=l=>l.name+' · '+order(l).sku+' · '+supplier(order(l)).name;
 const orderName=o=>o.name+' · '+o.sku+' · '+supplier(o).name;
 const orderSet=b.orders.filter(o=>[1,2].includes(stage(b,o)));
 const passed=b.lots.filter(l=>l.verdict==='Pass'&&assigned(b,l.id)<l.qty);
 const builds=b.builds.filter(x=>!x.record.length);
 const lotSelect=()=>select('lot','Passed lot',Object.fromEntries(passed.map(l=>[l.id,lotName(l)+' · '+(l.qty-assigned(b,l.id))+' free in plan'])))+num('qty','Pieces',1,1,10000,1);
 const i=insight(b,today());
 if(tab==='summary')return `<div class="trio">
 ${metric('Unreceived value · allocated costs',money(i.exposure))+metric('Open purchase lines',i.open+' · '+i.late+' late')+metric('Lots on hold',i.held+' · '+i.rejected+' rejected')+metric('Builds in progress',i.builds)+metric('Support cases',i.unresolved+' · '+i.overdue+' overdue')+metric('Suppliers',b.suppliers.length)}
 </div><section class="box"><h2>Supplier performance</h2><p>Recorded lines and lot decisions only. Freight allocated by unit. A receipt is a traceability note, never a stock movement.</p>
 ${list(b.suppliers,s=>{
  const orders=b.orders.filter(o=>o.supplier===s.id&&o.ordered),lots=b.lots.filter(l=>order(l).supplier===s.id),late=lots.filter(l=>l.date>order(l).due);
  return `<b>${esc(s.name)}</b> · ${orders.length} lines · ${money(orders.reduce((v,o)=>v+landed(o),0))} committed<p>${lots.length} lots · ${late.length} arrived late · ${lots.filter(l=>l.verdict==='Pass').length} passed QC</p>`
 })}</section><div class="actions"><a href="/admin/ironclad/">IRONCLAD</a><a href="/admin/artificer/">ARTIFICER</a><a href="/admin/omniscience/">OMNISCIENCE</a><a href="/admin/workshop/">Workshop operations</a></div>`;
 if(tab==='purchasing')return `<div class="pair"><section class="box"><h2>Suppliers</h2>
 ${entry('supplier',input('name','Trading name')+input('terms','Terms or supplier reference')+num('lead','Typical lead time · days',14,0,730,1),'Add supplier')}
 ${list(b.suppliers,s=>`<b>${esc(s.name)}</b> · ${s.lead} days<p>${esc(s.terms)}</p>${btn('editSupplier','Edit supplier',s.id)}`)}</section>
 <section class="box"><h2>Purchase lines</h2>
 ${b.suppliers.length?entry('order',select('supplier','Source',menu(b.suppliers))+input('name','Unique PO line reference')+input('sku','Component SKU')+`<div class="fields">${num('qty','Pieces',1,1,100000,1)+num('unit','Unit cost · £',0,0,10000)+num('shipping','Freight & extras · £',0)+day('due','Due date')}</div>`,'Create draft'):'Add a supplier to start.'}
 ${list(b.orders,o=>`<b>${esc(orderName(o))}</b><p>${statuses[stage(b,o)]} · ${receipts(b,o.id)}/${o.qty} · ${money(landed(o))} · due ${fmt(o.due)}</p>${o.ordered?'':btn('ordered','Record as ordered',o.id)+btn('discard','Discard draft',o.id)}`)}
 </section></div>`;
 if(tab==='trace')return `<div class="pair"><section class="box"><h2>Record a lot</h2>
 ${orderSet.length?entry('lot',select('order','Purchase line',Object.fromEntries(orderSet.map(o=>[o.id,orderName(o)+' · '+(o.qty-receipts(b,o.id))+' remaining'])))+input('name','Unique lot reference')+day('date','Arrival date')+num('qty','Pieces received',1,1,100000,1)+input('qc','Measurement or inspection note')+select('verdict','QC result',choices(['Hold','Pass','Reject'])),'Record lot'):'Record an ordered purchase line first.'}</section>
 <section class="box"><h2>Trace by lot</h2>${input('search','Filter by lot, supplier, SKU or build','','type="search"')}
 ${list(b.lots,l=>{
 const linked=b.builds.filter(x=>x.parts.some(p=>p.lot===l.id));
 return `<b>${esc(lotName(l))}</b><p>${esc(order(l).name)} · ${fmt(l.date)} · ${assigned(b,l.id)}/${l.qty} assigned · ${esc(l.verdict)}<br>${esc(l.qc)}</p>
 Builds · ${linked.map(x=>esc(x.name)).join(', ')||'None'}${l.verdict==='Hold'?'<div class="actions">'+btn('pass','Pass QC',l.id)+btn('reject','Reject',l.id)+'</div>':''}`
 })}</section></div>`;
 if(tab==='assembly')return `<div class="pair"><div class="stack"><section class="box"><h2>Start a build</h2>
 ${passed.length?entry('build',input('name','Build reference')+select('type','Assembly type',choices(kinds))+lotSelect(),'Plan assembly'):'A passed lot with unassigned pieces is needed.'}</section>
 ${builds.length&&passed.length?`<section class="box"><h2>Add another lot</h2>${entry('append',select('build','Planned build',menu(builds))+lotSelect(),'Attach lot')}</section>`:''}</div>
 <section class="box"><h2>Build cards</h2><p>Attach all lots before recording assembly. Each stage requires a bench note.</p>
 ${list(b.builds,x=>`<div class="line"><b>${esc(x.name)} · ${esc(x.type)}</b><span class="gold">${stages[x.record.length]}</span></div>
 <p>${x.parts.map(p=>p.qty+' × '+esc(lotName(lot(p)))).join('<br>')}</p><p>${money(buildCost(b,x))} allocated parts · ${btn('cost','Use in forecast',x.id)}</p>
 ${x.record.map((r,j)=>`<small>${fmt(r.date)} · ${stages[j+1]} · ${esc(r.note)}</small><br>`).join('')}
 ${x.record.length<stages.length-1?btn('step','Record · '+stages[x.record.length+1],x.id):btn('history','History & handover',x.id)}`)}
 </section></div>`;
 if(tab==='support')return `<div class="pair"><section class="box"><h2>Open a case</h2><p>Use a reference and issue summary. Keep contact details and message transcripts out of the board.</p>
 ${entry('ticket',input('name','Case reference')+input('topic','Issue summary')+select('priority','Priority',choices(priorities))+day('due','Follow up by')+select('build','Related assembly',{'':'Unlinked',...menu(b.builds)}),'Open case')}
 <p><a href="/admin/orders/?view=aftercare">Open customer aftercare</a></p></section>
 <section class="box"><h2>Case queue</h2>${select('filter','Show',{'active':'Open or waiting','late':'Overdue','all':'All cases',...choices(ticketStages)},focus)}
 ${list(b.tickets.filter(t=>focus==='all'||(focus==='active'?t.status!=='Resolved':focus==='late'?t.status!=='Resolved'&&t.due<today():t.status===focus)).sort((a,b)=>Number(b.priority==='Urgent')-Number(a.priority==='Urgent')||a.due.localeCompare(b.due)),t=>`<b>${esc(t.name)} · ${t.status}</b><p>${t.priority} · ${fmt(t.due)} · ${esc(find(b.builds,t.build)?.name)}<br>${esc(t.topic)}</p>
 ${t.notes.map(n=>`<p>${fmt(n.date)} · ${esc(n.body)}</p>`).join('')}
 ${entry('update',input('id','',t.id,'type="hidden"')+select('status','Case status',choices(ticketStages),t.status)+input('due','Follow up',t.due,'type="date" required')+input('note','Internal note'),'Update case')}`)}</section></div>`;
 if(tab==='finance'){
  const selected=find(b.builds,focus);
  return `<div class="pair"><section class="box"><h2>Scenario</h2><p>Enter GBP figures on a consistent tax basis. Assumes the fee percentage applies to price plus postage charged. No external fee rates are assumed.</p>
  ${entry('scenario',input('name','Scenario',selected?.name||'')+`<div class="fields">${[['price','Selling price'],['delivery','Delivery charged'],['parts','Parts cost'],['pack','Packaging'],['postage','Postage cost'],['fixed','Fixed fee'],['hourly','Hourly labour'],['overhead','Period overhead']].map(([k,t])=>num(k,t,k==='parts'&&selected?buildCost(b,selected)/100:0)).join('')}
  ${num('rate','Variable fee %',0,0,100)+num('minutes','Minutes per unit',0,0,1440,1)+num('volume','Period units',10,1,50000,1)}</div><div id="live"></div>`,'Save scenario')}
  <div class="row"><h2>Target calculator</h2>${num('target','Target for the period · £',0,0,1000000)}
  <div id="projection"></div></div></section>
  <section class="box"><h2>Compare scenarios</h2>${list(b.scenarios,s=>`<h3>${esc(s.name)}</h3>${forecastView(s)}<p>Period with parts −10% · ${money(forecast(s,-10).period)}<br>Period with parts +10% · ${money(forecast(s,10).period)}</p>${btn('reuse','Use figures',s.id)}${btn('removeScenario','Delete scenario',s.id)}`)}</section></div>`
 }
 return `<section class="box"><h2>Review queue</h2><p>Read the full review before publishing. Decline personal details, spam or inappropriate content. Only the rating and text become public. Decisions apply immediately when connected.</p>
 <div class="actions">${btn('queue','Pending','pending')+btn('queue','Published','approved')+btn('queue','Declined','declined')}</div><div id="queue"></div></section>`
}
export function forecastView(s){
 const f=forecast(s);
 return `<div class="stat">${money(f.period)} / ${s.volume} units</div><p>Per unit · ${money(f.sales)} receipts · ${money(f.fees)} fees · ${money(f.labour)} labour<br>Before labour ${money(f.cash)} · after labour ${money(f.net)} (${f.margin.toFixed(1)}%)<br>Units to recover overhead · ${f.breakEven??'No positive contribution'}</p>`
}
