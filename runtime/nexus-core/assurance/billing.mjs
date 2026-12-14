import {advertising} from '../../nexus-b1/fees.mjs';
// Private adapter. All dependencies belong to the host and are never supplied by HTTP input.
export function diagnostic({requireOwner,verifiedSeller,verifiedOrder,signedGet}){
 return async (session,orderId)=>{
  const owner=await requireOwner(session);
  if(!owner?.id||owner.role!=='owner')throw Error('Owner session required');
  const seller=await verifiedSeller(owner);
  if(seller?.environment!=='production'||seller.name!=='apparitioninstruments'||!seller.subject)throw Error('Seller unavailable');
  const order=await verifiedOrder(orderId,seller.subject);
  if(order?.id!==orderId||order.subject!==seller.subject||order.channel!=='EBAY'||!order.verified)throw Error('Order mismatch');
  try{
   const data=await advertising(order.ref,query=>signedGet(seller.subject,'/sell/finances/v1/billing_activity',query));
   return {coverage:data.state,entries:data.rows.length,minor:data.minor};
  }catch{return {coverage:'unavailable',entries:null,minor:null};}
 };
}
