import {publicBackendConfig as config} from '../../backend/public-config.mjs?build=sentinel77a-c1';
import {boundedJSON} from '../command/bounded-json.mjs?build=sentinel77a-c1';
import {sales,planState,snapshot,catalogue,need} from './model.mjs';
export function repository(auth){
 async function call(path,body,outer,max=900000){
  const signal=AbortSignal.any([outer,AbortSignal.timeout(15000)]);
  const token=await auth.accessToken({signal,bounded:true});
  signal.throwIfAborted();
  const response=await fetch(config.url+'/rest/v1/'+path,{method:body?'POST':'GET',signal,
   cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',credentials:'omit',
   headers:{apikey:config.publishableKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},
   ...(body?{body:JSON.stringify(body)}:{})});
  if(response.status===409)throw Error('Another session saved first. Refresh before editing.');
  return boundedJSON(response,max,{signal});
 }
 async function document(key,signal,doc,revision){
  const r=await call('rpc/herald_workspace',{p_key:key,...(doc?{p_document:doc,p_revision:revision}:{})},signal);
  need(Number.isSafeInteger(r?.revision)&&r.revision>=0&&(!doc||r.revision===revision+1),'Reload to verify the saved revision.');
  if(r.revision===0){need(r.body===null,'Unexpected content.');return {revision:0,body:key==='planner'?{plans:[],peers:[]}:null}}
  if(key==='planner')planState(r.body);
  else need(snapshot(r.body).kind===key,'Mismatched report.');
  return r;
 }
 return {document,
  period:async(r,s)=>sales(await call('rpc/command63_financial_nexus',{p_from:r.from,p_to:r.to},s,5000000),r),
  products:async s=>catalogue(await call('catalogue_delivery_v2?select=id,sku,name,individually,stock,sale_price&individually=eq.true&order=name.asc',null,s))
 };
}
