// Read-only positive-control diagnostic. No mutable ledger interface.
export const positiveTransaction='FEE-8037035125110_11';
const exactOrder=/^\d{2}-\d{5}-\d{5}$/;
const ads=new Set(['AD_FEE','PROMOTED_LISTING_FEE','PROMOTED_LISTINGS_FEE']);
export function evaluateTransaction(page,expectedOrder,verifiedLines=null){
 if(!exactOrder.test(expectedOrder))throw Error('invalid expected order');
 if(!page||!Number.isSafeInteger(page.total)||page.total<0||page.total>1||
   page.offset!==0||!Array.isArray(page.transactions)||page.transactions.length!==page.total||page.next||
   (page.count!==undefined&&page.count!==page.total))throw Error('unexpected exact transaction response');
 const base={coverage:'unknown',entries:0,minor:null,zeroConfirmed:false,identityMatch:false,attribution:'absent',observedMinor:null,direction:null};
 if(!page.total)return base;
 const t=page.transactions[0];
 if(t?.transactionId!==positiveTransaction||t.transactionType!=='NON_SALE_CHARGE')throw Error('wrong transaction identity');
 if(!ads.has(t.feeType))return {...base,identityMatch:true,attribution:'unsupported-category'};
 if(t.amount?.currency!=='GBP'||typeof t.amount.value!=='string'||!/^\d{1,9}(?:\.\d{1,2})?$/.test(t.amount.value)||!['DEBIT','CREDIT'].includes(t.bookingEntry))throw Error('invalid financial amount');
 const [whole,fraction='']=t.amount.value.split('.');const minor=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 const evidence={...base,identityMatch:true,observedMinor:minor,direction:t.bookingEntry};
 const ids=new Set(),methods=new Set();let unresolvedLine=false,invalid=false;
 if(t.orderId!==undefined&&t.orderId!==null&&t.orderId!==''){
  if(typeof t.orderId!=='string'||!exactOrder.test(t.orderId))invalid=true;else{ids.add(t.orderId);methods.add('direct');}
 }
 if(t.references!==undefined&&(!Array.isArray(t.references)||t.references.length>100))throw Error('invalid references');
 for(const r of t.references??[]){
  if(typeof r?.referenceType!=='string'||typeof r.referenceId!=='string')throw Error('invalid typed reference');
  const type=r.referenceType.toLowerCase();
  if(['order_id','orderid'].includes(type)){if(!exactOrder.test(r.referenceId))invalid=true;else{ids.add(r.referenceId);methods.add('typed-order');}}
  if(['order_line_item_id','orderlineitemid'].includes(type)){
   if(verifiedLines===null)unresolvedLine=true;else if(verifiedLines.has(r.referenceId)){ids.add(expectedOrder);methods.add('typed-line');}else invalid=true;
  }
 }
 if(invalid||ids.size>1||[...ids].some(x=>x!==expectedOrder))return {...evidence,attribution:'conflict'};
 if(unresolvedLine)return {...evidence,attribution:'line-unverified'};
 if(ids.size===0)return evidence;
 if(t.bookingEntry!=='DEBIT'||minor===0)return {...evidence,attribution:'not-positive-debit'};
 return {...evidence,coverage:'linked',entries:1,minor,attribution:methods.has('direct')?'direct':methods.has('typed-order')?'typed-order':'typed-line'};
}
export function verifiedOrderLines(order,ref){
 if(order?.orderId!==ref||!Array.isArray(order.lineItems)||order.lineItems.length<1||order.lineItems.length>100)throw Error('unverified provider order');
 const ids=order.lineItems.map(x=>x?.lineItemId);
 if(ids.some(x=>typeof x!=='string'||! /^[A-Za-z0-9!_-]{1,80}$/.test(x))||new Set(ids).size!==ids.length)throw Error('unverified line identifiers');
 return new Set(ids);
}
