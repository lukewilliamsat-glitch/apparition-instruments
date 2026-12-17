// Summaries of the existing ECLIPSE projection only. No second cost engine.
const integer=n=>Number.isSafeInteger(n);
const eligible=r=>r.classifiedTest===false&&r.archived===false;
const day=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s));
const keyOf=i=>typeof i.productId==='string'&&i.productId?i.productId:typeof i.sku==='string'&&i.sku?i.sku:null;
export function periodRows(records,range){
 if(!Array.isArray(records)||records.some(r=>!day(r.day)||r.day<range.from||r.day>range.to||
  typeof r.orderId!=='string'||typeof r.classifiedTest!=='boolean'||typeof r.archived!=='boolean'||!integer(r.total)||!integer(r.refund)||
  !['WEBSITE','EBAY','DIRECT'].includes(r.channel)||!['GBP','USD','EUR'].includes(r.currency)))return null;
 if(new Set(records.map(r=>r.orderId)).size!==records.length)return null;
 return records.map(r=>({id:r.orderId,day:r.day,reference:r.reference,channel:r.channel,currency:r.currency,total:r.total,refund:r.refund,items:[],
  currentEvidence:{excluded:!eligible(r),kind:r.kind,adStatus:r.advertisingEvidence?.status,adPolicy:r.advertisingEvidence?.calculationPolicy}}));
}
export function commercialSummary(records,range){
 if(!periodRows(records,range))return null;
 const days=(Date.parse(range.to)-Date.parse(range.from))/86400000+1;
 if(!integer(days)||days<1)return null;
 const products=new Map(),ads=new Map();let excludedLines=0;
 for(const r of records.filter(eligible)){
  if(r.channel==='EBAY'){
   let a=ads.get(r.currency);if(!a){a={currency:r.currency,orders:0,matched:0,minor:0};ads.set(r.currency,a);}
   a.orders++;
   if(r.advertisingEvidence?.observedPair===true&&r.advertisingEvidence?.calculationPolicy!=='hold'&&integer(r.adMinor)){
    a.matched++;a.minor+=r.adMinor;
   }
  }
  const items=Array.isArray(r.items)?r.items:[];
  if(!items.length){excludedLines++;continue;}
  for(const i of items){
   const key=keyOf(i);
   if(!key||!integer(i.quantity)||i.quantity<1||!integer(i.lineTotal)||i.lineTotal<0){excludedLines++;continue;}
   // Keep each SKU/channel/currency separate; display product ID if no SKU is present.
   const identity=JSON.stringify([key,i.sku||null,r.channel,r.currency]);
   let g=products.get(identity);
   if(!g){g={product:i.sku||key,channel:r.channel,currency:r.currency,units:0,sales:0,complete:0,estimated:0,completeCount:0,estimatedCount:0,unresolved:0};products.set(identity,g);}
   g.units+=i.quantity;g.sales+=i.lineTotal;
   if(items.length===1&&integer(r.contribution)&&r.kind==='complete'){g.complete+=r.contribution;g.completeCount++;}
   else if(items.length===1&&integer(r.contribution)&&r.kind==='estimated'){g.estimated+=r.contribution;g.estimatedCount++;}
   else if(items.length===1)g.unresolved++;
  }
 }
 return {products:[...products.values()].map(g=>({...g,rate:Math.round(g.units*30/days*10)/10})).sort((a,b)=>b.units-a.units||a.product.localeCompare(b.product)),ads:[...ads.values()],excludedLines};
}
