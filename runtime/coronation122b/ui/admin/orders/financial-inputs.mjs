import {websiteDiscount} from './checkout-discount.mjs?build=coronation122b';
import {decimal,decimalText} from './economics.mjs?build=sentinel77a-c1';
import {updateFee} from './eclipse-model.mjs?build=sentinel77a-c1';
import {updateDiscount} from './evidence.mjs?build=eclipse122-legacy-cost';
import {element} from '../nocturne-ui.mjs?build=nocturne90';
export const manualFee='Admin recorded this separated fee for the order.';
export const signedFee=row=>row?.source?.startsWith('Signed eBay Finances evidence · ')&&row?.chargeReference?.startsWith('ebay116:');
const manualPostage='Admin recorded actual postage for the order.';
export function mountFinancialInputs({document:d,root,order,getDraft,edit,feedbackChanged}){
 const sections=element(d,'div',null,'eclipse-inline-inputs nocturne-columns');
 const feedback=element(d,'p');feedback.setAttribute('role','status');root.append(sections,feedback);
 function field(title,value,apply){
  const wrap=element(d,'label',title),input=element(d,'input');
  input.type='text';input.inputMode='decimal';input.maxLength=24;input.setAttribute('aria-label',title);
  input.value=value==null?'':decimalText(value);wrap.append(input);sections.append(wrap);
  input.addEventListener('input',()=>{
   try{apply(input.value.trim()===''?null:decimal(input.value));input.removeAttribute('aria-invalid');feedback.textContent='';}
   catch(error){input.setAttribute('aria-invalid','true');feedback.textContent=error.message;}
   feedbackChanged();
  });
 }
 function rebuild(){
  sections.replaceChildren();feedback.textContent='';const draft=getDraft(),category=order.channel==='WEBSITE'?'payment':'marketplace';
  for(const [key,title] of [[category,'Transaction Fee (£GBP)'],['advertising','Ad fee (£GBP)']]){
   const rows=draft.fees.filter(f=>f.category===key),row=rows[0];
   if(rows.length===1&&signedFee(row)){
    sections.append(element(d,'p',title+' · £'+decimalText(row.actualMinor)+' · Signed eBay Finance'));continue;
   }
   const combined=draft.fees.some(f=>f.includes?.includes(key));
   const legacy=(key===category&&row&&row.source!==manualFee&&!row.source.startsWith('Signed eBay Finances evidence'))||key==='advertising'&&draft.fees.some(f=>f.category===category&&f.source!==manualFee&&!f.source.startsWith('Signed eBay Finances evidence')&&!f.includes?.length);
   if(combined||legacy||rows.length>1||rows.some(f=>f.direction!=='charge'||f.method!=='fixed'||f.includes?.length)){
    sections.append(element(d,'p',title+' is held in the saved fee evidence. The original amount remains in the financial record.'));continue;
   }
   field(title,row?.actualMinor??row?.amountMinor??null,amount=>{
    const next=updateFee(getDraft(),key,amount,amount===null?'unknown':'confirmed',manualFee);
    next.feesComplete=[category,'advertising'].every(k=>next.fees.some(f=>f.category===k&&f.state==='confirmed'&&Number.isSafeInteger(f.actualMinor)))
     &&next.fees.every(f=>f.state==='confirmed'&&Number.isSafeInteger(f.actualMinor));
    edit(next);
   });
  }
  const discount=draft.discount;
  if(order.items?.some(item=>websiteDiscount(order,item)>0)){
   sections.append(element(d,'p','Discounts are included in the saved website checkout prices.'));
  }else if(['none','included'].includes(discount.kind)){
   const historicalIncluded=discount.kind==='included'&&!draft.adjustments.some(a=>a.id==='eclipse115e-discount');
   const basis=historicalIncluded||order.channel==='WEBSITE'?'included':'additional';
   field('Discount (£GBP)',discount.kind==='none'?null:discount.minor,amount=>edit(updateDiscount(getDraft(),amount,basis)));
  }else sections.append(element(d,'p','The saved historical discount is preserved.'));
  field('Actual postage (£GBP)',draft.costs.shipping.minor,minor=>{
   const current=getDraft().costs.shipping;
   if(current.minor===minor)return;
   const next=structuredClone(getDraft());next.costs.shipping={minor,state:minor===null?'unknown':'confirmed',source:minor===null?'':manualPostage};edit(next);
  });
  sections.append(element(d,'small','Leave unknown amounts blank. Enter 0 only when confirmed. Recorded fees and postage are included once.'));
 }
 return {rebuild,setDisabled(value){for(const input of sections.querySelectorAll('input,select'))input.disabled=value;},
  show(value){sections.hidden=!value;feedback.hidden=!value;},valid:()=>!sections.querySelector('[aria-invalid=true]')&&!feedback.textContent};
}
