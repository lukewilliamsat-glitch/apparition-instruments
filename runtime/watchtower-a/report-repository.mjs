import {financeRepository as originalRepository} from './repository.mjs?build=convergence92-report';
import {createAdminAuth} from '../admin-auth.mjs?build=sentinel77a-c1';
import {publicBackendConfig} from '../../backend/public-config.mjs?build=sentinel77a-c1';
import {boundedJSON} from '../command/bounded-json.mjs?build=sentinel77a-c1';
import {projectRows,evidenceTotals} from './current-evidence.mjs?build=watchtower-a';
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export function financeRepository(options={}){
 const {auth=createAdminAuth(),config=publicBackendConfig,request=globalThis.fetch}=options;
 const original=originalRepository({auth,config,request});
 async function read(path,body,outer,max=524288){
  if(config.enabled===false)throw Error('Private financial data is not available.');
  const timeout=AbortSignal.timeout(10000),signal=outer?AbortSignal.any([outer,timeout]):timeout;
  const token=await auth.accessToken({signal,bounded:true});
  const response=await request(config.url+'/rest/v1/'+path,{method:body===null?'GET':'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body===null?{}:{body:JSON.stringify(body)}),signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
  if(!response.ok)throw Error('Current financial evidence could not be retrieved.');
  return boundedJSON(response,max,{signal});
 }
 const rpc=(name,data,s,max)=>read('rpc/'+name,data,s,max);
 async function readRaw(ids,signal){
  if(ids.length>100||ids.some(id=>!uuid.test(id)))throw Error('Invalid order evidence scope.');
  if(!ids.length)return [];
  const q=new URLSearchParams({select:'id,items,delivery_pence,total_pence,refunded_pence,paid_at,sales_channel,payment_status,currency',id:'in.('+ids.join(',')+')'});
  const rows=await read('orders?'+q,null,signal,4194304);
  if(!Array.isArray(rows)||rows.length>ids.length||rows.some(row=>!ids.includes(row.id)))throw Error('Unexpected order evidence scope.');
  return rows;
 }
 const project=(rows,signal)=>projectRows(rows,readRaw,(id,s)=>rpc('command63_financial_read',{p_order_id:id},s),(id,s)=>rpc('command63_financial_evidence',{p_order_id:id},s),signal);
 async function orders(range,cursor,signal){
  const page=await original.orders(range,cursor,signal);
  try{return {...page,rows:await project(page.rows,signal)};}
  catch(error){signal?.throwIfAborted();return {...page,rows:page.rows.map(row=>({...row,currentEvidence:{kind:'unavailable',acquisition:null,contribution:null}}))};}
 }
 async function aggregate(range,outer){
  const value=await original.aggregate(range,outer);
  if(value.orderCount>250)return {...value,currentEvidence:{state:'limited',limit:250}};
  const signal=outer?AbortSignal.any([outer,AbortSignal.timeout(45000)]):AbortSignal.timeout(45000);
  const args={p_from:range.from,p_to:range.to};
  try{
   const start=await rpc('omniscience92_scope',args,signal);
   if(start.revision!==value.revision||start.orders!==value.orderCount)throw Error('Report changed.');
   const rows=[];let cursor=null;
   do{
    const page=await rpc('omniscience92_orders',{...args,p_cursor_day:cursor?.day??null,p_cursor_id:cursor?.id??null},signal,4194304);
    if(!Array.isArray(page.rows)||page.rows.length>100||rows.length+page.rows.length>value.orderCount||page.rows.some(row=>!uuid.test(row.id)||row.day<range.from||row.day>range.to))throw Error('Invalid evidence page.');
    if(page.next&&(!page.rows.length||page.next.id!==page.rows.at(-1).id||page.next.day!==page.rows.at(-1).day||page.next.id===cursor?.id))throw Error('Invalid evidence cursor.');
    rows.push(...await project(page.rows,signal));cursor=page.next;
   }while(cursor);
   const end=await rpc('omniscience92_scope',args,signal);
   if(rows.length!==value.orderCount||new Set(rows.map(r=>r.id)).size!==rows.length||end.revision!==start.revision)throw Error('Report changed.');
   return {...value,currentEvidence:{state:'loaded',groups:evidenceTotals(rows)}};
  }catch(error){outer?.throwIfAborted();return {...value,currentEvidence:{state:'unavailable'}};}
 }
 return {...original,orders,aggregate};
}
