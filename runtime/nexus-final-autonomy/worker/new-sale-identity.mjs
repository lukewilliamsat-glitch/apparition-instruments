// Forward identity evidence gate for new commercial imports.
// Stable IDs are typed by their actual provider field; never infer one from username shape.
import {buyerHashes} from './deletion.mjs';
import {stableCoverage} from './trading-stable-evidence.mjs';
const modern=x=>typeof x==='string'&&/^[0-9]{2}-[0-9]{5}-[0-9]{5}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function completeNewSaleIdentity({candidates,readStable,salt,seller}){
 if(!Array.isArray(candidates)||candidates.length>5)throw Error('Bounded import batch required');
 const accepted=new Map(),eligible=[],byRef=new Map();
 if(candidates.some(x=>!modern(x?.ref))||new Set(candidates.map(x=>x.ref)).size!==candidates.length)throw Error('Ambiguous new order scope');
 for(const c of candidates){
  if(!c.proof||c.proof.order?.externalReference!==c.ref||!Array.isArray(c.proof.keys)||!c.proof.keys.length||c.proof.keys.length>3||!c.proof.keys.every(hash))continue;
  const observed=buyerHashes(salt,c.buyer??{});if(!same(observed,c.proof.keys))continue;
  const direct=buyerHashes(salt,{userId:c.buyer?.userId,eiasToken:c.buyer?.eiasToken});
  if(direct.length){accepted.set(c.ref,c.proof);continue;}
  if(!buyerHashes(salt,{username:c.buyer?.username}).length)continue;
  eligible.push({ref:c.ref,username:c.buyer.username});byRef.set(c.ref,c);
 }
 if(eligible.length){
  const result=await stableCoverage({eligible,readStable,salt,seller});
  if(result.report.status==='observed')for(const [ref,key] of result.keys){
   const c=byRef.get(ref);if(!c||!hash(key)||c.proof.keys.includes(key)||c.proof.keys.length>=3)continue;
   accepted.set(ref,{...c.proof,keys:[...c.proof.keys,key]});
  }
 }
 return accepted;
}
