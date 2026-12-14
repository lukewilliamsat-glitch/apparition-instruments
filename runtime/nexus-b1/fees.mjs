// Read-only adapter for already authenticated seller-scoped pages. No HTTP client or writer.
import {scopedBillingAdvertising} from '../watchtower-b2/edge/commercial.mjs';
export async function advertising(ref,readSignedPage){
 if(!/^\d{2}-\d{5}-\d{5}$/.test(ref))throw Error('Exact eBay reference required');
 const all=[];
 let total;
 for(let offset=0;offset<600;offset+=100){
  const page=await readSignedPage({filter:'orderId:{'+ref+'}',offset,limit:100});
  if(!Number.isSafeInteger(page?.total)||page.total<0||page.total>600||
   (total!==undefined&&total!==page.total)||page.offset!==offset||
   !Array.isArray(page.billingActivities)||page.billingActivities.length!==Math.min(100,page.total-offset)||
   Boolean(page.next)!==(offset+100<page.total))throw Error('Incomplete signed billing coverage');
  total=page.total;all.push(...page.billingActivities);
  if(!page.next){
   const rows=scopedBillingAdvertising(all,ref);
   if(!rows.length)return {state:'unknown',minor:null,rows};
   if(new Set(all.map(x=>x.billingTransactionId)).size!==total)throw Error('Overlapping billing pages');
   if(!rows.some(x=>x.direction==='DEBIT'))throw Error('Credit without charge');
   return {state:'linked',minor:rows.reduce((n,x)=>n+(x.direction==='DEBIT'?x.amount:-x.amount),0),rows};
  }
 }
 throw Error('Billing page limit');
}
