import {createHash} from 'node:crypto';
import {projectOrder,orderIdentity} from './autonomy-orders.mjs';
import {reviewCommercial,importProof} from './autonomy-commercial.mjs';
import {buyerHashes} from './deletion.mjs';
const uuid=hex=>hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20);
const requestId=(job,ref)=>uuid(createHash('md5').update('autonomy-import:'+job+':'+ref).digest('hex'));
export function reviewNew(raw,overview,cutover,now){
 const date=Date.parse(raw?.creationDate);
 if(!Number.isFinite(cutover)||!Number.isFinite(date)||date<Math.max(cutover,now-7*86400000)||date>now)return null;
 if(raw.orderPaymentStatus!=='PAID'||raw.orderFulfillmentStatus!=='NOT_STARTED'||raw.cancelStatus?.cancelState!=='NONE_REQUESTED'||!Array.isArray(raw.lineItems)||raw.lineItems.some(l=>l.lineItemFulfillmentStatus!=='NOT_STARTED'))return null;
 try{
  const row=projectOrder(raw,overview.catalogue??[],overview.mappings??[],cutover);
  const review=reviewCommercial(raw,row);
  if(row.issue.length||review.mode!=='new'||review.issues.length||review.refunds.length||!row.lines.every(l=>[1,2].includes(l.mapping.units)&&l.qty*l.mapping.units<=99))return null;
  return {raw,row,review};
 }catch{return null;}
}
export function chooseNew(raw,locals,overview,cutover,now){
 if(!Array.isArray(raw)||!Array.isArray(locals))throw Error('Complete order and local evidence required');
 const existing=new Set(locals.map(x=>String(x.external_reference??'').toLowerCase()));
 const identities=new Map();
 for(const x of raw){
  if(!orderIdentity(x?.orderId))continue;
  const refs=[x.orderId,x.legacyOrderId].filter(orderIdentity).map(r=>r.toLowerCase());
  for(const ref of new Set(refs))identities.set(ref,(identities.get(ref)??0)+1);
 }
 return raw.map(x=>reviewNew(x,overview,cutover,now)).filter(Boolean).filter(({row})=>
  [row.ref,row.legacy].filter(Boolean).every(ref=>!existing.has(ref.toLowerCase())&&identities.get(ref.toLowerCase())===1))
  .sort((a,b)=>a.row.date.localeCompare(b.row.date)||a.row.ref.localeCompare(b.row.ref)).slice(0,5);
}
export function makeProof(original,raw,overview,cutover,now,job,salt){
 const current=reviewNew(raw,overview,cutover,now);
 if(!current||current.row.ref!==original.row.ref||current.row.legacy!==original.row.legacy||current.row.date!==original.row.date||current.review.fingerprint!==original.review.fingerprint||
   JSON.stringify(current.row.delivery)!==JSON.stringify(original.row.delivery))return null;
 const keys=buyerHashes(salt,raw.buyer??{});
 const originalKeys=buyerHashes(salt,original.raw?.buyer??{});
 // Both seller-scoped observations must agree on typed buyer identity.
 // A changed or missing identity is deferred, never guessed or silently replaced.
 if(!keys.length||JSON.stringify(keys)!==JSON.stringify(originalKeys))return null;
 const proof=importProof({...current,requestId:requestId(job,current.row.ref),tracking:[],keys,evidence:[],complete:false});
 // Unknown is not zero. The leased fee reconciler can later populate the missing
 // transaction charge, while advertising coverage remains explicitly incomplete.
 if(!proof.document.fees.some(f=>f.category==='marketplace'||f.includes?.includes('marketplace'))){
  proof.document.fees.push({id:'ebay116-marketplace',category:'marketplace',direction:'charge',method:'fixed',state:'unknown',
   actualMinor:null,amountMinor:null,source:'',includes:[],base:'seller_gross',baseMinor:null,percentage:'',chargeReference:''});
 }
 return proof;
}

