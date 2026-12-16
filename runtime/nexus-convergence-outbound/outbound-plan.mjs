// Outbound commercial plan. No implicit allocation and no raw provider writes here.
// Callers must obtain seller-scoped live evidence and an enforceable allocation receipt.
const integer=(x,min=0,max=999999)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const listing=x=>typeof x==='string'&&/^[0-9]{10,20}$/.test(x);
const sku=x=>typeof x==='string'&&x.length>0&&x.length<=80&&!/[\u0000-\u001f]/.test(x);
const key=o=>o.listing+'\u0000'+o.sku;
const modern=x=>typeof x==='string'&&/^\d{2}-\d{5}-\d{5}$/.test(x);
const opaque=x=>typeof x==='string'&&/^[A-Za-z0-9_.!:-]{1,120}$/.test(x);
const fresh=(t,now)=>Number.isFinite(Date.parse(t))&&Date.parse(t)>=now-60000&&Date.parse(t)<=now;
const lineKey=rows=>{
 if(!Array.isArray(rows)||!rows.length||rows.length>10||rows.some(x=>!opaque(x?.lineItemId)||!integer(x.quantity,1,99))||new Set(rows.map(x=>x.lineItemId)).size!==rows.length)return null;
 return JSON.stringify(rows.map(x=>[x.lineItemId,x.quantity]).sort((a,b)=>a[0].localeCompare(b[0])));
};
export function stockPlan({pool,offers,allocation,now}){
 const held=reason=>({status:'held',reason,changes:[]});
 if(!pool||!opaque(pool.target)||pool.reservationIntegrity!=='consistent'||pool.balanceDelta!==0||!integer(pool.availableUnits)||!opaque(pool.revision))return held('inventory-unreconciled');
 if(!Array.isArray(offers)||!offers.length||offers.length>100||offers.some(x=>x.target!==pool.target||!listing(x.listing)||!sku(x.sku)||!integer(x.units,1,20))||new Set(offers.map(key)).size!==offers.length)return held('ambiguous-offer-scope');
 if(!allocation||allocation.target!==pool.target||allocation.poolRevision!==pool.revision||!opaque(allocation.receipt)||allocation.enforced!==true||!integer(allocation.websiteUnits)||!Array.isArray(allocation.offers)||allocation.offers.length!==offers.length||new Set(allocation.offers.map(key)).size!==offers.length)return held('enforced-allocation-required');
 const quotas=new Map(allocation.offers.map(x=>[key(x),x]));
 let demand=allocation.websiteUnits,matchedDemand=0;const changes=[];
 for(const o of offers){
  const q=quotas.get(key(o));
  if(!q||!integer(q.quantity)||q.units!==o.units||o.active!==true||o.mappingVerified!==true||o.sellerVerified!==true||!fresh(o.observedAt,now)||!integer(o.providerQuantity)||!opaque(o.providerRevision)||!['trading','inventory'].includes(o.model))return held('exact-live-listing-required');
  if(o.units>1){
   if(o.measuredSet!==true||q.measuredSet!==true)return held('accepted-measured-set-required');
   matchedDemand+=q.quantity;
  }
  demand+=q.quantity*o.units;
  if(q.quantity===0&&o.zeroKeepsActive!==true)return held('zero-quantity-may-end-listing');
  if(q.quantity!==o.providerQuantity)changes.push({listing:o.listing,sku:o.sku,model:o.model,from:o.providerQuantity,to:q.quantity,providerRevision:o.providerRevision});
 }
 if(matchedDemand>0&&(!integer(pool.acceptedAvailableSets)||matchedDemand>pool.acceptedAvailableSets))return held('insufficient-measured-sets');
 if(demand>pool.availableUnits)return held('shared-pool-overallocated');
 return {status:changes.length?'planned':'current',allocationReceipt:allocation.receipt,poolRevision:pool.revision,websiteUnits:allocation.websiteUnits,allocatedUnits:demand,changes};
}
export function dispatchPlan({local,order,fulfillments,now}){
 const held=reason=>({status:'held',reason});
 if(!local||!modern(local.ref)||!opaque(local.revision)||local.payment!=='paid'||local.refund!==0||local.archived!==false||local.privacyClear!==true||local.packed!==true||local.shipmentConfirmed!==true||!opaque(local.carrier)||!opaque(local.tracking)||!Number.isFinite(Date.parse(local.shippedAt))||Date.parse(local.shippedAt)>now||Date.parse(local.shippedAt)<now-7*86400000)return held('local-dispatch-evidence');
 const expected=lineKey(local.lines);
 if(!expected||!order||order.ref!==local.ref||order.sellerVerified!==true||!fresh(order.observedAt,now)||order.payment!=='PAID'||order.cancellation!=='NONE_REQUESTED'||lineKey(order.lines)!==expected||order.refunded!==false)return held('exact-provider-order-required');
 if(!fulfillments||fulfillments.complete!==true||!fresh(fulfillments.observedAt,now)||!Array.isArray(fulfillments.rows)||fulfillments.rows.length>40)return held('complete-provider-fulfillment-read-required');
 const rows=fulfillments.rows;
 const exact=rows.filter(x=>opaque(x.id)&&x.carrier===local.carrier&&x.tracking===local.tracking&&lineKey(x.lines)===expected);
 if(exact.length===1&&rows.length===1)return {status:'already-confirmed',receiptId:exact[0].id};
 if(rows.length||order.fulfillment!=='NOT_STARTED'||order.lines.some(x=>x.status!=='NOT_STARTED'))return held('existing-or-partial-fulfillment');
 return {status:'planned',revision:local.revision,ref:local.ref,payload:{lineItems:local.lines.map(({lineItemId,quantity})=>({lineItemId,quantity})),shippedDate:new Date(local.shippedAt).toISOString(),shippingCarrierCode:local.carrier,trackingNumber:local.tracking}};
}
// A durable intent must be claimed atomically by the existing authenticated job capability.
// A previously attempted intent is never posted again; provider reads reconcile uncertainty.
export async function executeDispatch({read,claim,markAttempt,post,finish,clock=Date.now}){
 const initial=await read();
 const p=dispatchPlan({...initial,now:clock()});
 if(p.status==='held')return p;
 if(p.status==='already-confirmed')return {status:'already-confirmed',receiptId:p.receiptId};
 const intent=await claim({ref:p.ref,revision:p.revision,payload:p.payload});
 if(!intent||!opaque(intent.id)||!['fresh','attempted'].includes(intent.state))return {status:'held',reason:'durable-intent-required'};
 if(intent.state==='attempted')return {status:'held',reason:'prior-attempt-unresolved'};
 const again=dispatchPlan({...await read(),now:clock()});
 if(again.status==='already-confirmed'){await finish(intent.id,{state:'confirmed',receiptId:again.receiptId});return again;}
 if(again.status!=='planned'||again.ref!==p.ref||again.revision!==p.revision||JSON.stringify(again.payload)!==JSON.stringify(p.payload))return {status:'held',reason:'dispatch-evidence-changed'};
 if(await markAttempt(intent.id)!==true)return {status:'held',reason:'attempt-not-claimed'};
 // A timeout or rejected response is ambiguous: read back, never send a second POST.
 try{await post(p.ref,p.payload);}catch{}
 let verified;
 try{verified=dispatchPlan({...await read(),now:clock()});}catch{}
 if(verified?.status==='already-confirmed'){await finish(intent.id,{state:'confirmed',receiptId:verified.receiptId});return verified;}
 await finish(intent.id,{state:'uncertain'});
 return {status:'held',reason:'provider-outcome-unconfirmed'};
}

// One bounded listing change per claimed intent. Reductions precede increases.
// Each action must be revalidated against the entire pool, and a claimed allocation
// must remain enforceable by all stock-consuming paths until the readback.
export async function executeStock({read,claim,markAttempt,write,finish,clock=Date.now}){
 const p=stockPlan({...await read(),now:clock()});
 if(p.status!=='planned')return p;
 const sorted=[...p.changes].sort((a,b)=>Number(a.to>a.from)-Number(b.to>b.from)||key(a).localeCompare(key(b)));
 const change=sorted[0];
 const intent=await claim({poolRevision:p.poolRevision,allocationReceipt:p.allocationReceipt,change});
 if(!intent||!opaque(intent.id)||!['fresh','attempted'].includes(intent.state))return {status:'held',reason:'durable-intent-required'};
 if(intent.state==='attempted')return {status:'held',reason:'prior-attempt-unresolved'};
 const latest=stockPlan({...await read(),now:clock()});
 if(latest.status!=='planned'||latest.poolRevision!==p.poolRevision||latest.allocationReceipt!==p.allocationReceipt||
 JSON.stringify([...latest.changes].sort((a,b)=>Number(a.to>a.from)-Number(b.to>b.from)||key(a).localeCompare(key(b)))[0])!==JSON.stringify(change))return {status:'held',reason:'allocation-or-listing-changed'};
 if(await markAttempt(intent.id)!==true)return {status:'held',reason:'attempt-not-claimed'};
 try{await write(change);}catch{}
 let snapshot;
 try{snapshot=await read();}catch{}
 // A complete fresh seller-scoped observation is authoritative, not a write response.
 const observed=snapshot?.offers?.filter(o=>key(o)===key(change));
 const finalPlan=snapshot?stockPlan({...snapshot,now:clock()}):null;
 if(finalPlan&&['planned','current'].includes(finalPlan.status)&&snapshot.pool?.revision===p.poolRevision&&snapshot.allocation?.receipt===p.allocationReceipt&&observed?.length===1&&observed[0].sellerVerified===true&&observed[0].mappingVerified===true&&fresh(observed[0].observedAt,clock())&&observed[0].providerQuantity===change.to){
  await finish(intent.id,{state:'confirmed',quantity:change.to});return {status:'confirmed',listing:change.listing,sku:change.sku,quantity:change.to};
 }
 await finish(intent.id,{state:'uncertain'});return {status:'held',reason:'provider-outcome-unconfirmed'};
}
