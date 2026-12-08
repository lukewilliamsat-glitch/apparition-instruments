import {financeEvidence,pence,orderIdentity} from './orders.mjs';

const known=Number.isSafeInteger;
const source='Signed eBay Finances evidence';
const fulfilmentSource='Verified eBay Fulfillment evidence';
const stockCost=()=>({minor:null,state:'unknown',source:''});
const text=(value,length=120)=>typeof value==='string'?value.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,length):'';
const amountList=items=>items.every(known)?items.reduce((sum,n)=>sum+n,0):null;

export function orderSnapshot(raw,projected,tracking,trackingUnavailable){
 const rawRefunds=[...(raw.paymentSummary?.refunds??[]),...raw.lineItems.flatMap(l=>l.refunds??[])];
 const refunds=new Map();
 for(const row of rawRefunds){
  const id=text(row.refundId);
  const value={id,minor:pence(row.amount),status:text(row.refundStatus,30)};
  if(!id||refunds.has(id)&&JSON.stringify(refunds.get(id))!==JSON.stringify(value)){
   refunds.set('ambiguous',{id:'',minor:null,status:'UNKNOWN'});
  }else refunds.set(id,value);
 }
 return {ref:projected.ref,legacy:projected.legacy,payment:projected.payment,fulfilment:projected.fulfilment,
  cancellation:projected.cancellation,buyerTotal:projected.cost,customerPostage:projected.postage,discount:projected.discount,
  subtotal:projected.base,marketplaceTax:pence(raw.pricingSummary?.tax),
  hasAdditionalTax:(raw.lineItems??[]).some(line=>line.ebayCollectAndRemitTaxes?.length||line.taxes?.length),
  refunds:[...refunds.values()].slice(0,100),tracking,trackingUnavailable,
  lines:projected.lines.map(l=>({id:l.id,listing:l.listing,variation:l.variationId,sku:l.sku,quantity:l.qty,
   discounted:l.total,mappedSku:l.mapping?.sku??null,mappingIssue:l.mapping?.issue??null}))};
}
export function trackSnapshot(rows){
 return rows.slice(0,40).map(f=>({carrier:text(f.shippingCarrierCode,40),tracking:text(f.trackingNumber,80),shippedAt:text(f.shippedDate,40)}))
  .filter(f=>f.carrier||f.tracking||f.shippedAt);
}
const feeComponents=row=>(Array.isArray(row.orderLineItems)?row.orderLineItems:[]).slice(0,100)
  .flatMap(l=>(l.marketplaceFees??[]).slice(0,20).map(f=>({line:text(l.lineItemId),kind:text(f.feeType,70),minor:pence(f.amount)}))).slice(0,100);
const finalValue=f=>['FINAL_VALUE_FEE','FINAL_VALUE_FEE_PER_ORDER'].includes(f.kind);
export function syncTransaction(raw){
 const row=financeEvidence(raw);if(!row?.ref)return null;
 const components=feeComponents(raw);
 const final=components.filter(finalValue);
 const finalValueMinor=final.length?amountList(final.map(f=>f.minor)):null;
 const aggregate=pence(raw.totalFeeAmount);
 const safeCredit=row.kind==='REFUND'&&row.direction==='DEBIT'&&aggregate!==null&&aggregate!==0
  &&components.length>0&&components.every(f=>f.minor!==null)&&Math.abs(amountList(components.map(f=>f.minor)))===Math.abs(aggregate)
  &&['FUNDS_AVAILABLE_FOR_PAYOUT','PAYOUT','COMPLETED'].includes(row.status);
 return {...row,refundId:text(raw.refundId??raw.refundReferenceId),aggregateFeeMinor:aggregate,components,finalValueMinor,feeCreditMinor:safeCredit?Math.abs(aggregate):null};
}
function baseDocument(local){
 if(!Array.isArray(local.items)||!local.items.length||local.items.length>10)return null;
 const lines=local.items.map((item,i)=>{
  const productId=item.productId??item.snapshot?.componentId??item.snapshot?.assemblyId??'';
  return {id:'line-'+i,label:text(item.name??item.snapshot?.name,500),
   productId,
   quantity:item.quantity,unitPriceMinor:item.unitPrice,priceBasis:'net',discountMinor:0,
   unitCostMicro:null,costState:'unknown',costSource:''};
 });
 if(lines.some(l=>!known(l.quantity)||!known(l.unitPriceMinor)))return null;
 return {policyVersion:'marketplace-contribution-v2',currency:'GBP',paymentBreakdownBasis:'customer_gross',
  actualPaidMinor:local.total,postageMinor:local.postage,marketplaceTaxMinor:null,marketplaceTaxState:'unknown',marketplaceTaxSource:'',
  discount:{kind:'included',minor:0,percentage:''},lines,fees:[],feesComplete:false,
  costs:{shipping:stockCost(),packaging:stockCost(),other:stockCost(),labour:{state:'excluded'}},
  tax:{state:'unreviewed',minor:null,source:''},adjustments:known(local.refund)&&local.refund>0?
  [{id:'recorded-refund',kind:'refund',minor:local.refund,state:'confirmed',source:'Existing recorded refund state'}]:[]};
}
function knownCredit(row){
 return row?.direction==='CREDIT'||row?.direction==='DEBIT';
}
function feeValue(rows,kind,reasons,label){
 if(!rows.length)return null;
 if(rows.some(row=>!known(row.amount)||(kind!=='sale'&&!knownCredit(row)))){
  reasons.push(label+' has incomplete or mixed-currency evidence. Check the signed transactions.');return null;
 }
 const value=amountList(rows.map(row=>kind!=='sale'&&row.direction==='CREDIT'?-row.amount:row.amount));
 if(value===null||value<0){reasons.push(label+' has an unmatched credit. Check the original charge.');return null;}
 return value;
}
export function buildSyncChange({local,provider,book,recorded,complete,evidence=[]}){
 const issues=[],changes=[];
 const result=(unavailable=false)=>({state:changes.length?'updated':issues.length?'attention':'current',
  issues:[...new Set(issues)],changes,fields:changes.length,unavailable});
 if(!provider?.ref){
  issues.push(provider?.issue??'No exact seller order was returned. Check the eBay order reference.');
  return {outcome:result(true)};
 }
 if(local.currency!=='GBP'||!known(provider.buyerTotal)||!known(provider.customerPostage)){
  issues.push('GBP buyer total or customer postage is unavailable. Check the source order currency.');
  return {outcome:result(true)};
 }
 if(provider.buyerTotal!==local.total)issues.push('The eBay buyer total differs from the recorded order. Review the original sale.');
 if(provider.customerPostage!==local.postage)issues.push('Customer-paid postage differs from the recorded order. Check the invoice.');
 if(provider.cancellation!=='NONE_REQUESTED')issues.push(provider.cancellation?'eBay shows a cancellation request or cancellation. Review the order.':'The provider cancellation state is unavailable.');
 if(!provider.payment||({PAID:'paid',PARTIALLY_REFUNDED:'partially_refunded',FULLY_REFUNDED:'refunded'}[provider.payment]??'')!==local.payment)
  issues.push('eBay payment or refund status differs from the recorded order. Review payment evidence.');
 if(!provider.fulfilment||local.status==='completed'&&provider.fulfilment!=='FULFILLED'||!['dispatched','completed'].includes(local.status)&&provider.fulfilment==='FULFILLED')
  issues.push('Fulfilment status needs review. Compare the recorded fulfilment with eBay.');
 if(provider.trackingUnavailable)issues.push('eBay tracking details could not be retrieved.');
 if(provider.lines?.some(l=>l.mappingIssue))issues.push('An order line needs a verified product or variation mapping.');
 if(!book){
  issues.push('Signed Finance coverage is incomplete for this order. Retry the sync or inspect the date range.');
  return {outcome:result(true)};
 }
 if(book?.document&&book.orderBasisMatches!==true){
  issues.push('The saved ECLIPSE basis changed. Review the historical financial record.');
  return {outcome:result(true)};
 }
 const draft=book?.document?structuredClone(book.document):baseDocument(local);
 if(!draft){issues.push('The recorded order cannot initialise a valid ECLIPSE record. Review its sold lines.');return {outcome:result(true)};}
 const stage=(field,previous,value,write)=>{if(previous!==value){write();changes.push({field,previous,value});}};
 const sameLine=(row,line,i)=>row.line_index===i&&row.component_id===line.productId&&row.quantity===line.quantity;
 for(const [i,line] of draft.lines.entries()){
  if(line.costState==='confirmed'||line.costState==='estimated')continue;
  const weighted=(recorded?.weighted??[]).find(x=>sameLine(x,line,i));
  const allocated=(recorded?.acquisition??[]).filter(x=>sameLine(x,line,i)&&x.basis==='allocated_batch');
  const exact=known(weighted?.unit_micro)?weighted.unit_micro:allocated.length===1&&known(allocated[0].line_cost_minor)?
   Math.round(allocated[0].line_cost_minor*10000/line.quantity):null;
  const estimated=(recorded?.estimate??[]).find(x=>sameLine(x,line,i))?.unit_micro;
  const value=exact??estimated;
  if(known(value)){
   line.unitCostMicro=value;line.costState=exact===null?'estimated':'confirmed';
   line.costSource=exact===null?'IRONCLAD current weighted-average estimate; sale-time evidence unavailable':'IRONCLAD frozen order acquisition evidence';
   changes.push({field:line.label+' acquisition',summary:line.costState==='estimated'?'Estimated from current weighted average':'Verified historical cost',previous:null,value:null});
  }
 }
 for(const key of ['packaging','shipping']){
  if(draft.costs[key].state==='unknown'&&recorded?.[key]?.state==='confirmed'&&known(recorded[key].minor)){
   stage(key==='packaging'?'Recorded packaging':'Recorded actual postage',null,recorded[key].minor,()=>{draft.costs[key]=recorded[key];});
  }
 }
 if(!complete){
  issues.push('Signed Finance coverage is incomplete. Retry the sync or inspect the date range.');
  return changes.length?{document:draft,revision:book.revision,basis:book.orderBasisHash,outcome:result(true)}:{outcome:result(true)};
 }
 const fee=(category,label,rows,value)=>{
  if(!known(value))return;
  const existing=draft.fees.filter(row=>row.category===category);
  const protectedRow=existing.some(row=>typeof row.source!=='string'||!row.source.startsWith(source));
  if(existing.length>1||existing.some(row=>row.includes?.length||row.direction!=='charge')||
    draft.fees.some(row=>row.includes?.includes(category))||category==='marketplace'&&draft.fees.some(row=>['payment','regulatory','conversion'].includes(row.category))){
   issues.push(label+' may overlap a protected or combined local charge. Review ECLIPSE.');return;
  }
  const previous=existing[0]?.actualMinor??existing[0]?.amountMinor??null;
  if(protectedRow&&previous!==value){issues.push(label+' differs from a protected manual accounting entry. Review ECLIPSE.');return;}
  stage(label,previous,value,()=>{
   const ids=rows.map(row=>row.id).sort();
   draft.fees=draft.fees.filter(row=>row.category!==category);
   draft.fees.push({id:'ebay116-'+category,category,direction:'charge',method:'fixed',state:'confirmed',
    actualMinor:value,amountMinor:null,source:source+' · '+ids.join(',').slice(0,155),includes:[],base:'seller_gross',
    baseMinor:null,percentage:'',chargeReference:('ebay116:'+category+':'+ids.join(',')).slice(0,150)});
  });
 };
 const rows=evidence.filter(x=>x.ref===provider.ref);
 const sale=rows.filter(row=>row.type==='Transaction fees');
 const credits=rows.filter(row=>row.kind==='REFUND'&&known(row.feeCreditMinor));
 const refundFeesUnclear=rows.some(row=>row.kind==='REFUND'&&row.aggregateFeeMinor!==0&&!known(row.feeCreditMinor));
 let saleValue=sale.length===1?feeValue(sale,'sale',issues,'Transaction fees'):null;
 if(refundFeesUnclear){issues.push('A fee reversal cannot be attributed with certainty. Review signed Finance evidence.');saleValue=null;}
 if(saleValue!==null&&credits.length){
  saleValue-=amountList(credits.map(row=>row.feeCreditMinor));
  if(saleValue<0){issues.push('Verified fee credits exceed the original sale charge. Review signed Finance evidence.');saleValue=null;}
 }
 if(sale.length!==1)issues.push('One exact sale transaction is required to verify transaction fees.');
 fee('marketplace','Transaction fees',[...sale,...credits],saleValue);
 const ads=rows.filter(row=>row.type==='Ad fee'||row.type==='Ad fee (billing)');
 const billingAds=ads.filter(row=>row.type==='Ad fee (billing)'),transactionAds=ads.filter(row=>row.type==='Ad fee');
 const billingValue=feeValue(billingAds,'net',issues,'Advertising fees'),transactionValue=feeValue(transactionAds,'net',issues,'Advertising fees');
 if(billingAds.length&&transactionAds.length&&billingValue!==transactionValue)
  issues.push('The two signed eBay advertising reports disagree. Review the original advertising charges.');
 else fee('advertising','Advertising fees',billingAds.length?billingAds:transactionAds,billingValue??transactionValue);
 const labels=rows.filter(row=>row.type==='Postage');
 const postage=feeValue(labels,'net',issues,'Actual postage');
 if(known(postage)){
  const shipping=draft.costs.shipping,previous=shipping.minor??null;
  if((recorded?.shipping&&recorded.shipping.minor!==postage)||(previous!==null&&previous!==postage&&!shipping.source?.startsWith(source)))
   issues.push('Actual postage differs from a protected local or packing record. Review postage evidence.');
  else stage('Actual postage',previous,postage,()=>{draft.costs.shipping={minor:postage,state:'confirmed',source:source+' · '+labels.map(row=>row.id).sort().join(',').slice(0,150)};});
 }
 if(provider.buyerTotal===local.total&&provider.customerPostage===local.postage&&!provider.hasAdditionalTax&&
    draft.actualPaidMinor===null&&known(local.total))
  stage('Verified buyer total',null,provider.buyerTotal,()=>{draft.actualPaidMinor=provider.buyerTotal;});
 if(draft.postageMinor!==provider.customerPostage&&provider.customerPostage===local.postage)
  issues.push('ECLIPSE customer postage differs from the verified order. Review the saved financial basis.');
 if(known(provider.discount)&&provider.discount>=0&&provider.buyerTotal===local.total&&provider.customerPostage===local.postage){
  const d=draft.discount;
  if(d.kind==='included'&&(d.minor===0||d.minor===provider.discount))
   stage('Discount already included in total',d.minor,provider.discount,()=>{d.minor=provider.discount;});
  else if(d.minor!==provider.discount)issues.push('The eBay discount differs from a protected local discount. Review the pricing basis.');
 }
 if(provider.marketplaceTax===0&&!provider.hasAdditionalTax&&provider.buyerTotal===local.total&&
    provider.customerPostage===local.postage&&draft.paymentBreakdownBasis==='customer_gross'&&draft.marketplaceTaxMinor===null)
  stage('Verified marketplace pass-through',null,0,()=>{
   draft.marketplaceTaxMinor=0;draft.marketplaceTaxState='confirmed';draft.marketplaceTaxSource=fulfilmentSource;
  });
 const completeCategories=['marketplace','advertising'].every(category=>draft.fees.some(f=>f.category===category&&f.state==='confirmed'&&known(f.actualMinor)));
 if(!draft.feesComplete&&completeCategories&&draft.fees.every(f=>f.state==='confirmed'&&known(f.actualMinor))&&
    !issues.some(x=>/fee|charge/i.test(x))&&!rows.some(row=>row.type==='Review')){
  draft.feesComplete=true;
  changes.push({field:'Fee breakdown verified',previous:null,value:null,summary:'Both fee categories have verified evidence.'});
 }
 const refunds=provider.refunds??[];
 const appliedRefunds=refunds.filter(row=>['REFUNDED','COMPLETED'].includes(row.status)&&row.id&&known(row.minor)&&row.minor>0);
 const signedRefunds=rows.filter(row=>row.kind==='REFUND');
 const refundSum=amountList(appliedRefunds.map(row=>row.minor));
 if(refunds.length||signedRefunds.length||local.refund>0){
  const previous=draft.adjustments.filter(a=>a.kind==='refund');
  const expected=appliedRefunds.map(row=>({id:'ebay116-'+row.id.slice(0,112),kind:'refund',minor:row.minor,state:'confirmed',source:fulfilmentSource+' · '+row.id}));
  const exact=appliedRefunds.length===refunds.length&&expected.length>0&&expected.length<=50
   &&new Set(expected.map(a=>a.id)).size===expected.length
   &&expected.every(a=>!previous.some(p=>p.id===a.id&&p.minor!==a.minor))
   &&signedRefunds.length===appliedRefunds.length
   &&appliedRefunds.every(f=>signedRefunds.filter(r=>r.refundId===f.id&&r.direction==='DEBIT'&&r.amount===f.minor).length===1);
  if(refundSum===(local.refund??0)&&refundSum>0&&refunds.length===appliedRefunds.length){
   // The canonical order already carries this refund; leave the ECLIPSE adjustments untouched.
  }else if(exact&&local.refund===0&&provider.buyerTotal===local.total&&refundSum<=local.total
   &&previous.every(p=>expected.some(a=>p.id===a.id&&p.source?.startsWith(fulfilmentSource)))
   &&draft.adjustments.length-previous.length+expected.length<=50){
    stage('Verified refunds',amountList(previous.map(a=>a.minor)),refundSum,()=>{
     draft.adjustments=[...draft.adjustments.filter(a=>a.kind!=='refund'),...expected];
    });
  }else issues.push('Refund evidence needs review against the original payment and local refund record.');
 }
 const fieldStatus={
  acquisition:draft.lines.every(l=>l.costState==='confirmed')?'Verified historical amount':
   draft.lines.every(l=>l.costState!=='unknown')?'Includes weighted-average estimates':'Acquisition evidence missing',
  packaging:draft.costs.packaging.state==='unknown'?'No recorded packaging amount':draft.costs.packaging.state,
  shipping:draft.costs.shipping.state==='unknown'?'Actual postage unavailable':draft.costs.shipping.state,
  transaction:saleValue===null?'Incomplete or unavailable signed sale charge':'Verified signed amount',
  advertising:!ads.length?'No signed advertising charge with an exact order link; absence unverified':
   ads.some(x=>x.amount===null)?'Incomplete signed advertising evidence':'Signed advertising evidence',
 };
 const unavailable=saleValue===null||!ads.length||draft.costs.shipping.state==='unknown'||provider.trackingUnavailable===true||
  draft.costs.packaging.state==='unknown'||draft.lines.some(l=>l.costState==='unknown');
 const completed=()=>({...result(unavailable),fieldStatus});
 if(!changes.length)return {outcome:completed()};
 return {document:draft,revision:book.revision,basis:book.orderBasisHash,outcome:completed()};
}
