// Only explicit, complete boolean evidence may establish an organic sale.
// eBay may omit soldViaAdCampaign; omission is unknown, never false.
export function promotionRows(orders,clearCancellation){
 const seen=new Map();
 for(const order of orders){
  const ref=order?.orderId;
  if(typeof ref!=='string'||!/^\d{2}-\d{5}-\d{5}$/.test(ref))continue;
  if(seen.has(ref)){seen.set(ref,null);continue;}
  seen.set(ref,null);
  if(order.orderPaymentStatus!=='PAID'||!clearCancellation(order)||!Array.isArray(order.lineItems)||!order.lineItems.length||
    typeof order.creationDate!=='string'||!/^\d{4}-\d{2}-\d{2}T/.test(order.creationDate)||!Number.isFinite(Date.parse(order.creationDate)))continue;
  const flags=order.lineItems.map(x=>x?.properties?.soldViaAdCampaign);
  const organic=flags.some(x=>x===true)?false:flags.every(x=>x===false)?true:null;
  if(organic!==null)seen.set(ref,{ref,organic,day:order.creationDate.slice(0,10)});
 }
 return [...seen.values()].filter(Boolean);
}
