import {pence,orderIdentity} from './autonomy-orders.mjs';

const orderId=value=>typeof value==='string'&&/^\d{2}-\d{5}-\d{5}$/.test(value);
const empty=value=>value==null||(Array.isArray(value)&&!value.length);
const aliases=o=>[...new Set([o.orderId,o.legacyOrderId].filter(orderIdentity).map(x=>x.toLowerCase()))];
const byId=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0;

// Only the fields compared against the original sale cross the RPC boundary.
// A provider line quantity is the number of offers, not the number of parts.
export function receipt(o,from,now){
 const created=Date.parse(o?.creationDate),p=o?.pricingSummary,lines=o?.lineItems;
 if(!orderId(o?.orderId)||!Number.isFinite(created)||created<from||created>now||
   o.orderPaymentStatus!=='PAID'||o.orderFulfillmentStatus!=='FULFILLED'||
   o.cancelStatus?.cancelState!=='NONE_REQUESTED'||!empty(o.cancelStatus.cancelRequests)||
   !empty(o.paymentSummary?.refunds)||!empty(o.refunds)||!Array.isArray(lines)||!lines.length||lines.length>10||
   (o.legacyOrderId!=null&&!orderIdentity(o.legacyOrderId)))return null;
 const total=pence(p?.total),postage=pence(p?.deliveryCost);
 if(!(total>0&&postage!==null&&postage>=0))return null;
 const evidence=[];
 for(const x of lines){
  if(!orderIdentity(x?.lineItemId)||!/^\d{6,20}$/.test(x.legacyItemId)||typeof x.legacyItemId!=='string'||
    !Number.isSafeInteger(x.quantity)||x.quantity<1||x.quantity>99||!empty(x.refunds)||
    x.lineItemFulfillmentStatus!=='FULFILLED'||(x.legacyVariationId!=null&&!orderIdentity(x.legacyVariationId))||
    typeof x.sku!=='string'||!x.sku.trim()||x.sku.length>150)return null;
  const base=pence(x.lineItemCost),cost=pence(x.discountedLineItemCost??x.lineItemCost);
  if(!(base>0&&cost>0&&cost<=base))return null;
  evidence.push({id:x.lineItemId,listing:x.legacyItemId,sku:x.sku,variationId:x.legacyVariationId??'',qty:x.quantity,base,total:cost});
 }
 if(new Set(evidence.map(x=>x.id)).size!==lines.length||evidence.reduce((s,x)=>s+x.total,postage)!==total)return null;
 return {ref:o.orderId,legacy:o.legacyOrderId??null,created:new Date(created).toISOString(),total,postage,
  payment:'PAID',fulfilment:'FULFILLED',cancel:'NONE_REQUESTED',refunds:0,lines:evidence.sort(byId)};
}

export async function inspect({raw,locals,from,now,exact}){
 if(!Number.isFinite(from)||!Number.isFinite(now)||from<now-604800000||from>=now)throw Error('Invalid window');
 const seen=new Map(),byRef=new Map(),review=new Map(),candidates=[];
 for(const o of raw)for(const id of aliases(o))seen.set(id,(seen.get(id)||0)+1);
 for(const row of locals){
  if(!orderIdentity(row.external_reference))continue;
  const key=row.external_reference.toLowerCase();
  if(!byRef.has(key))byRef.set(key,new Map());
  byRef.get(key).set(row.id,row);
 }
 for(const o of raw){
  const ref=o.orderId,date=Date.parse(o.creationDate);
  if(!Number.isFinite(date)||date<from||date>now||!orderId(ref))continue;
  const keys=aliases(o),matches=new Map(keys.flatMap(key=>[...(byRef.get(key)||[])]));
  const [local]=matches.values();
  if(matches.size>1||keys.some(key=>seen.get(key)!==1)||local&&local.external_reference!==ref){
   review.set(ref,{ref,reason:'identity'});continue;
  }
  if(!local){
   if(o.orderPaymentStatus==='PAID'&&o.cancelStatus?.cancelState!=='CANCELED'&&
     (o.orderFulfillmentStatus!=='NOT_STARTED'||now-date>=600000))
    review.set(ref,{ref,reason:'missing'});
   continue;
  }
  if(!['pending','ready_to_dispatch','in_production'].includes(local.status))continue;
  if(o.cancelStatus?.cancelState!=='NONE_REQUESTED'||!empty(o.cancelStatus.cancelRequests)||o.orderPaymentStatus!=='PAID'||
    !empty(o.paymentSummary?.refunds)||!empty(o.refunds)||o.lineItems?.some(x=>!empty(x.refunds))){
   review.set(ref,{ref,reason:'payment'});continue;
  }
  if(o.orderFulfillmentStatus==='NOT_STARTED'&&o.lineItems?.every(x=>x.lineItemFulfillmentStatus==='NOT_STARTED'))continue;
  const proof=receipt(o,from,now);
  review.set(ref,{ref,reason:'conflict'});
  if(proof&&local.status==='pending'&&local.payment_status==='paid'&&local.refunded_pence===0&&
    local.total_pence===proof.total&&local.delivery_pence===proof.postage)candidates.push({proof,id:local.id});
 }
 // Never process a truncated batch. Rotate the bounded exact comparisons if
 // individual conflicts persist so one bad record cannot starve the next.
 if(review.size>50)throw Error('Review capacity exceeded');
 candidates.sort((a,b)=>a.proof.ref.localeCompare(b.proof.ref));
 const offset=candidates.length>10?Math.floor(now/300000)*10%candidates.length:0;
 const chosen=candidates.slice(offset).concat(candidates.slice(0,offset)).slice(0,10);
 if(chosen.length){
  const refs=chosen.map(x=>x.proof.ref),response=await exact(refs);
  if(!Array.isArray(response?.orders)||response.next||response.orders.length!==refs.length||
    new Set(response.orders.map(x=>x.orderId)).size!==refs.length||response.orders.some(x=>!refs.includes(x.orderId))||
    response.total!=null&&response.total!==refs.length)throw Error('Incomplete exact evidence');
  for(const {proof,id} of chosen){
   const fresh=receipt(response.orders.find(x=>x.orderId===proof.ref),from,now);
   if(fresh&&JSON.stringify(fresh)===JSON.stringify(proof))
    review.set(proof.ref,{ref:proof.ref,reason:'verified',id,proof});
  }
 }
 return [...review.values()];
}
