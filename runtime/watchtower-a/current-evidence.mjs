import {financeDraft} from '../orders/finance-ui.mjs?build=marketplace116';
import {financeSummary,partialContribution,withTrustedFacts} from '../orders/eclipse-model.mjs?build=coronation122';
import {applyRecordedEvidence} from '../orders/evidence.mjs?build=eclipse122-legacy-cost';
const canonical=x=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
export function needsEvidence(row){
 return row.current!==false&&(!row.finance||row.finance.lines?.some(l=>l.costState==='unknown')||['shipping','packaging'].some(k=>row.finance.costs?.[k]?.state!=='confirmed'));
}
export function interpretation(doc,current=true,conflicts=[]){
 if(!doc||current===false)return {kind:current===false?'review':'unknown',acquisition:null,contribution:null,acquisitionEstimated:false};
 const r=financeSummary(doc),c=r.calculation;
 if(!c||conflicts.length)return {kind:'review',acquisition:null,contribution:null,acquisitionEstimated:false};
 const acquisition=c.cogsMinor??null,acquisitionEstimated=doc.lines.some(l=>l.costState==='estimated');
 if(c.status==='unreconciled')return {kind:'review',acquisition,acquisitionEstimated,contribution:null};
 if(Number.isSafeInteger(r.contribution))return {kind:c.status==='recorded'?'complete':'estimated',acquisition,acquisitionEstimated,contribution:r.contribution};
 const p=partialContribution(doc,c);
 return {kind:p?'partial':'unknown',acquisition,acquisitionEstimated,contribution:p?.amount??null};
}
export function projectRow(row,raw,record,evidence){
 if(row.current===false)return {...row,currentEvidence:interpretation(row.finance,false)};
 if(!needsEvidence(row))return {...row,currentEvidence:interpretation(row.finance)};
 if(!raw||raw.id!==row.id||raw.currency!==row.currency||raw.sales_channel!==row.channel||raw.total_pence!==row.total||!Array.isArray(raw.items)||raw.items.length!==row.items.length)throw Error('Order changed while loading current evidence.');
 if(!raw.items.every((item,i)=>item.quantity===row.items[i].quantity&&item.lineTotal===row.items[i].lineTotal&&item.sku===row.items[i].sku&&(item.productId||item.snapshot?.componentId||item.snapshot?.assemblyId||'')===row.items[i].productId))throw Error('Order lines changed while loading current evidence.');
 if(record?.version!==1||record.orderId!==row.id||record.orderBasisMatches!==true||canonical(record.document??null)!==canonical(row.finance??null)||evidence?.orderId!==row.id||evidence.orderBasisHash!==record.orderBasisHash)throw Error('Financial evidence changed while loading.');
 const order={id:row.id,channel:row.channel,items:raw.items,pricing:{delivery:raw.delivery_pence,total:raw.total_pence},paymentStatus:raw.payment_status,paidAt:raw.paid_at,refundedPence:raw.refunded_pence,providerBacked:row.channel==='WEBSITE'&&!!raw.paid_at};
 if(!row.finance&&row.currency!=='GBP')return {...row,currentEvidence:interpretation(null)};
 const draft=row.finance||withTrustedFacts(financeDraft(order),order);
 const result=applyRecordedEvidence(draft,evidence,order);
 return {...row,currentEvidence:interpretation(result.document,true,result.conflicts)};
}
export async function projectRows(rows,readRaw,readRecord,readEvidence,signal){
 const pending=rows.filter(needsEvidence);
 const source=pending.length?await readRaw(pending.map(r=>r.id),signal):[];
 const byId=new Map(source.map(r=>[r.id,r])),result=[];
 for(let start=0;start<rows.length;start+=4){
  signal?.throwIfAborted();
  result.push(...await Promise.all(rows.slice(start,start+4).map(async row=>{
   if(!needsEvidence(row))return {...row,currentEvidence:interpretation(row.finance,row.current)};
   try{const [record,evidence]=await Promise.all([readRecord(row.id,signal),readEvidence(row.id,signal)]);return projectRow(row,byId.get(row.id),record,evidence);}
   catch(error){signal?.throwIfAborted();return {...row,currentEvidence:{kind:'unavailable',acquisition:null,contribution:null,acquisitionEstimated:false}};}
  })));
 }
 return result;
}
export function evidenceTotals(rows){
 const groups=new Map();
 for(const row of rows){
  if(!groups.has(row.currency))groups.set(row.currency,{currency:row.currency,orders:0,acquisitionKnown:0,acquisitionEstimated:0,acquisitionMinor:0,complete:0,estimated:0,partial:0,unknown:0,review:0,unavailable:0,completeMinor:0,estimatedMinor:0});
  const g=groups.get(row.currency),e=row.currentEvidence||{kind:'unavailable'};
  g.orders++;g[e.kind]++;
  if(Number.isSafeInteger(e.acquisition)){g.acquisitionKnown++;g.acquisitionMinor+=e.acquisition;if(e.acquisitionEstimated)g.acquisitionEstimated++;}
  if(e.kind==='complete')g.completeMinor+=e.contribution;
  if(e.kind==='estimated')g.estimatedMinor+=e.contribution;
 }
 return [...groups.values()];
}
