import {commercialOrderDay} from './commercial-date.mjs?build=sentinel77a-c1';
export function historyOrderIds(records,{from='',to='',channel=''}={}){
 if(from&&to&&from>to)throw Error('From date must not follow To date.');
 return records.filter(r=>r.channel!=='WEBSITE'&&['paid','partially_refunded','refunded'].includes(r.paymentStatus)&&(!channel||r.channel===channel)&&(!from||commercialOrderDay(r)>=from)&&(!to||commercialOrderDay(r)<=to)).map(r=>r.id);
}
// The existing RPC can truncate at its byte limit. Re-query only identities
// not returned in a truncated batch, splitting until an exact bounded result.
export async function loadHistory(ids,repository,{current=()=>true,progress=()=>{}}={}){
 if(!Array.isArray(ids)||ids.length>5000||new Set(ids).size!==ids.length)throw Error('Invalid historical report scope.');
 const saved=new Map();let checked=0,bytes=0,oversized=0;
 async function read(batch){
  if(!batch.length||!current())return;
  const result=await repository.batch(batch);
  if(!current())return;
  bytes+=result.bytes??0;
  const seen=new Set();
  for(const row of result.records){
   if(!batch.includes(row.orderId)||seen.has(row.orderId))throw Error('Unexpected financial history identity.');
   seen.add(row.orderId);saved.set(row.orderId,row);
  }
  if(result.complete){checked+=batch.length;progress({checked,requested:ids.length});return;}
  checked+=seen.size;
  const pending=batch.filter(id=>!seen.has(id));
  if(pending.length===1&&batch.length===1){oversized++;checked++;progress({checked,requested:ids.length});return;}
  // Never retry indefinitely if every record exceeds a response's byte budget.
  const midpoint=Math.ceil(pending.length/2);
  await read(pending.slice(0,midpoint));await read(pending.slice(midpoint));
 }
 for(let i=0;i<ids.length&&current();i+=50)await read(ids.slice(i,i+50));
 return {saved,checked,bytes,oversized,complete:current()&&checked===ids.length&&oversized===0};
}
