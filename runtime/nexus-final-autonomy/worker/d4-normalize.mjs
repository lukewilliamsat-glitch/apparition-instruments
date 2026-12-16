// Privacy-minimised proof from signed raw transaction; never infer from amount or date.
// Called only inside the existing signed general finance retrieval path.
const order=/^\d{2}-\d{5}-\d{5}$/;
const ad=new Set(['AD_FEE','PROMOTED_LISTING_FEE','PROMOTED_LISTINGS_FEE']);
export function withAttribution(raw,normalized,verifiedLines=null){
 if(!normalized||normalized.kind!=='NON_SALE_CHARGE'||!ad.has(normalized.feeType))return normalized;
 const ids=new Set();let invalid=false,line=false,direct=false,typed=false,verifiedLine=false;
 if(raw.orderId!==undefined&&raw.orderId!==null&&raw.orderId!==''){
  if(typeof raw.orderId!=='string'||!order.test(raw.orderId))invalid=true;
  else {ids.add(raw.orderId);direct=true;}
 }
 if(raw.references!==undefined&&(!Array.isArray(raw.references)||raw.references.length>100))invalid=true;
 else for(const r of raw.references??[]){
  if(typeof r?.referenceType!=='string'||typeof r.referenceId!=='string'){invalid=true;continue;}
  const t=r.referenceType.toLowerCase();
  if(['order_id','orderid'].includes(t)){if(!order.test(r.referenceId))invalid=true;else{ids.add(r.referenceId);typed=true;}}
  if(['order_line_item_id','orderlineitemid'].includes(t)){const linked=verifiedLines?.get(r.referenceId);if(linked&&order.test(linked)){ids.add(linked);verifiedLine=true;}else line=true;}
 }
 const refs=[...ids].sort();
 const state=invalid||ids.size>1?'conflict':line?'line-unverified':ids.size===1?(direct?'direct':typed?'typed-order':'typed-line'):'absent';
 return {...normalized,ref:['direct','typed-order','typed-line'].includes(state)?refs[0]:state==='conflict'?'':normalized.ref,
  d4Proof:{state,refs:refs.slice(0,20)}};
}

export function uniqueLineMap(entries){
 const m=new Map();for(const [line,ref] of entries){if(typeof line!=='string'||!line||!order.test(ref))continue;
 if(m.has(line)&&m.get(line)!==ref)m.set(line,null);else if(!m.has(line))m.set(line,ref);}
 return m;
}
export const isAd=row=>row?.type==='Ad fee'||row?.type==='Ad fee (billing)'||ad.has(row?.feeType);
export function reviewAdvertising(rows,ref){
 const ads=rows.filter(isAd);const result={rows:[],value:null,reason:null};
 if(!ads.length)return {...result,reason:'Advertising evidence unavailable'};
 if(ads.some(x=>x.d4Conflict||x.ref!==ref||!['direct','typed-order','typed-line'].includes(x.d4Proof?.state)||JSON.stringify(x.d4Proof?.refs)!==JSON.stringify([ref])))return {...result,reason:'Advertising attribution is unresolved or conflicting'};
 if(ads.some(x=>x.type==='Ad fee (billing)'))return {...result,reason:'Cross-endpoint identity and coverage require review'};
 const seen=new Map();for(const x of ads){if(typeof x.id!=='string'||!x.id||!Number.isSafeInteger(x.amount)||x.amount<0||x.direction!=='DEBIT')return {...result,reason:'Advertising credit or amount requires review'};
 const key=JSON.stringify([x.ref,x.amount,x.direction,x.feeType]);if(seen.has(x.id)&&seen.get(x.id).key!==key)return {...result,reason:'Conflicting advertising transaction'};
 seen.set(x.id,{key,row:x});}
 const distinct=[...seen.values()].map(x=>x.row),value=distinct.reduce((a,x)=>a+x.amount,0);
 return Number.isSafeInteger(value)?{rows:distinct,value,reason:null}:{...result,reason:'Advertising amount exceeds bounds'};
}
