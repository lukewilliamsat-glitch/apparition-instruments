const integer=(x,min=0,max=999999)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const modern=x=>typeof x==='string'&&/^\d{2}-\d{5}-\d{5}$/.test(x);
const opaque=x=>typeof x==='string'&&/^[A-Za-z0-9_.!:-]{1,120}$/.test(x);
const fresh=(t,now)=>Number.isFinite(Date.parse(t))&&Date.parse(t)>=now-60000&&Date.parse(t)<=now;
const lineKey=rows=>{
 if(!Array.isArray(rows)||!rows.length||rows.length>10||rows.some(x=>!opaque(x?.lineItemId)||!integer(x.quantity,1,99))||new Set(rows.map(x=>x.lineItemId)).size!==rows.length)return null;
 return JSON.stringify(rows.map(x=>[x.lineItemId,x.quantity]).sort((a,b)=>a[0].localeCompare(b[0])));
};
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
