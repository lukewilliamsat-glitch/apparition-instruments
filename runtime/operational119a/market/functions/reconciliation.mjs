const fields=['Transaction fees','Ad fee','Postage'];
const category={'Transaction fees':'marketplace','Ad fee':'advertising'};
const known=x=>Number.isSafeInteger(x);
const feeSource='Signed eBay Finances evidence';
const sourceIds=rows=>rows.map(x=>x.id).sort();

export function reviewFinance({book,ref,evidence}){
 const draft=book?.document;
 const result=[];
 for(const name of fields){
  const matches=evidence.filter(e=>e.ref===ref&&e.type===name);
  let reason='',value=null,prior=null;
  if(!draft)reason='Open the order and establish its financial record';
  else if(book.orderBasisMatches!==true)reason='The saved financial basis must be reviewed';
  if(name==='Postage'){
   prior=draft?.costs?.shipping?.minor??null;
   if(prior!==null&&!draft.costs.shipping.source.startsWith(feeSource))reason='Recorded local postage is authoritative';
  }else{
   const fee=category[name];
   const rows=draft?.fees??[];
   const previous=rows.filter(x=>x.category===fee);
   if(previous.length===1)prior=previous[0].actualMinor??previous[0].amountMinor??null;
   if(previous.length>1||previous.some(x=>x.includes?.length||x.direction!=='charge')||rows.some(x=>x.includes?.includes(fee))||
      previous.some(x=>x.category==='marketplace'&&!x.source.startsWith(feeSource)&&x.source!=='Admin recorded this separated fee for the order.'))reason='Historical charge breakdown needs review';
  }
  if(name==='Transaction fees'&&matches.length!==1)reason||='One exact sale transaction is required';
  if(matches.length&&matches.every(x=>known(x.amount)&&(name==='Transaction fees'||x.direction))){
   value=matches.reduce((sum,x)=>sum+(name!=='Transaction fees'&&x.direction==='CREDIT'?-x.amount:x.amount),0);
   if(value<0||!known(value))reason||='Review fee credit balance';
  }else reason||='Verified amount unavailable';
  result.push({name,prior,value,reason,ids:sourceIds(matches),state:reason?'blocked':prior===value?'unchanged':prior===null?'missing':'different'});
 }
 return {ref,revision:book?.revision??0,basis:book?.orderBasisHash,fields:result};
}
export function reconcileFinance(record,fields,{revision,includeDifferences}){
 const review=reviewFinance(record);
 if(review.revision!==revision||!record.book?.document)throw Error('Financial record changed. Refresh the comparison.');
 if(!Array.isArray(fields)||!fields.length||fields.length>3||new Set(fields).size!==fields.length)throw Error('Choose financial fields');
 const draft=structuredClone(record.book.document);
 for(const name of fields){
  const proposal=review.fields.find(x=>x.name===name);
  if(!proposal||proposal.state!=='missing'&&!(includeDifferences&&proposal.state==='different'))throw Error('Selected evidence is no longer applicable');
  const ref=proposal.ids.join(',').slice(0,160);
  const source=feeSource+' · '+ref;
  if(name==='Postage'){draft.costs.shipping={minor:proposal.value,state:'confirmed',source};continue;}
  const key=category[name];
  draft.fees=draft.fees.filter(f=>f.category!==key);
  draft.fees.push({id:'ebay116-'+key,category:key,direction:'charge',method:'fixed',state:'confirmed',
   actualMinor:proposal.value,amountMinor:null,source,includes:[],base:'seller_gross',baseMinor:null,
   percentage:'',chargeReference:('ebay116:'+key+':'+ref).slice(0,150)});
 }
 return draft;
}
