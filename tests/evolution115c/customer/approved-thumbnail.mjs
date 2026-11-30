import {publicBackendConfig as config} from '../backend/public-config.mjs';
const approved=new Set(['SV-001','SV-002','SV-007','SV-008','SV-009']);let pending;
export async function approvedThumbnail(productId){
 pending??=fetch(config.url+'/rest/v1/rpc/specimen115b_public',{method:'POST',credentials:'omit',headers:{apikey:config.publishableKey,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(8000)}).then(async r=>r.ok?await r.json():{}).catch(()=>({}));
 const data=await pending,a=data.assignments?.find(a=>a.productId===productId);
 return a&&approved.has(a.assetId)?'/assets/evolution115c/'+a.assetId.toLowerCase()+'.png':null;
}
