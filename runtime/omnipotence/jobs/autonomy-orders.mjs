export const orderIdentity=value=>typeof value==='string'&&/^[A-Za-z0-9!_-]{1,80}$/.test(value);
const positive=value=>Number.isSafeInteger(value)&&value>0&&value<=99;
const clean=(v,max=150)=>typeof v==='string'?v.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,max):'';
export function pence(amount){
 if(amount?.currency!=='GBP'||!/^-?\d{1,9}(\.\d{1,2})?$/.test(amount.value)) return null;
 const value=String(amount.value),[whole,fraction='']=value.replace(/^-/,'').split('.');
 return (value.startsWith('-')?-1:1)*(Number(whole)*100+Number(fraction.padEnd(2,'0')));
}
export function mappingFor(line, catalogue, overrides){
 const sku=clean(line.sku).toLowerCase(),listing=clean(line.legacyItemId,25);
 // A two-pack is one provider line and two physical units. Scope by listing AND seller SKU.
 const local=catalogue.filter(rule=>rule.listing===listing);
 const offerLabel=value=>clean(value).toLowerCase().replace(/[–—]/g,'-').replace(/\s+/g,' ');
 const variation=offerLabel(line.variation);
 const match=local.filter(rule=>sku&&[rule.sku,rule.alias].some(s=>s?.toLowerCase()===sku)||
   !sku&&(local.length===1||variation&&offerLabel(rule.variation)===variation));
 if(match.length===1&&match[0].units===2&&sku&&match[0].sku.toLowerCase()===sku&&
    (!match[0].issue||listing==='128216323533'&&match[0].target==='cde-047'&&sku==='ai-cap-cde-225p-473j-m02')&&
    !overrides.some(r=>r.listing===listing&&r.sku?.toLowerCase()===sku))
   return {kind:'component',id:match[0].target,sku:match[0].sku,units:2};
 if(match.length===1&&match[0].units>1)return {sku:match[0].sku,id:match[0].target,units:match[0].units,
   issue:'Requires '+match[0].units+' accepted measured capacitor units per pair'};
 if(match.some(rule=>rule.issue)||local.some(rule=>rule.units>1)&&!match.length) return {issue:match[0]?.issue||'Exact offer or matched set required'};
 const matchingOverrides=overrides.filter(rule=>rule.listing===listing&&rule.sku===sku);
 if(matchingOverrides.length>1)return {issue:'Ambiguous seller SKU or variation mapping'};
 const override=matchingOverrides[0];
 if(local.some(rule=>rule.target==='AI-Pot-SS-AlphaMini-A500K')){
  if(match.length!==1||sku!=='ai-pot-alpha-a500k-mini-s01')return {issue:'Verified Alpha mini seller SKU required'};
  return {kind:'component',id:match[0].target,sku:match[0].sku,units:1,allocation:'marketplace-only'};
 }
 if(override?.variation_id&&override.variation_id!==line.legacyVariationId)return {issue:'The verified variation identity does not match'};
 if(override&&!override.active)return {issue:'Mapping disabled'};
 if(override)return {kind:override.kind,id:override.target,sku:match[0]?.sku||line.sku,units:1,revision:override.revision};
 if(match.length===1)return {kind:'component',id:match[0].target,sku:match[0].sku,units:match[0].units};
 return {issue:'Mapping required'};
}
export function projectOrder(order,catalogue,overrides,cutover){
 if(!orderIdentity(order.orderId)||!Number.isFinite(Date.parse(order.creationDate))||!Array.isArray(order.lineItems)||order.lineItems.length>100)throw Error('Unsupported eBay order shape');
 const lineRows=order.lineItems.map(raw=>{
  const variation=clean(raw.variationAspects?.map?.(a=>a.value).join(' · ')||raw.variationDetails||'');
  const mapping=mappingFor({...raw,variation},catalogue,overrides);
  return {id:clean(raw.lineItemId,100),listing:clean(raw.legacyItemId,25),variation,variationId:clean(raw.legacyVariationId,100),
   title:clean(raw.title),sku:clean(raw.sku),qty:raw.quantity,mapping,
   base:pence(raw.lineItemCost),total:pence(raw.discountedLineItemCost??raw.lineItemCost)};
 });
 const summary=order.pricingSummary??{},cost=pence(summary.total),postage=pence(summary.deliveryCost);
 const base=pence(summary.priceSubtotal),reportedDiscount=pence(summary.priceDiscount),discount=reportedDiscount===null?null:Math.abs(reportedDiscount),refunds=order.paymentSummary?.refunds??[];
 const shipping=order.fulfillmentStartInstructions?.find(v=>v.shippingStep?.shipTo)?.shippingStep.shipTo;
 const address=shipping?.contactAddress;
 const cancellation=clean(order.cancelStatus?.cancelState,45);
 const cancelled=cancellation!=='NONE_REQUESTED';
 const issue=[
  order.orderPaymentStatus!=='PAID'&&'Payment is not confirmed',
  order.orderFulfillmentStatus!=='NOT_STARTED'&&'Fulfilment or historic stock review required',
  cancelled&&(cancellation?'Cancellation requires review':'Cancellation state unavailable'),
  refunds.length>0&&'Refund requires review',
  (!cutover||Date.parse(order.creationDate)<cutover)&&'Before approved import cutover',
  (order.salesRecordReference==null&&order.lineItems.some(line=>line.lineItemFulfillmentStatus==='FULFILLED'))&&'Previously fulfilled',
  (!lineRows.length||lineRows.length>10||new Set(lineRows.map(l=>l.id)).size!==lineRows.length)&&'Unsupported order lines',
  lineRows.some(l=>!l.id||l.mapping.issue||!positive(l.qty))&&'Check the line mappings or quantities',
  (cost===null||postage===null||lineRows.some(l=>l.total===null||!positive(l.qty)||l.total<0||l.total%l.qty!==0)||
    lineRows.reduce((n,l)=>n+(l.total??0),0)+postage!==cost)&&'Source price, discount or tax requires review',
  (!shipping?.fullName||!address?.addressLine1||!address?.postalCode||address.countryCode!=='GB')&&'Verified UK delivery address required',
 ].filter(Boolean);
 return {ref:order.orderId,legacy:orderIdentity(order.legacyOrderId)?order.legacyOrderId:null,date:new Date(order.creationDate).toISOString(),
  payment:clean(order.orderPaymentStatus,40),fulfilment:clean(order.orderFulfillmentStatus,40),cancellation,
  cost,postage,base,discount,refunds:refunds.map(x=>pence(x.amount)),lines:lineRows,issue,
  customer:clean(shipping?.fullName),
  delivery:{recipient:clean(shipping?.fullName),line1:clean(address?.addressLine1),line2:clean(address?.addressLine2),
   city:clean(address?.city),region:clean(address?.stateOrProvince),postcode:clean(address?.postalCode,16),country:'GB'}};
}
export function publicOrder(order){
 const {customer,delivery,...projection}=order;
 return projection;
}
export function importPayload(row,subject,requestId,expected){
 if(row.issue.length)throw Error(row.issue[0]);
 if(row.lines.some(l=>l.mapping.units>1))throw Error('Use the commercial import for multi-unit offers.');
 const evidence=row.lines.map(({id,listing,variationId,sku,qty,mapping,base,total})=>({id,listing,variationId,sku,qty,mapping,base,total}));
 if(expected!==reviewFingerprint(row))throw Error('The order or mapping changed. Refresh to review it again.');
 return {subject,legacy:row.legacy,delivery:row.delivery,evidence,order:{
  channel:'EBAY',externalReference:row.ref,orderDate:new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London'}).format(new Date(row.date)),
  requestId,customerName:row.customer,postagePence:row.postage,
  items:row.lines.map(l=>({type:l.mapping.kind,productId:l.mapping.id,quantity:l.qty,unitPricePence:l.total/l.qty}))}};
}
export const reviewFingerprint=row=>JSON.stringify({ref:row.ref,legacy:row.legacy,date:row.date,
 cost:row.cost,postage:row.postage,base:row.base,discount:row.discount,payment:row.payment,fulfilment:row.fulfilment,
 lines:row.lines.map(({id,listing,variationId,sku,qty,mapping,base,total})=>({id,listing,variationId,sku,qty,mapping,base,total}))});

export function financeEvidence(row){
 const id=clean(row.transactionId,120),ref=clean(row.orderId,80),kind=clean(row.transactionType,40),payout=clean(row.payoutId,100);
 if(!id)return null;
 const money=pence(row.amount),amount=money===null?null:Math.abs(money);
 const direction=['DEBIT','CREDIT'].includes(row.bookingEntry)?row.bookingEntry:null;
 const feeType=clean(row.feeType,80);
 const type=kind==='SALE'?'Transaction fees':kind==='REFUND'?'Refund':kind==='SHIPPING_LABEL'?'Postage':
  kind==='NON_SALE_CHARGE'&&['AD_FEE','PROMOTED_LISTINGS_FEE','PROMOTED_LISTING_FEE'].includes(feeType)?'Ad fee':
  kind==='NON_SALE_CHARGE'&&feeType==='INSERTION_FEE'?'General listing expenditure':'Review';
 const totalFees=pence(row.totalFeeAmount);
 return {id,ref,payout,type,kind,feeType,direction,at:clean(row.transactionDate,40),status:clean(row.transactionStatus,50),
   amount:type==='Transaction fees'?totalFees===null?null:Math.abs(totalFees):amount};
}
export function dispatchPayload(lines,carrier,tracking,shippedDate){
 if(!Array.isArray(lines)||!lines.length||lines.some(l=>!orderIdentity(l.lineItemId)||!positive(l.quantity)))throw Error('Valid dispatch lines required');
 if(new Set(lines.map(l=>l.lineItemId)).size!==lines.length)throw Error('Duplicate dispatch lines require review');
 if(Boolean(carrier)!==Boolean(tracking))throw Error('Carrier and tracking must be provided together');
 if(!Number.isFinite(Date.parse(shippedDate)))throw Error('Dispatch date required');
 return {lineItems:lines,shippedDate,...(tracking?{shippingCarrierCode:carrier,trackingNumber:tracking}:{})};
}

