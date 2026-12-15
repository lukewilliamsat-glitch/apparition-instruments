// Pure, isolated external-write planning candidate. No network or storage access.
const number=n=>Number.isSafeInteger(n)&&n>=0;
const id=s=>typeof s==='string'&&/^[A-Za-z0-9!_-]{1,80}$/.test(s);
const nonempty=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=150&&!/[\u0000-\u001f]/.test(s);
const fresh=(time,now)=>Number.isFinite(Date.parse(time))&&Date.parse(time)<=now&&now-Date.parse(time)<=120000;
const review=reason=>({state:'review',reason});
const key=x=>JSON.stringify([x.listing,x.sku]);
export function stockPlan({pool,offers,allocation,subject,now}){
 if(!pool||!id(pool.target)||pool.reservationIntegrity!=='consistent'||pool.balanceDelta!==0||!number(pool.available))return review('Unreconciled stock');
 if(!allocation||allocation.subject!==subject||allocation.target!==pool.target||allocation.poolRevision!==pool.revision||allocation.committed!==true||!number(allocation.websiteUnits)||!number(allocation.marketplaceUnits)||allocation.websiteUnits+allocation.marketplaceUnits>pool.available)return review('Committed cross-channel allocation required');
 if(!Array.isArray(offers)||!offers.length||!Array.isArray(allocation.offers)||offers.length!==allocation.offers.length)return review('Complete offer coverage required');
 const keys=new Set(offers.map(key)),slots=new Map(allocation.offers.map(o=>[key(o),o]));
 if(keys.size!==offers.length||slots.size!==offers.length||[...keys].some(k=>!slots.has(k)))return review('Ambiguous offer allocation');
 let used=0;const changes=[];
 for(const o of offers){
  const slot=slots.get(key(o)),v=o.provider;
  if(o.target!==pool.target||o.units!==1||o.issue||!id(o.listing)||!nonempty(o.sku)||!number(slot.quantity)||!v||v.subject!==subject||v.listing!==o.listing||v.sku!==o.sku||v.active!==true||v.fixedPrice!==true||!fresh(v.observedAt,now)||!number(v.availableQuantity)||!['listing','inventory'].includes(v.model))return review('Verified ordinary offer identity required');
  used+=slot.quantity;
  if(slot.quantity===v.availableQuantity)continue;
  if(slot.quantity===0&&!(slot.allowZero===true&&v.keepsActiveAtZero===true))return review('Zero-quantity lifecycle not verified');
  if(v.model==='inventory'){
   if(!id(v.offerId)||v.onlyActiveOfferForSku!==true||v.marketplace!=='EBAY_GB'||!number(v.inventoryQuantity))return review('Complete Inventory API item/offer evidence required');
   changes.push({model:'inventory',listing:o.listing,sku:o.sku,previous:v.availableQuantity,quantity:slot.quantity,body:{requests:[{sku:o.sku,shipToLocationAvailability:{quantity:slot.quantity},offers:[{offerId:v.offerId,availableQuantity:slot.quantity}]}]}});
  }else{
   // Normalized Listing API input for the adapter; not a fabricated GraphQL schema.
   if(v.multipleSku===true&&v.variationIdentityVerified!==true)return review('Exact variation identity required');
   if(v.multipleSku!==true&&v.multipleSku!==false)return review('Listing model unavailable');
   changes.push({model:'listing',listing:o.listing,sku:o.sku,variation:v.multipleSku,previous:v.availableQuantity,quantity:slot.quantity});
  }
 }
 if(used>allocation.marketplaceUnits)return review('Offer allocations exceed marketplace pool');
 return {state:changes.length?'ready':'current',used,changes};
}
const lineMap=rows=>{
 if(!Array.isArray(rows)||!rows.length||rows.length>10)return null;
 const out=new Map();for(const r of rows){if(!id(r.lineItemId)||!number(r.quantity)||r.quantity===0||r.quantity>99||out.has(r.lineItemId))return null;out.set(r.lineItemId,r.quantity)}return out;
};
const same=(a,b)=>!!a&&!!b&&a.size===b.size&&[...a].every(([k,v])=>b.get(k)===v);
export function dispatchPlan({local,provider,fulfilments,subject,now}){
 if(!local||!id(local.ref)||!nonempty(local.eventId)||local.subject!==subject||local.payment!=='paid'||local.refunded!==0||!['dispatched','completed'].includes(local.status)||local.parcelVerified!==true||local.carrierVerified!==true||!nonempty(local.carrier)||!nonempty(local.tracking)||!Number.isFinite(Date.parse(local.shippedAt))||Date.parse(local.shippedAt)>now||now-Date.parse(local.shippedAt)>7*86400000)return review('Committed tracked parcel required');
 if(!provider||provider.subject!==subject||provider.ref!==local.ref||provider.payment!=='PAID'||provider.cancellation!=='NONE_REQUESTED'||provider.refunded!==0||!fresh(provider.observedAt,now)||provider.complete!==true)return review('Fresh exact paid provider order required');
 const lines=lineMap(local.lines),actual=lineMap(provider.lines);
 if(!same(lines,actual))return review('Provider line identities or quantities changed');
 if(!fulfilments||fulfilments.complete!==true||!fresh(fulfilments.observedAt,now)||fulfilments.ref!==local.ref||fulfilments.subject!==subject||!Array.isArray(fulfilments.rows))return review('Complete current shipment read required');
 const matches=fulfilments.rows.filter(x=>x.shippingCarrierCode===local.carrier&&x.trackingNumber===local.tracking&&same(lineMap(x.lineItems),lines)&&id(x.fulfillmentId));
 if(matches.length===1&&fulfilments.rows.length===1)return {state:'current',fulfillmentId:matches[0].fulfillmentId};
 if(fulfilments.rows.length)return review('Existing or partial shipment requires review');
 if(provider.fulfilment!=='NOT_STARTED'||provider.lines.some(x=>x.status!=='NOT_STARTED'))return review('Order already in fulfilment');
 return {state:'ready',ref:local.ref,eventId:local.eventId,body:{lineItems:local.lines.map(({lineItemId,quantity})=>({lineItemId,quantity})),shippedDate:new Date(local.shippedAt).toISOString(),shippingCarrierCode:local.carrier,trackingNumber:local.tracking}};
}
// Any ambiguous write response MUST be resolved with a fresh shipment read.
// The planner never retries a POST or treats an empty response as a receipt.
export function dispatchReadback(input){
 const outcome=dispatchPlan(input);
 return outcome.state==='current'?outcome:review('Shipment outcome not confirmed; do not automatically resend');
}
