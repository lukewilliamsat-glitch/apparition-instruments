import {orderIdentity,pence} from './orders.mjs';
import {buildSyncChange,orderSnapshot} from './manual-sync.mjs';
const whole=Number.isSafeInteger;
const clean=(v,len=150)=>typeof v==='string'?v.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,len):'';
const unavailable=()=>({minor:null,state:'unknown',source:''});
function refunds(raw){
 const found=new Map();
 for(const ref of [...(raw.paymentSummary?.refunds??[]),...raw.lineItems.flatMap(x=>x.refunds??[])]){
  const amount=pence(ref.amount),id=clean(ref.refundId,105);
  if(!id||!whole(amount)||amount<=0||!['COMPLETED','REFUNDED'].includes(ref.refundStatus)||
    found.has(id)&&found.get(id)!==amount)return null;
  found.set(id,amount);
 }
 return [...found].map(([id,minor])=>({id,minor}));
}
function netLines(row){
 const total=row.cost-row.postage,source=row.lines.reduce((n,x)=>n+x.total,0);
 if(source===total)return row.lines;
 const delta=source-total;
 if(!whole(row.discount)||row.discount<delta||delta<0||total<0||
    row.lines.reduce((n,x)=>n+x.base-x.total,0)+delta!==row.discount)return null;
 let sum=0,prior=0;
 return row.lines.map(x=>{
  sum+=x.total;
  const next=Number(BigInt(delta)*BigInt(sum)/BigInt(source));
  const line={...x,total:x.total-(next-prior)};prior=next;
  return line;
 });
}
export function reviewCommercial(raw,row){
 const historical=row.fulfilment==='FULFILLED';
 const returned=refunds(raw),summary=raw.pricingSummary??{};
 const reduction=returned?.reduce((n,x)=>n+x.minor,0);
 const supported=historical?['PAID','PARTIALLY_REFUNDED','FULLY_REFUNDED'].includes(row.payment):row.payment==='PAID';
 const goodLines=row.lines.length>=1&&row.lines.length<=10&&row.lines.every(x=>x.id&&!x.mapping.issue&&whole(x.qty)&&x.qty>0&&x.qty<=99&&whole(x.total)&&x.total>=0&&whole(x.base)&&x.base>=x.total)&&new Set(row.lines.map(x=>x.id)).size===row.lines.length;
 const consistent=whole(row.cost)&&whole(row.postage)&&row.postage>=0&&row.cost>=row.postage&&goodLines;
 const lines=consistent?netLines(row):null;
 const issues=[
  !supported&&'Verify the eBay payment before importing.',
  !historical&&row.fulfilment!=='NOT_STARTED'&&'Review the in-progress shipment in Seller Hub.',
  row.cancellation!=='NONE_REQUESTED'&&'Resolve the eBay cancellation or missing state first.',
  (!returned||reduction>row.cost||row.payment==='PAID'&&reduction!==0||
   row.payment==='PARTIALLY_REFUNDED'&&(reduction<=0||reduction>=row.cost)||
   row.payment==='FULLY_REFUNDED'&&reduction!==row.cost)&&'Check the eBay payment and individual refunds.',
  !goodLines&&(row.lines.find(l=>l.mapping.issue)?.mapping.issue||'Review the item identities and quantities.'),
  (!lines||pence(summary.tax)>0||raw.lineItems.some(l=>l.ebayCollectAndRemitTaxes?.length))&&'Review the GBP amounts, discount or tax breakdown.',
  !historical&&(!row.customer||!row.delivery.line1||!row.delivery.postcode||!raw.fulfillmentStartInstructions?.some(a=>a.shippingStep?.shipTo?.contactAddress?.countryCode==='GB'))&&'Verify the UK delivery address.'
 ].filter(Boolean);
 const mode=historical?'historical':'new';
 const fingerprint=JSON.stringify({ref:row.ref,mode,cost:row.cost,postage:row.postage,discount:row.discount,
  payment:row.payment,cancellation:row.cancellation,fulfilment:row.fulfilment,lines:lines??row.lines,refunds:returned});
 return {mode,issues,fingerprint,lines:lines??row.lines,refunds:returned??[]};
}
export function importProof({raw,row,review,requestId,tracking,keys,evidence,complete}){
 const totalRefund=review.refunds.reduce((n,x)=>n+x.minor,0);
 const items=review.lines.map(line=>({type:line.mapping.kind,productId:line.mapping.id,name:line.title,quantity:line.qty,unitPrice:Math.ceil(line.total/line.qty),lineTotal:line.total}));
 const provider=orderSnapshot(raw,row,tracking,false);
 const local={total:row.cost,subtotal:row.cost-row.postage,postage:row.postage,currency:'GBP',items,
  status:review.mode==='historical'?'completed':'pending',payment:totalRefund===0?'paid':totalRefund===row.cost?'refunded':'partially_refunded',refund:totalRefund};
 const book={document:null,revision:0,orderBasisHash:'fixture-owned-by-database'};
 const fresh={policyVersion:'marketplace-contribution-v2',currency:'GBP',paymentBreakdownBasis:'customer_gross',
  actualPaidMinor:local.total,postageMinor:local.postage,marketplaceTaxMinor:provider.marketplaceTax===0?0:null,
  marketplaceTaxState:provider.marketplaceTax===0?'confirmed':'unknown',
  marketplaceTaxSource:provider.marketplaceTax===0?'Verified eBay Fulfillment evidence':'',
  discount:{kind:'included',minor:provider.discount??0,percentage:''},lines:items.map((x,i)=>({
   id:'line-'+i,label:x.name,productId:x.productId,quantity:x.quantity,unitPriceMinor:x.unitPrice,
   priceBasis:'before_discount',discountMinor:x.quantity*x.unitPrice-x.lineTotal,unitCostMicro:null,costState:'unknown',costSource:''})),
  fees:[],feesComplete:false,costs:{packaging:unavailable(),shipping:unavailable(),other:unavailable(),labour:{state:'excluded'}},
  tax:{state:'unreviewed',minor:null,source:''},adjustments:review.refunds.map(f=>({
   id:'ebay116-'+f.id,kind:'refund',minor:f.minor,state:'confirmed',source:'Verified eBay Fulfillment evidence · '+f.id}))};
 const enriched=buildSyncChange({local,provider,book:{...book,document:fresh,orderBasisMatches:true},recorded:{},complete,evidence});
 const single=tracking.length===1?tracking[0]:null;
 const orderDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London'}).format(new Date(row.date));
 return {mode:review.mode,total:row.cost,legacy:row.legacy,refund:totalRefund,paidAt:clean(raw.paymentSummary?.payments?.find(x=>x.paymentStatus==='PAID')?.paymentDate,40),
  delivery:row.delivery,keys,lines:review.lines,document:enriched.document??fresh,
  dispatch:single?{carrier:single.carrier,tracking_reference:single.tracking}: {},
  order:{channel:'EBAY',orderDate,externalReference:row.ref,requestId,customerName:row.customer||clean(raw.buyer?.username)||'eBay buyer',
   postagePence:row.postage,items:items.map(x=>({type:x.type,productId:x.productId,quantity:x.quantity,unitPricePence:x.unitPrice,lineTotal:x.lineTotal}))}};
}
export function exactAdvertisingReference(row,byRef,byLine){
 const seen=new Set();
 if(orderIdentity(row.orderId))seen.add(row.orderId);
 for(const entry of Array.isArray(row.references)?row.references:[]){
  const type=typeof entry?.referenceType==='string'?entry.referenceType.toLowerCase():'',value=entry?.referenceId;
  if(['order_id','orderid'].includes(type)&&orderIdentity(value))seen.add(value);
  if(['order_line_item_id','orderlineitemid'].includes(type)&&byLine.get(value))seen.add(byLine.get(value));
 }
 const ref=seen.size===1?[...seen][0]:null;
 return ref&&byRef.has(ref)?ref:null;
}

// Billing activity uses string fee codes, unlike transaction enum codes.
const adFeeTypes=new Set(['ADFEE','PROMOTEDLISTINGFEE','PROMOTEDLISTINGSFEE']);
const adFeeCode=v=>typeof v==='string'&&adFeeTypes.has(v.replace(/[_ -]/g,'').toUpperCase());
export function billingAdvertising(row){
 if(!adFeeCode(row.feeType)||!orderIdentity(row.orderId)||!orderIdentity(row.billingTransactionId))return null;
 const amount=pence(row.amount),direction=['DEBIT','CREDIT'].includes(row.bookingEntry)?row.bookingEntry:null;
 return {id:'billing-'+row.billingTransactionId,ref:row.orderId,type:'Ad fee (billing)',kind:'NON_SALE_CHARGE',
  direction,amount:amount===null?null:Math.abs(amount)};
}

 // Signed order-scoped billing fallback. Never infer attribution from listing ID, date, price or absence.
 export function scopedBillingAdvertising(rows,ref){
  if(!orderIdentity(ref)||!Array.isArray(rows)||rows.length>600)throw Error('Invalid order-scoped billing evidence');
  const unique=new Map();
  for(const raw of rows){
   if(!raw||typeof raw!=='object'||!orderIdentity(raw.orderId)||raw.orderId!==ref)throw Error('Billing order identity unavailable or conflicts');
   if(!adFeeCode(raw.feeType))continue;
   const row=billingAdvertising(raw);
   if(!row||!Number.isSafeInteger(row.amount)||!row.direction)throw Error('Incomplete advertising evidence');
   const previous=unique.get(row.id);
   if(previous&&JSON.stringify(previous)!==JSON.stringify(row))throw Error('Conflicting billing transaction');
   unique.set(row.id,row);
  }
  return [...unique.values()];
 }
