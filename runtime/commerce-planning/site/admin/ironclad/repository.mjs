import {createAdminAuth} from '../admin-auth.mjs?build=sentinel77a-c1';
import {publicBackendConfig} from '../../backend/public-config.mjs?build=sentinel77a-c1';
import {boundedJSON} from '../command/bounded-json.mjs?build=sentinel77a-c1';
export function createArmouryRepository({auth=createAdminAuth(),config=publicBackendConfig,request=fetch}={}){
 async function rpc(kind,body,signal){
  const endpoint=new URL(config.url);
  if(endpoint.origin!=='https://acdxpxvksvdwfajntzfx.supabase.co'||endpoint.pathname!=='/'||endpoint.search||endpoint.hash)
   throw new Error('IRONCLAD requires the authorised production Admin endpoint.');
  const timeout=AbortSignal.timeout(10000),token=await auth.accessToken({signal:signal?AbortSignal.any([timeout,signal]):timeout,bounded:true});
  const effective=signal?AbortSignal.any([timeout,signal]):timeout;
  const r=await request(config.url+'/rest/v1/rpc/'+(kind==='foundry'?'ironclad_foundry':kind.startsWith('116a_')?'ironclad'+kind:kind==='purchase_payment'?'ironclad116_purchase':'ironclad69_'+kind),{method:'POST',redirect:'error',cache:'no-store',credentials:'omit',
   headers:{'Content-Type':'application/json',apikey:config.publishableKey,Authorization:'Bearer '+token},body:JSON.stringify(body),signal:effective});
  if(!r.ok){if(kind==='foundry'&&r.status===404)throw Error('Manufacturing is not activated.');
   let value;try{value=await boundedJSON(new Response(r.body,{headers:r.headers}),4000,{signal:effective});}catch{}
   if(r.status===401||r.status===403)throw new Error('Admin access is required.');
   if(['history','checks'].includes(kind)&&(r.status===404||value?.code==='PGRST202'))throw Error('Extended checks and earlier builds await database activation.');
   if(['receive','receiveCounted'].includes(body.p_action)){
    if(value?.code==='23505'&&String(value?.message).includes('receipts_po_id_reference_key'))
     throw Error('This delivery reference is already on the purchase. Reopen the order and check the received quantities before adding anything else.');
    if(/exceeds outstanding|outstanding purchase|no rows|stale/i.test(value?.message||''))throw Error('The outstanding balance changed. Reopen this purchase and check what remains.');
    if(r.status>=500)throw Error('Delivery status uncertain. Check the received quantities before retrying.');
   }
   if(value?.code==='40001')throw new Error('Stock changed while you were working. Refresh before continuing.');
   throw new Error(value?.code==='P0001'&&typeof value.message==='string'&&value.message.length<270?value.message:'The inventory operation could not be completed.');
  }
  return boundedJSON(r,180000,{signal:effective});
 }
 return {demand:async(signal,today)=>{
   const {readDemand}=await import('./planning-data.mjs?v=ironclad-vii');
   return readDemand({signal,today,auth,config,request});
  },checks:signal=>rpc('checks',{},signal),history:(p_body,signal)=>rpc('history',{p_body,p_request:null},signal),foundry:(p_action,p_body,p_request,signal)=>rpc('foundry',{p_action,p_body,p_request},signal),purchaseRead:(id,signal)=>rpc('116a_purchase_read',{p_purchase:id},signal),
 purchaseSummary:(ids,signal)=>rpc('116a_purchase_summary',{p_ids:ids},signal),
 purchasePreview:(body,signal)=>rpc('116a_purchase_edit',{p_purchase:body.id,p_request:null,p_edit:body},signal),
 weighted:(ids,signal)=>rpc('weighted',{p_components:ids},signal),read:(view,filter,signal)=>rpc('read',{p_view:view,p_filter:filter},signal),
 write:(id,action,payload)=>{
   if(action==='historicalBuild')return rpc('history',{p_body:payload,p_request:id});
   if(action==='foundrySave'||action==='foundryMake')return rpc('foundry',{p_request:id,p_action:action==='foundrySave'?'save':'make',p_body:payload});
   const {payment,...body}=payload;
   if(action==='purchaseCorrection'){const {preview,...draft}=payload;return rpc('116a_purchase_edit',{p_purchase:draft.id,p_request:id,p_edit:draft,p_preview:preview||null});}
   if(action==='purchaseReconciliation')return rpc('116a_reconcile',{p_correction:body.correctionId,p_disposition:body.disposition,p_evidence:body.evidence});
   return payment?rpc('purchase_payment',{p_id:id,p_action:action,p_body:body,p_payment:payment}):rpc('write',{p_id:id,p_action:action,p_body:body});}, readCosts:(order,signal)=>rpc('cost_read',{p_order:order},signal)};
}
