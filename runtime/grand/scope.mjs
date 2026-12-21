// One interpretation of the existing NEXUS projection. No cost or fee calculations.
import {periodRows} from './commercial-summary.mjs?build=eternity1';
import {validateRange} from './model.mjs';
import {validBusinessDate} from '../orders/commercial-date.mjs?build=sentinel77a-c1';
const int=Number.isSafeInteger;
const amount=n=>int(n)&&Math.abs(n)<=1e12;
const kinds=['complete','estimated','partial','unknown','unavailable','review','notApplicable'];
const fail=()=>{throw Error('Order evidence changed or is incomplete. Reload this period.');};
export const financeURL=r=>'/admin/omniscience/?'+new URLSearchParams({from:r.from,to:r.to});
export function explanation(e){
 if(e.adPolicy==='hold')return 'Advertising conflict';
 if(e.kind==='review')return 'Review financial evidence';
 if(e.kind==='unavailable')return 'Evidence unavailable';
 if(e.acquisition==null)return 'Acquisition cost missing';
 if(e.kind==='partial')return 'Partial costs · check fees and fulfilment';
 if(e.kind==='estimated')return e.acquisitionEstimated?'Estimated acquisition':'Estimated contribution';
 return e.kind==='complete'?'Complete':'Incomplete evidence';
}
export function scope(records,range){
 validateRange(range.from,range.to);
 if(!Array.isArray(records)||records.length>500||records.some(r=>!r))fail();
 const rows=periodRows(records,range);
 if(!rows)fail();
 const buckets=new Map();
 for(const [i,r] of records.entries()){
  if(!validBusinessDate(r.day)||!r.orderId.trim()||!amount(r.total)||r.total<0||!amount(r.refund)||r.refund<0)fail();
  const row=rows[i],e=row.currentEvidence;
  const g=buckets.get(r.currency)??{currency:r.currency,ledger:0,ledgerMinor:0,ledgerRefund:0,excluded:0,excludedMinor:0,tests:0,archived:0,
   orders:0,gross:0,refund:0,net:0,complete:0,completeMinor:0,estimated:0,estimatedMinor:0,unresolved:0,
   missing:0,provisional:0,held:0,estimatedCosts:0};
  buckets.set(r.currency,g);
  g.ledger++;g.ledgerMinor+=r.total;g.ledgerRefund+=r.refund;
  if(e.excluded){
   g.excluded++;g.excludedMinor+=r.total;
   if(r.classifiedTest)g.tests++;else g.archived++;
   e.kind=r.classifiedTest?'test excluded':'archived';
   continue;
  }
  if(!kinds.includes(r.kind)||r.acquisition!=null&&!amount(r.acquisition))fail();
  g.orders++;g.gross+=r.total;g.refund+=r.refund;g.net+=r.total-r.refund;
  e.version=r.evidenceVersion;
  e.acquisition=r.acquisition??null;
  e.acquisitionEstimated=r.estimatedCost===true;
  if(e.acquisition==null)g.missing++;
  else if(e.acquisitionEstimated)g.estimatedCosts++;
  if(e.adPolicy==='hold'){g.held++;e.kind='review';}
  if(e.adPolicy==='provisional')g.provisional++;
  if(e.kind==='complete'||e.kind==='estimated'){
   if(!amount(r.contribution)||e.kind==='complete'&&e.acquisitionEstimated)fail();
   g[e.kind]++;g[e.kind+'Minor']+=r.contribution;
  }else g.unresolved++;
 }
 return {rows,groups:[...buckets.values()].sort((a,b)=>a.currency.localeCompare(b.currency))};
}
// Fail closed if the saved ledger and the current projection describe different populations.
export function reconcile(view,report,live){
 if(!Array.isArray(report?.totals)||!Array.isArray(live)||report.orderCount!==view.rows.length||
   view.groups.length!==report.totals.length||view.groups.filter(g=>g.orders).length!==live.length)fail();
 for(const g of view.groups){
  const saved=report.totals.find(t=>t.currency===g.currency);
  if(!saved||saved.orders!==g.ledger||saved.buyerPaid!==g.ledgerMinor||saved.actualRefund!==g.ledgerRefund)fail();
  if(!g.orders)continue;
  const projected=live.find(t=>t.currency===g.currency);
  if(!projected||['orders','estimated','complete'].some(k=>projected[k]!==g[k])||
    (projected.estimatedMinor??0)!==g.estimatedMinor||(projected.completeMinor??0)!==g.completeMinor||
    projected.acquisitionKnown!==g.orders-g.missing||projected.acquisitionEstimated!==g.estimatedCosts||
    projected.review+projected.partial+projected.unknown+projected.unavailable!==g.unresolved)fail();
 }
 return view;
}

export function inspectCosts(row,payload){
 const r=payload?.records?.[0],e=row.currentEvidence,c=r?.calculation;
 if(payload?.version!==1||payload.records?.length!==1||!r||e.excluded||r.classifiedTest!==false||r.archived!==false||
    r.orderId!==row.id||r.reference!==row.reference||r.total!==row.total||r.currency!==row.currency||
    r.channel!==row.channel||r.refund!==row.refund||!/^[a-f0-9]{64}$/.test(e.version)||r.evidenceVersion!==e.version||
    !c||!Array.isArray(c.unknown)||!Array.isArray(c.provisional)||!Array.isArray(c.conflicts))fail();
 const labels=items=>[...new Set(items.map(name=>{
  if(typeof name!=='string')return 'Review order evidence';
  if(/^Acquisition(?: |$)/i.test(name))return 'Component costs';
  if(/^shipping$/i.test(name))return 'Postage';
  if(/^packaging$/i.test(name))return 'Packaging';
  if(/advertising/i.test(name))return 'Advertising fees';
  if(/pass-through/i.test(name))return 'Marketplace deductions';
  if(/tax/i.test(name))return 'Tax review';
  if(/transaction/i.test(name))return 'Transaction fees';
  if(/settlement/i.test(name))return 'Settlement';
  return 'Review order evidence';
 }))];
 const costs=[['Parts',c.cogsMinor],['Packaging',c.fulfilmentCosts?.packaging],['Postage',c.fulfilmentCosts?.shipping],['Fees',c.feesMinor]];
 if(costs.some(([,v])=>v!=null&&!amount(v)))fail();
 return {costs,missing:labels(c.unknown),provisional:labels(c.provisional),review:!!c.conflicts.length||r.kind==='review'};
}
