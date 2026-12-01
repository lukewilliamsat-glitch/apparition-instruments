// A candidate plan only. Neither transport is enabled by a locally inferred listing type.
export function quantityPlan(offers,budget){
 if(!Number.isSafeInteger(budget)||budget<0||!Array.isArray(offers)||offers.length>25)throw Error('Valid stock budget required.');
 let units=0;const ids=new Set();
 return offers.map(offer=>{
  const {listing,sku,offerId,method,quantity,unitsPerSale}=offer;
  if(!/^\d{6,20}$/.test(listing)||typeof sku!=='string'||!sku||!['inventory','trading'].includes(method)||
    method==='inventory'&&!/^\d{1,40}$/.test(offerId)||!Number.isSafeInteger(quantity)||quantity<0||
    !Number.isSafeInteger(unitsPerSale)||unitsPerSale<1||unitsPerSale>4)throw Error('Verified offer identity and stock configuration required.');
  const identity=listing+'\0'+sku;if(ids.has(identity))throw Error('Duplicate offer.');ids.add(identity);
  units+=quantity*unitsPerSale;if(!Number.isSafeInteger(units)||units>budget)throw Error('The offers exceed their shared physical stock budget.');
  return {listing,sku,method,quantity,...(method==='inventory'?{offerId}:{})};
 });
}
