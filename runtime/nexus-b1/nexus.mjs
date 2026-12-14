const labels={unknown:'Incomplete',review:'Requires attention',partial:'Incomplete',estimated:'Estimated',complete:'Complete',unavailable:'Unavailable',notApplicable:'Not applicable'};
export function summary(row){
 const c=row.calculation;
 return {status:labels[row.kind]||'Unavailable',basis:row.orderBasisHash,evidence:row.evidenceVersion,
 contribution:c?.contributionMinor??null,margin:c?.marginBps==null?null:(c.marginBps/100).toFixed(2),
 partial:c?.partialMinor==null?null:{amount:c.partialMinor,estimated:c.provisional.length>0,missing:c.unknown},
 calculation:c?{...c,status:row.kind==='partial'?'incomplete':row.kind}:null};
}
export function register(repository,orders){
 return {dispose:()=>repository.dispose(),async batch(ids){
  const {records}=await repository.nexus(ids);
  return {complete:true,records:records.map(row=>{
   const order=orders.find(o=>o.id===row.orderId);
   const changed=!order||order.pricing.total!==row.total||order.channel!==row.channel||
    order.paymentStatus!==row.payment||(order.refundedPence??0)!==(row.refund??0)||
    row.items?.length!==order.items.length||row.items?.some((x,i)=>x.productId!==(order.items[i].productId||order.items[i].snapshot?.componentId||order.items[i].snapshot?.assemblyId)||x.quantity!==order.items[i].quantity||x.sku!==order.items[i].sku||x.lineTotal!==order.items[i].lineTotal);
   return {orderId:row.orderId,attention:changed||['review','unavailable'].includes(row.kind),summary:summary(row)};
  })};
 }};
}
export async function preview(rows,repository){
 try{
  if(!rows.length)return [];
  const {records}=await repository.nexus(rows.map(x=>x.id));
  return rows.map(r=>{
   const row=records.find(x=>x.orderId===r.id&&x.channel==='EBAY'&&x.reference===r.reference);
   const s=row&&summary(row);
   return {...r,nexusPreview:!s?'Review order identity':s.status+(s.contribution==null?'':' · £'+(s.contribution/100).toFixed(2))};
  });
 }catch{return rows.map(r=>({...r,nexusPreview:'Unavailable · reload'}));}
 finally{repository.dispose();}
}
