import {valid,compare} from './model.mjs';
// Postgres JSONB can reorder keys. Arrays, especially history, remain ordered.
function normal(v){
 return Array.isArray(v)?v.map(normal):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,normal(v[k])])):v
}
const same=(x,y)=>JSON.stringify(normal(x))===JSON.stringify(normal(y));
export function reconcile(local,remote){
 if(!valid([local])||!valid([remote])||local.id!==remote.id)throw Error('Choose two copies of the same guitar.');
 const byId=new Map(local.history.map(v=>[v.id,v]));
 const changed=remote.history.some(v=>byId.has(v.id)&&!same(v,byId.get(v.id)));
 const other=remote.history.filter(v=>!byId.has(v.id));
 const here=local.history.length-(remote.history.length-other.length);
 const diff=compare(local.history[0].config,remote.history[0].config);
 const names=local.name!==remote.name;
 if(names)diff.unshift(['Guitar name',local.name,remote.name]);
 for(const k of ['stage','label','notes'])if(local.history[0][k]!==remote.history[0][k])diff.push([k==='notes'?'Version notes':k==='stage'?'Stage':'Version',local.history[0][k],remote.history[0][k]]);
 let reason='',merged=null;
 if(changed)reason='A version ID has different content in these copies. Export both before replacing either.';
 else if(here+remote.history.length>30)reason='Combining would exceed 30 versions. Download copies before replacing either.';
 else if(here&&other.length){
  // Preserve each device's ordering even with identical timestamps or a
  // skewed clock. The local head remains current and each imported block
  // is placed immediately before its next common ancestor.
  const history=local.history.slice();
  let pending=[];
  for(const entry of remote.history){
   if(!byId.has(entry.id)){pending.push(entry);continue}
   if(pending.length)history.splice(Math.max(1,history.findIndex(v=>v.id===entry.id)),0,...pending);
   pending=[]
  }
  history.push(...pending);
  const candidate={...local,history};
  if(valid([candidate]))merged=candidate;
  else reason='Not enough project space. Download both copies first.'
 }
 return {diff,reason,here,there:other.length,merged,
  status:changed?'Version conflict':here&&other.length?'Both copies have changes':here?'Device has extra versions':other.length?'Account has extra versions':names||diff.length?'Details differ':'Up to date'}
}
