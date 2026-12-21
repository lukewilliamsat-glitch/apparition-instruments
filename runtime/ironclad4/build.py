from pathlib import Path
from hashlib import sha256
src=Path('runtime/ironclad4')
root=Path('static/admin/ironclad')
s=(root/'app.mjs').read_text()
def replace(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
def span(a,b,v):
 start=s.index(a)
 replace(s[start:s.index(b,start)],v)
replace(' function purchaseForm(', (src/'cost.mjs').read_text()+'\n function purchaseForm(')
span("method=field('Split delivery", "   notes=field", """method=field('Split delivery',{value:draft?.method==='value'?'value':'quantity',options:[['quantity','By item count'],['value','By line value']]}),
""")
span('  let previousMethod','  function syncTax',"""  tax.i.addEventListener('change',syncTax);
""")
replace('Copy the VAT amount for these lines once. Customs duty is a separate charge.', 'Enter VAT once for all lines at the same rate. It is split by line value. For mixed rates use VAT-inclusive line totals.')
replace("payment?.treatment||''","payment?.paidMinor!==payment?.invoice?payment?.treatment||'':''")
replace("value:payment?.evidence","value:payment?.paidMinor!==payment?.invoice?payment?.evidence:''")
replace("const defaultChoice=({component_id,name,sku})=>[component_id,(sku?sku+' · ':'')+name];","const defaultChoice=({component_id,name,sku})=>[component_id,name+(sku?' · '+sku:'')];")
span("search=field('Search components',{type:'search',max:100}),choice=", "    part=field", """search=field('Purchased component',{type:'search',max:300}),
""")
span("    manual=field('Manual shared allocation", "   const item={id:l.id", "    lineTotal=el('p',null,'line-total');\n"+(src/'picker.mjs').read_text())
replace('unit,gbp,manual,lineTotal','unit,gbp,lineTotal')
span("   const info=el('details');info.append(el('summary','Supplier part", "   lineContainer.append(row)", """   const grid=group(picker,quantity.wrap,gbp.wrap);grid.classList.add('line-grid');
   const info=el('details');info.append(el('summary','Supplier part details'),group(part.wrap,unit.wrap));
   if(code()!=='GBP')info.open=true;
   row.append(legend,grid,lineTotal,info);
   const remove=button('Remove line',()=>{
    if(staged.length<=1)return;
    staged.splice(staged.indexOf(item),1);row.remove();invalidate();difference.i.checked=false;paint();
   });
   if(item.received){
    item.release=field('Unlink all receipts for this line',{type:'checkbox'});
    const danger=el('details',null,'advanced-correction');
    danger.append(el('summary','Receipt corrections · '+item.received+' received'),
      el('p','Changing component, removing this line or reducing the quantity below '+item.received+' releases its receipt links. Physical counts stay unchanged.'),item.release.wrap,remove);
    row.append(danger);
   }else row.append(remove);
""")
span('quantity,unitMinor,gbpMinor,\n     ...(method.value()', '   });\n   if(requireSelected&&tax', 'quantity,unitMinor,gbpMinor};\n')
span('  function costing(d){','  const heading=draft?',(src/'paint.mjs').read_text())
replace("if(paid.value().trim()){","""assignAmounts(payload,total);
    if(!autoPaid&&paid.value().trim()){
     if(!total.delta&&payment)payload.payment={paidMinor:total.effective,treatment:payment.treatment||'adjustment',evidence:payment.evidence};
     else {""")
replace("||'Actual GBP payment entered by operator'};", "||'Actual GBP payment entered by operator'};}")
replace("staged[i].choice.i.selectedOptions[0].textContent","staged[i].choice.i.value")
replace("group(...exceptional.map(x=>x.wrap),currency.wrap,evidence.wrap,paymentTreatment.wrap,paymentEvidence.wrap)", "group(...exceptional.map(x=>x.wrap),currency.wrap,evidence.wrap)")
replace("if(draft?.method==='manual'||exceptional.some","if(code()!=='GBP'||exceptional.some")
replace("button('Add purchase line',()=>addLine())","button('Add purchase line',()=>{invalidate();difference.i.checked=false;addLine();})")
replace("footer.append(button('Preview void',()=>reviewEdit({operation:'void',id:draft.id,revision:draft.revision,reason:reason.value()}).catch(report)));", """const danger=el('details',null,'advanced-correction');
    danger.append(el('summary','Advanced corrections'),button('Preview void',()=>reviewEdit({operation:'void',id:draft.id,revision:draft.revision,reason:reason.value()}).catch(report)));
    f.append(danger);""")
replace("f.insertBefore(group(paid.wrap),footer);", """f.classList.add('procure');
  const discrepancy=el('div');
  discrepancy.append(group(paymentTreatment.wrap,paymentEvidence.wrap),difference.wrap);
  const reset=button('Use invoice total',()=>{autoPaid=true;paid.i.value='';paid.i.dispatchEvent(new Event('change',{bubbles:true}));});
  if(payment)reset.textContent='Match payment to invoice';
  f.insertBefore(group(paid.wrap),footer);
  f.insertBefore(el('small','The amount follows the invoice until you enter a payment. Existing payments stay fixed.'),footer);
  discrepancy.append(reset);""")
replace("f.insertBefore(difference.wrap,footer);","f.insertBefore(discrepancy,footer);")
replace('if(!autoPaid&&paid.value().trim()){','if(payment||(!autoPaid&&paid.value().trim())){')
replace("if(!total.delta&&payment)payload.payment=", "if(!total.delta&&payment&&payment.paidMinor===total.effective)payload.payment=")
replace("treatment:paymentTreatment.value()||'adjustment',evidence:paymentEvidence.value().trim()||'Actual GBP payment entered by operator'", "treatment:total.delta?paymentTreatment.value():'adjustment',evidence:total.delta?paymentEvidence.value().trim():'Payment confirmed against invoice'")
replace("if(payment)reset.textContent='Match payment to invoice';","if(payment)reset.hidden=true;")
replace("el('summary','Customs, discounts and payment details'),\n   group","el('summary','Customs, discounts and supplier details'),\n   group")
replace("const invalidate=()=>{generation++;","const invalidate=()=>{if(status.classList.contains('error'))message('');generation++;")
replace("for(const line of lines.length?lines:[{}])addLine(line);", """for(const line of lines.length?lines:[{}])addLine(line);
  // A mixed split uses the existing exact-pence format. Recover the delivery choice on reopen.
  if(draft?.method==='manual'&&originalCharges?.freight){
   const saved=values();if(!saved.lines.some(x=>x.gbpMinor>0))return f;
   const matches=kind=>costing({...saved,method:kind}).shares.every((n,i)=>n===lines[i].allocation_minor);
   if(!matches('quantity')&&matches('value')){method.i.value='value';}
   savedDelivery=method.value();paint();
  }""")
css=(root/'armoury.css').read_text()+'\n'+(src/'form.css').read_text()
rev='ledger-'+sha256((s+css).encode()).hexdigest()[:16]
for f in ['index.html','entry.mjs']:
 p=root/f
 data=p.read_text()
 assert 'ledger-8f54621afc1dc8b4' in data
 p.write_text(data.replace('ledger-8f54621afc1dc8b4',rev))
(root/'app.mjs').write_text(s)
(root/'armoury.css').write_text(css)
