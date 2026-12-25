import {publicBackendConfig as config} from '../backend/public-config.mjs?build=sentinel77a-c1';
import {productById} from '../components/catalogue.mjs?build=sentinel77a-c1';

export function checkoutItems(items){
 return items.map(item=>{
  if(item.product==='component')return {product:'component',sku:productById(item.sku)?.sku||item.sku,quantity:item.quantity};
  if(item.product==='les-paul')return {product:item.product,quantity:item.quantity,record:item.record};
  return {product:item.product,ruleId:item.ruleId,baseProductId:item.baseProductId,quantity:item.quantity};
 });
}
export async function serverQuote(items,code,accessToken=null){
 const r=await fetch(config.url+'/functions/v1/create-checkout',{method:'POST',
  headers:{apikey:config.publishableKey,'Content-Type':'application/json',...(accessToken?{Authorization:'Bearer '+accessToken}:{})},body:JSON.stringify({action:'quote',items:checkoutItems(items),code}),
  cache:'no-store',signal:AbortSignal.timeout(10000)});
 const result=await r.json();
 if(!r.ok){const error=Error(result.message||'Checkout quote is unavailable.');error.status=r.status;throw error;}
 if(!/^[a-f0-9]{64}$/.test(result.quoteId)||!Number.isSafeInteger(result.subtotalMinor)||result.subtotalMinor<1||
  !Number.isSafeInteger(result.originalMinor)||!Number.isSafeInteger(result.discountMinor)||
  result.originalMinor-result.discountMinor!==result.subtotalMinor||!Array.isArray(result.lines)||
  result.lines.length<1||result.lines.length>10||result.lines.some(l=>typeof l.name!=='string'||!Number.isSafeInteger(l.quantity)||l.quantity<1||!Number.isSafeInteger(l.unitMinor)||l.unitMinor*l.quantity!==l.lineMinor)||
  result.lines.reduce((n,l)=>n+l.lineMinor,0)!==result.subtotalMinor)throw Error('The server quote is incomplete.');
 return result;
}
