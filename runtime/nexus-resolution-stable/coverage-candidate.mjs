// Bounded seller-scoped evidence only. No storage, closure or activation.
import {buyerHashes} from './deletion.mjs';
import {stableCoverage} from './trading-stable-evidence.mjs';
import {orderIdentity} from './orders.mjs';
export async function coverageReport({inventory,matches,readBatch,salt,readStable,seller}){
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
   if(readStable&&stored.length&&stored.every(k=>keys.includes(k))&&raw.orderId===row.ref&&buyerHashes(salt,{username:buyer.username}).some(k=>stored.includes(k)))eligible.push({ref:row.ref,username:buyer.username});
  }
 }
 let stableEvidence;
 if(readStable){
  const result=await stableCoverage({eligible,readStable,salt,seller});
  const stableMatch=await matches([...new Set(result.keys.values())]);
  stableEvidence={...result.report,matchingNotifications:stableMatch.observedMatches,pendingAtComparison:stableMatch.pending};
 }
 const report=await matches([...observed]);
 const last=await inventory();
 return {counts,namespaces,privacy:{pending:report.pending,observedMatches:report.observedMatches,recordedMatches:report.recordedMatches},
  snapshotStable:first.revision===last.revision,...(stableEvidence?{stableEvidence}:{}),mayClose:false,mayActivate:false,
  coverage:'order identity observation only; other stores, legal basis and notification provenance remain separate'};
}
