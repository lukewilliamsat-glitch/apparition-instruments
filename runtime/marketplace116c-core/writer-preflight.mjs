const quantity=(value,min=0)=>Number.isSafeInteger(value)&&value>=min;
const text=value=>typeof value==='string'&&value.trim()!==''?value.trim():null;
const positive=entry=>quantity(entry?.quantity,1);
const writerNames=['Order import','Financial reconciliation','Listing stock','Dispatch'];

export function writerPreflight(operation,{enabled,claimed,account,expectedSubject,lease,sellerExpires,now,ready,permissions}){
 if(!writerNames.includes(operation)||enabled!==true||claimed!==operation||!lease||ready!==true||
  account?.marketplace!=='EBAY_GB'||!text(expectedSubject)||account.subject!==expectedSubject||
  !Number.isFinite(now)||!(sellerExpires>now)){
  return {allowed:false,reason:'Commercial capability is disabled or its verified production lease is unavailable.'};
 }
 const scope=operation==='Listing stock'?'sell.inventory':operation==='Dispatch'?'sell.fulfillment':null;
 if(scope&&!permissions?.includes('https://api.ebay.com/oauth/api_scope/'+scope))
  return {allowed:false,reason:'The seller has not granted the required eBay permission.'};
 return {allowed:true};
}

export function activeOrderPreflight(order,cutoverMs){
 const created=Date.parse(order?.date);
 if(!Number.isFinite(cutoverMs)||!Number.isFinite(created)||created<cutoverMs)
  return {eligible:false,reason:'Order is outside the approved commercial cutover.'};
 if(order.mode!=='new'||order.fulfilment!=='NOT_STARTED'||order.payment!=='PAID'||order.cancellation!=='NONE_REQUESTED')
  return {eligible:false,reason:'Payment, fulfilment or cancellation requires review.'};
 if(!text(order.externalReference)||!Array.isArray(order.lines)||!order.lines.length||
  order.lines.some(row=>!positive(row)||!text(row.sku)||row.validated!==true))
  return {eligible:false,reason:'Exact seller references and mapped quantities are required.'};
 return {eligible:true,stock:'deduct'};
}

export function sharedStockPreflight({available,preparedPairs,offers}){
 if(!quantity(available)||!quantity(preparedPairs)||!Array.isArray(offers)||!offers.length||
  offers.some(o=>!text(o.offerId)||!text(o.sku)||!quantity(o.cap)||![1,2].includes(o.units)||
   o.verified!==true||o.mode!=='inventory-api')){
  return {eligible:false,reason:'Verified Inventory API offers and authoritative capacity are required.'};
 }
 if(new Set(offers.map(o=>o.offerId)).size!==offers.length||new Set(offers.map(o=>o.sku)).size!==offers.length)
  return {eligible:false,reason:'Duplicate seller offer identity.'};
 // The two budgets come from the same locked stock pool: loose availability
 // already excludes every physical unit held in a measured set.
 const unitsLeft={1:available,2:preparedPairs};
 const quantities=offers.map(offer=>{
  const quantity=Math.min(offer.cap,unitsLeft[offer.units]);
  unitsLeft[offer.units]-=quantity;
  return {offerId:offer.offerId,sku:offer.sku,quantity};
 });
 return {eligible:true,quantities};
}

export function dispatchPreflight({order,shipment,observedFulfillments}){
 if(!['dispatched','completed'].includes(order?.state)||!text(order?.externalReference)||
  !text(shipment?.carrier)||!text(shipment?.tracking)||!Number.isFinite(Date.parse(shipment?.shippedAt))||
  !Array.isArray(shipment.lines)||!shipment.lines.length||!Array.isArray(observedFulfillments)){
  return {eligible:false,reason:'Verified dispatch, carrier, tracking and current provider evidence are required.'};
 }
 const quantities=new Map();
 for(const line of shipment.lines){
  if(!text(line?.id)||!positive(line)||quantities.has(line.id))
   return {eligible:false,reason:'Exact eBay line identities and quantities are required.'};
  quantities.set(line.id,line.quantity);
 }
 const identity=shipment.carrier+'|'+shipment.tracking;
 for(const fulfilled of observedFulfillments){
  if(!Array.isArray(fulfilled.lines)||fulfilled.lines.some(line=>!text(line?.id)||!positive(line)))
   return {eligible:false,reason:'The existing eBay shipment requires review.'};
  const sameTracking=fulfilled.carrier+'|'+fulfilled.tracking===identity;
  const exact=fulfilled.lines.length===quantities.size&&new Set(fulfilled.lines.map(line=>line.id)).size===quantities.size&&
   fulfilled.lines.every(line=>quantities.get(line.id)===line.quantity);
  if(sameTracking&&exact)return {eligible:false,existing:true};
  if(sameTracking||fulfilled.lines.some(line=>quantities.has(line.id)))
   return {eligible:false,reason:'An existing eBay fulfilment overlaps the shipment.'};
 }
 return {eligible:true,lines:shipment.lines.map(({id,quantity})=>({lineItemId:id,quantity}))};
}
