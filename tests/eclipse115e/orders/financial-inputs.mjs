import {decimal,decimalText} from './economics.mjs?build=sentinel77a-c1';
import {updateFee} from './eclipse-model.mjs?build=sentinel77a-c1';
import {updateDiscount} from './evidence.mjs?build=eclipse115e';
import {element} from '../nocturne-ui.mjs?build=nocturne90';
export const manualFee='Admin recorded this separated fee for the order.';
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
 function rebuild(protectedPostage){
  sections.replaceChildren();feedback.textContent='';const draft=getDraft(),category=order.channel==='WEBSITE'?'payment':'marketplace';
  for(const [key,title] of [[category,'Transaction Fee (£GBP)'],['advertising','Ad fee (£GBP)']]){
   const rows=draft.fees.filter(f=>f.category===key),row=rows[0];
   const combined=draft.fees.some(f=>f.includes?.includes(key));
   const legacy=(key===category&&row&&row.source!==manualFee)||key==='advertising'&&draft.fees.some(f=>f.category===category&&f.source!==manualFee&&!f.includes?.length);
   if(combined||legacy||rows.length>1||rows.some(f=>f.direction!=='charge'||f.method!=='fixed'||f.includes?.length)){
    sections.append(element(d,'p',title+' is held in the saved fee evidence. Use advanced reconciliation to separate or correct the charge.'));continue;
   }
   field(title,row?.actualMinor??row?.amountMinor??null,amount=>{
    const next=updateFee(getDraft(),key,amount,amount===null?'unknown':'confirmed',manualFee);
    next.feesComplete=[category,'advertising'].every(k=>next.fees.some(f=>f.category===k&&f.state==='confirmed'&&Number.isSafeInteger(f.actualMinor)))
     &&next.fees.every(f=>f.state==='confirmed'&&Number.isSafeInteger(f.actualMinor));
    edit(next);
   });
  }
  const discount=draft.discount;
  if(['none','included'].includes(discount.kind)){
   let basis=draft.adjustments.some(a=>a.id==='eclipse115e-discount')?'additional':'included';
   field('Discount (£GBP)',discount.kind==='none'?null:discount.minor,amount=>edit(updateDiscount(getDraft(),amount,basis)));
   const label=element(d,'label','Discount treatment'),select=element(d,'select');select.setAttribute('aria-label','Discount treatment');
   for(const [value,text] of [['included','Already included in recorded prices'],['additional','Additional reduction after recorded prices']]){
    const option=element(d,'option',text);option.value=value;select.append(option);
   }
   select.value=basis;select.addEventListener('change',()=>{
    try{edit(updateDiscount(getDraft(),getDraft().discount.kind==='none'?null:getDraft().discount.minor,select.value));basis=select.value;feedback.textContent='';}
    catch(error){feedback.textContent=error.message;}
    feedbackChanged();
   });label.append(select);sections.append(label);
  }else sections.append(element(d,'p','The saved discount uses a percentage or before-discount basis. Review it in advanced reconciliation.'));
  if(protectedPostage)sections.append(element(d,'p','Actual postage is recorded by QUARTERMASTER.'));
  else if(draft.costs.shipping.state==='confirmed'&&draft.costs.shipping.source!==manualPostage)sections.append(element(d,'p','Actual postage has saved evidence. Corrections are available in advanced reconciliation.'));
  else field('Actual postage (£GBP)',draft.costs.shipping.minor,minor=>{
   const next=structuredClone(getDraft());next.costs.shipping={minor,state:minor===null?'unknown':'confirmed',source:minor===null?'':manualPostage};edit(next);
  });
  sections.append(element(d,'small','Leave unknown amounts blank. Enter 0 only when confirmed. Recorded fees and postage are included once.'));
 }
 return {rebuild,setDisabled(value){for(const input of sections.querySelectorAll('input,select'))input.disabled=value;},
  show(value){sections.hidden=!value;feedback.hidden=!value;},valid:()=>!sections.querySelector('[aria-invalid=true]')&&!feedback.textContent};
}
