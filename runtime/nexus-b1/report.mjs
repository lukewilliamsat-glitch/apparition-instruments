 const pending=new WeakMap();
 function projection(range,signal,cursor){
  const key=JSON.stringify(range);
  if(signal&&!cursor&&pending.get(signal)?.key===key)return pending.get(signal).promise;
  const promise=rpc('command63_financial_nexus',{p_from:range.from,p_to:range.to,
    p_cursor_day:cursor?.day??null,p_cursor_id:cursor?.id??null,p_expected:cursor?.revision??null},signal,5000000)
   .then(data=>{
    if(data?.version!==1||!Array.isArray(data.groups)||!Array.isArray(data.records)||data.records.length>500||
     !/^[a-f0-9]{64}$/.test(data.scopeRevision)||!Array.isArray(data.page?.rows)||data.page.rows.length>10)
     throw Error('Invalid commercial evidence. Reload the period.');
    return data;
   });
  if(signal&&!cursor){
   pending.set(signal,{key,promise});
   const clear=()=>{if(pending.get(signal)?.promise===promise)pending.delete(signal);};
   promise.then(clear,clear);
  }
  return promise;
 }
 async function orders(range,cursor,signal){
  if(cursor?.legacy)return original.orders(range,cursor,signal);
  let value;
  try{value=await projection(range,signal,cursor);}
  catch(error){
   if(cursor)throw Error('Evidence changed or unavailable. Reload the period.');
   signal?.throwIfAborted();
   const saved=await original.orders(range,cursor,signal);
   return {...saved,next:saved.next&&{...saved.next,legacy:true},rows:saved.rows.map(row=>({...row,currentEvidence:{kind:'unavailable'}}))};
  }
  const {page,records,scopeRevision:revision}=value;
  return {revision,next:page.next&&{...page.next,revision},rows:page.rows.map(row=>{
   const r=records.find(x=>x.orderId===row.id);
   if(!r||r.currency!==row.currency||r.total!==row.total)throw Error('Evidence identity changed. Reload.');
   const currentEvidence={basis:r.orderBasisHash,evidence:r.evidenceVersion,kind:r.classifiedTest?'test excluded':r.kind,
    acquisition:r.acquisition,acquisitionEstimated:r.estimatedCost,contribution:r.classifiedTest?null:r.contribution??r.partial};
   return {...row,currentEvidence};
  })};
 }
 async function aggregate(range,signal){
  const [value,live]=await Promise.all([original.aggregate(range,signal),projection(range,signal).catch(()=>null)]);
  if(!live)return {...value,currentEvidence:{state:value.orderCount>500?'limited':'unavailable'}};
  if(live.ledgerRevision!==value.revision||live.records.length!==value.orderCount)throw Error('Ledger changed. Reload period.');
  return {...value,currentEvidence:{state:'loaded',groups:live.groups,revision:live.scopeRevision}};
 }
