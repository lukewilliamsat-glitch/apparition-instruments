const countOk=n=>Number.isSafeInteger(n)&&n>=0;
export function evidencePulse(overview,now=Date.now()){
 const events=(Array.isArray(overview?.activity)?overview.activity:[]).filter(x=>x?.data);
 function latest(action,operation){
  const row=events.find(e=>e.action===action&&(!operation||operation===e.data.operation));
  const elapsed=now-Date.parse(row?.at);
  const fresh=overview?.connected===true&&Number.isFinite(elapsed)&&elapsed>=-60000&&elapsed<1200000;
  return {data:row?.data??{},at:row?.at,fresh};
 }
 const stock=latest('nexus-outbound','Listing stock'),d=stock.data;
 const rows=Array.isArray(d.readings)?d.readings:[],seen=new Set(),invalid=new Set();
 for(const x of rows){
  if(!x?.key||seen.has(x.key)||!countOk(x.available)||!countOk(x.expected))invalid.add(x?.key);
  seen.add(x?.key);
 }
 const matched=rows.filter(x=>!invalid.has(x?.key)&&x.available===x.expected).length;
 const valid=[d.examined,d.held,d.aligned,d.confirmed].every(countOk)&&d.examined>0&&d.examined<=40&&
  d.examined===d.aligned+d.confirmed+d.held&&rows.length<=d.examined&&!invalid.size;
 const reasons=d.reasons&&typeof d.reasons==='object'?Object.entries(d.reasons).filter(([,v])=>countOk(v)&&v>0):[];
 const finance=latest('autonomy-finance-reconciliation'),f=finance.data;
 const watch=latest('fulfilment-check'),w=watch.data;
 const issues=Array.isArray(overview?.issues)?overview.issues.filter(i=>i.kind==='fulfilment'):null;
 const financeOk=[f.examined,f.applied,f.deferred,f.review].every(countOk)&&typeof f.stopped==='boolean'&&f.applied+f.deferred<=f.examined;
 const watchOk=[w.checked,w.updated,w.held].every(countOk)&&w.checked===w.updated+w.held;
 return {
  stock:{...stock,rows,invalid,matched,valid,reasons,clear:valid&&stock.fresh&&matched===d.examined&&!d.held&&!reasons.length},
  finance:{...finance,valid:financeOk,clear:financeOk&&finance.fresh&&!f.deferred&&!f.review&&!f.stopped},
  watch:{...watch,issues,valid:watchOk,clear:watchOk&&watch.fresh&&!w.held&&issues?.length===0&&overview.issueCount<=overview.issues.length}
 };
}
export function orderConcern(row){
 if(!row.local&&row.commercial?.mode==='historical')return 'history';
 const open=['pending','ready_to_dispatch','in_production'].includes(row.local?.status);
 if(open&&(row.payment!=='PAID'||row.cancellation!=='NONE_REQUESTED'||row.refunds?.length||
     row.cost!==row.local.total_pence||row.postage!==row.local.delivery_pence||
     row.local.payment_status!=='paid'||row.local.refunded_pence!==0))return 'conflict';
 if(open&&row.fulfilment==='FULFILLED')return 'shipped';
 if(open&&row.fulfilment!=='NOT_STARTED')return 'conflict';
 if(!row.local&&row.fulfilment==='FULFILLED')return 'history';
 return '';
}
export function mappedUnits(line){
 const units=line.mapping?.units;
 const qty=line.qty;
 const count=Number.isSafeInteger(units)&&units>0&&Number.isSafeInteger(qty)&&qty>0&&Number.isSafeInteger(qty*units)?qty*units:null;
 return (count===null?qty+' offers · verify pack size':count+' × '+line.mapping.sku+(units>1?' ('+qty+' × '+units+')':''));
}
