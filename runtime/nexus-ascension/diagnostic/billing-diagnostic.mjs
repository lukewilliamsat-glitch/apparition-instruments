import {pence,orderIdentity} from './orders.mjs';
const exact=/^\d{2}-\d{5}-\d{5}$/;
const ads=new Set(['ADFEE','PROMOTEDLISTINGFEE','PROMOTEDLISTINGSFEE']);
export async function readBilling(ref,read){
 if(!exact.test(ref))throw Error('Invalid linked reference');
 let total=null;const seen=new Set();let entries=0,minor=0,debits=0;
 for(let offset=0;offset<600;offset+=100){
  const page=await read({filter:'orderId:{'+ref+'}',offset:String(offset),limit:'100'});
  if(!Number.isSafeInteger(page?.total)||page.total<0||page.total>600||
   (total!==null&&total!==page.total)||page.offset!==offset||
   !Array.isArray(page.billingActivities)||page.billingActivities.length!==Math.min(100,page.total-offset)||
   Boolean(page.next)!==(offset+100<page.total))throw Error('Incomplete provider page');
  total=page.total;
  for(const x of page.billingActivities){
   if(!x||x.orderId!==ref||!orderIdentity(x.billingTransactionId)||seen.has(x.billingTransactionId)||typeof x.feeType!=='string')throw Error('Unverified billing identity');
   seen.add(x.billingTransactionId);
   if(!ads.has(x.feeType.replace(/[_ -]/g,'').toUpperCase()))continue;
   const v=pence(x.amount);
   if(!Number.isSafeInteger(v)||!['DEBIT','CREDIT'].includes(x.bookingEntry))throw Error('Unknown amount or direction');
   entries++;if(x.bookingEntry==='DEBIT')debits++;
   minor+=(x.bookingEntry==='DEBIT'?1:-1)*Math.abs(v);
  }
  if(!page.next){
   if(seen.size!==total||entries&&!debits||minor<0)throw Error('Unreconciled charges');
   return {coverage:entries?'linked':'unknown',entries,minor:entries?minor:null,zeroConfirmed:false};
  }
 }
 throw Error('Page limit');
}
