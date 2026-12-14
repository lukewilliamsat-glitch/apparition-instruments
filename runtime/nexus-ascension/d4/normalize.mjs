// Privacy-minimised proof from signed raw transaction; never infer from amount or date.
// Called only inside the existing signed general finance retrieval path.
const order=/^\d{2}-\d{5}-\d{5}$/;
const ad=new Set(['AD_FEE','PROMOTED_LISTING_FEE','PROMOTED_LISTINGS_FEE']);
export function withAttribution(raw,normalized){
 if(!normalized||normalized.kind!=='NON_SALE_CHARGE'||!ad.has(normalized.feeType))return normalized;
 const ids=new Set();let invalid=false,line=false,direct=false,typed=false;
 if(raw.orderId!==undefined&&raw.orderId!==null&&raw.orderId!==''){
  if(typeof raw.orderId!=='string'||!order.test(raw.orderId))invalid=true;
  else {ids.add(raw.orderId);direct=true;}
 }
 if(raw.references!==undefined&&(!Array.isArray(raw.references)||raw.references.length>100))invalid=true;
 else for(const r of raw.references??[]){
  if(typeof r?.referenceType!=='string'||typeof r.referenceId!=='string'){invalid=true;continue;}
  const t=r.referenceType.toLowerCase();
  if(['order_id','orderid'].includes(t)){if(!order.test(r.referenceId))invalid=true;else{ids.add(r.referenceId);typed=true;}}
  if(['order_line_item_id','orderlineitemid'].includes(t))line=true;
 }
 const refs=[...ids].sort();
 const state=invalid||ids.size>1?'conflict':line?'line-unverified':ids.size===1?(direct?'direct':'typed-order'):'absent';
 return {...normalized,ref:state==='direct'||state==='typed-order'?refs[0]:state==='conflict'?'':normalized.ref,
  d4Proof:{state,refs:refs.slice(0,20)}};
}
