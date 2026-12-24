import {summariseSales} from './planning.mjs?v=omni2';
import {commercialSummary} from './commercial-summary.mjs?build=grand1';
import {scope,reconcile,inspectCosts} from './scope.mjs?build=grand1';
import {financeRepository as originalRepository} from './repository.mjs?build=convergence92-report';
import {createAdminAuth} from '../admin-auth.mjs?build=sentinel77a-c1';
import {publicBackendConfig} from '../../backend/public-config.mjs?build=sentinel77a-c1';
import {boundedJSON} from '../command/bounded-json.mjs?build=sentinel77a-c1';
export function financeRepository(options={}){
 const {auth=createAdminAuth(),config=publicBackendConfig,request=globalThis.fetch}=options;
 const original=originalRepository({auth,config,request});
 async function read(path,body,outer,max=524288){
  if(config.enabled===false)throw Error('Private financial data is not available.');
  const timeout=AbortSignal.timeout(10000),signal=outer?AbortSignal.any([outer,timeout]):timeout;
  const token=await auth.accessToken({signal,bounded:true});signal.throwIfAborted();
  const response=await request(config.url+'/rest/v1/'+path,{method:body===null?'GET':'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body===null?{}:{body:JSON.stringify(body)}),signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
  if(!response.ok)throw Error('Current financial evidence could not be retrieved.');
  return boundedJSON(response,max,{signal});
 }
 const rpc=(name,data,s,max)=>read('rpc/'+name,data,s,max);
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
    const view=scope(data.records,range);
    return {...data,view};
   });
  if(signal&&!cursor){
   pending.set(signal,{key,promise});
   const clear=()=>{if(pending.get(signal)?.promise===promise)pending.delete(signal);};
   promise.then(clear,clear);
  }
  return promise;
 }
 async function orders(range,cursor,signal){
  if(cursor?.legacy){
   const saved=await original.orders(range,cursor,signal);
   return {...saved,next:saved.next&&{...saved.next,legacy:true},rows:saved.rows.map(row=>({...row,currentEvidence:{kind:'unavailable'}}))};
  }
  let value;
  try{value=await projection(range,signal,cursor);}
  catch(error){
   if(cursor)throw Error('Evidence changed or unavailable. Reload the period.');
   signal?.throwIfAborted();
   const saved=await original.orders(range,cursor,signal);
   return {...saved,next:saved.next&&{...saved.next,legacy:true},rows:saved.rows.map(row=>({...row,currentEvidence:{kind:'unavailable'}}))};
  }
  return mapPage(value);
 }
 function mapPage(value){
  const {page,records,scopeRevision:revision}=value;
  return {revision,next:page.next&&{...page.next,revision},rows:page.rows.map(row=>{
   const r=records.find(x=>x.orderId===row.id);
   if(!r||r.currency!==row.currency||r.total!==row.total||r.refund!==row.refund||r.day!==row.day||
    r.channel!==row.channel||r.reference!==row.reference)throw Error('Evidence identity changed. Reload.');
   const currentEvidence={basis:r.orderBasisHash,evidence:r.evidenceVersion,kind:r.classifiedTest?'test excluded':r.archived?'archived':r.advertisingEvidence?.calculationPolicy==='hold'?'review':r.kind,
    excluded:r.classifiedTest===true||r.archived===true,
    adStatus:r.advertisingEvidence?.status,adPolicy:r.advertisingEvidence?.calculationPolicy,
    acquisition:r.classifiedTest||r.archived?null:r.acquisition,acquisitionEstimated:r.estimatedCost,contribution:r.classifiedTest||r.archived||r.advertisingEvidence?.calculationPolicy==='hold'?null:
     ['estimated','complete'].includes(r.kind)?r.contribution:r.kind==='partial'?r.partial:null};
   return {...row,currentEvidence};
  })};
 }
 async function aggregate(range,signal){
  const [value,live]=await Promise.all([original.aggregate(range,signal),projection(range,signal).catch(()=>null)]);
  if(!live)return {...value,currentEvidence:{state:value.orderCount>500?'limited':'unavailable'}};
  if(live.ledgerRevision!==value.revision||live.records.length!==value.orderCount)throw Error('Ledger changed. Reload period.');
  return {...value,currentEvidence:{state:'loaded',scope:reconcile(live.view,value.report,live.groups),groups:live.groups,revision:live.scopeRevision,...(options.pricing?{pricing:summariseSales(live.records)}:{}),commercial:commercialSummary(live.records,range)}};
 }
 return {...original,orders,aggregate,
  inspect:async(row,signal)=>inspectCosts(row,await rpc('command63_financial_nexus',{p_order_ids:[row.id]},signal)),
  period:async(range,signal)=>{const data=await projection(range,signal);signal?.throwIfAborted();return {rows:data.view.rows,scope:data.view,complete:true};},exceptions:signal=>rpc('nexus_exceptions',{},signal)};
}
