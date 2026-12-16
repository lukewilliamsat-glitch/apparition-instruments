// Bounded seller-scoped evidence only. No storage, closure or activation.
import {buyerHashes} from './deletion.mjs';
import {stableCoverage} from './trading-stable-evidence.mjs';
import {orderIdentity} from './orders.mjs';
export async function coverageReport({inventory,matches,readBatch,salt,readStable,seller,capture}){
 const first=await inventory();
 if(!Array.isArray(first?.rows)||first.rows.length>100||typeof first.revision!=='string')throw Error('Invalid inventory');
 const counts={orders:first.rows.length,exact:0,unavailable:0,ambiguous:0,invalidReference:0,withoutIdentity:0,storedAgreement:0,missingStoredKeys:0,newKeys:0,storedKeysNotObserved:0};
 const namespaces={id:0,username:0,eias:0}, observed=new Set();
 const rows=first.rows,eligible=[];
 const references=new Map();
 for(const row of rows){
  if(!orderIdentity(row.ref)){counts.invalidReference++;continue;}
  const key=row.ref.toLowerCase();references.set(key,(references.get(key)??0)+1);
 }
 const valid=rows.filter(r=>orderIdentity(r.ref)&&references.get(r.ref.toLowerCase())===1);
 counts.ambiguous+=rows.filter(r=>orderIdentity(r.ref)&&references.get(r.ref.toLowerCase())>1).length;
 for(let i=0;i<valid.length;i+=20){
  const batch=valid.slice(i,i+20);
  let reply;try{reply=await readBatch(batch.map(x=>x.ref));}catch{counts.unavailable+=batch.length;continue;}
  if(reply?.status!==200||!Array.isArray(reply.body?.orders)||reply.body.next){counts.unavailable+=batch.length;continue;}
  for(const row of batch){
   const found=reply.body.orders.filter(raw=>[raw.orderId,raw.legacyOrderId].some(x=>typeof x==='string'&&x.toLowerCase()===row.ref.toLowerCase()));
   if(found.length!==1){counts[found.length?'ambiguous':'unavailable']++;continue;}
   counts.exact++;
   const raw=found[0],buyer=raw.buyer??{},keys=buyerHashes(salt,buyer);
   if(!keys.length){counts.withoutIdentity++;continue;}
   for(const [kind,field] of [['id','userId'],['username','username'],['eias','eiasToken']])if(buyerHashes(salt,{[field]:buyer[field]}).length)namespaces[kind]++;
   for(const key of keys)observed.add(key);
   const stored=Array.isArray(row.keys)?row.keys:[];
   if(!stored.length)counts.missingStoredKeys++;
   if(stored.length&&stored.every(k=>keys.includes(k)))counts.storedAgreement++;
   if(keys.some(k=>!stored.includes(k)))counts.newKeys++;
   if(stored.some(k=>!keys.includes(k)))counts.storedKeysNotObserved++;
   if(readStable&&stored.length&&raw.orderId===row.ref){
    const usernameKey=buyerHashes(salt,{username:buyer.username})[0];
    if(usernameKey&&stored.includes(usernameKey))eligible.push({ref:row.ref,username:buyer.username,usernameKey,stored});
   }
  }
 }
 let stableEvidence,captureEvidence,observations;
 if(readStable){
  const result=await stableCoverage({eligible,readStable,salt,seller});
  const stableMatch=await matches([...new Set(result.keys.values())]);
  stableEvidence={...result.report,matchingNotifications:stableMatch.observedMatches,pendingAtComparison:stableMatch.pending};
  const conflicts=eligible.filter(x=>result.keys.has(x.ref)&&x.stored.some(k=>k!==x.usernameKey&&k!==result.keys.get(x.ref))).length;
  stableEvidence.savedKeyConflicts=conflicts;
  observations=eligible.map(x=>({ref:x.ref,usernameKey:x.usernameKey,eiasKey:result.keys.get(x.ref)}));
 }
 const report=await matches([...observed]);
 const last=await inventory();
 if(capture){
  const expected=rows.filter(x=>Array.isArray(x.keys)&&x.keys.length>0).length;
  if(first.revision!==last.revision||!stableEvidence||stableEvidence.status!=='observed'||stableEvidence.savedKeyConflicts!==0||
   counts.ambiguous||counts.invalidReference||counts.withoutIdentity||counts.missingStoredKeys||
   !expected||counts.exact!==expected||counts.unavailable!==rows.length-expected||
   stableEvidence.eligible!==expected||stableEvidence.stableObserved!==expected||stableEvidence.usernameAgreement!==expected||
   stableEvidence.sellerMismatch||stableEvidence.identityMismatch||!observations.every(x=>typeof x.eiasKey==='string'))
   throw Error('Fresh complete stable evidence required for linkage capture');
  if(stableEvidence.matchingNotifications||report.observedMatches||report.recordedMatches)
   captureEvidence={status:'privacy-match-held',eligible:expected,inserted:0,matchingNotifications:Math.max(stableEvidence.matchingNotifications,report.observedMatches,report.recordedMatches),mayClose:false,mayActivate:false};
  else captureEvidence=await capture(first.revision,observations);
 }
 return {counts,namespaces,privacy:{pending:report.pending,observedMatches:report.observedMatches,recordedMatches:report.recordedMatches},
  snapshotStable:first.revision===last.revision,...(stableEvidence?{stableEvidence}:{}),...(captureEvidence?{captureEvidence}:{}),mayClose:false,mayActivate:false,
  coverage:'order identity observation only; other stores, legal basis and notification provenance remain separate'};
}
