  let autoPaid=!payment,savedDelivery=null;
  paid.i.addEventListener('input',()=>{autoPaid=false;});
  paid.i.addEventListener('blur',()=>{if(!payment&&!paid.value().trim()){autoPaid=true;paint();}});
  function costing(d){
    const total=purchaseAmounts(d,autoPaid||!paid.value().trim()?null:pence(paid.value()),paymentTreatment.value());
    // A note or supplier edit must not redistribute a historic duty or discount.
    if(total&&draft&&!d.charges.nonRecoverableTax&&d.lines.length===lines.length&&
       Object.keys(d.charges).every(k=>d.charges[k]===(originalCharges?.[k]??0))&&
       d.lines.every((x,i)=>x.lineId===lines[i].id&&x.componentId===lines[i].component_id&&x.quantity===lines[i].quantity&&x.gbpMinor===lines[i].merchandise_minor)&&
       (draft.method==='manual'?d.method===savedDelivery:d.method===draft.method)&&
       total.effective===lines.reduce((n,x)=>n+x.merchandise_minor+x.allocation_minor,0)&&
       total.shares.some((n,i)=>n!==lines[i].allocation_minor)){
      total.shares=lines.map(x=>x.allocation_minor);
      total.original=true;
    }
    return total;
  }
  function paint(){
    const foreign=code()!=='GBP';
    for(const l of staged){hidden(l.unit,!foreign);l.lineTotal.replaceChildren();}
    hidden(method,true);
    discrepancy.hidden=true;
    basis.replaceChildren();
    try{
     const d=values(),total=costing(d);
     hidden(method,!d.charges.freight||d.lines.length<2||!!total?.exchange);
     if(!total){if(autoPaid)paid.i.value='';basis.textContent='Enter each line total to calculate the invoice.';return;}
     if(autoPaid&&paid.value()!==formatInput(total.invoice))paid.i.value=formatInput(total.invoice);
     discrepancy.hidden=!total.delta;
     for(const [i,l] of staged.entries()){
      const cost=d.lines[i].gbpMinor+total.shares[i];
      l.lineTotal.textContent=[
        ...(d.charges.nonRecoverableTax?['VAT '+money(total.vat[i])]:[]),
        ...(d.charges.freight&&!total.original?['Delivery '+money(total.delivery[i])]:[]),
        'Line cost '+money(cost),purchaseUnitText(cost,d.lines[i].quantity)+' each'
      ].join(' · ');
     }
     const item=(name,value)=>{const row=el('span',name);row.append(el('b',money(value)));basis.append(row);};
     if(total.original)basis.append(el('small','Existing cost split preserved. Changing prices or charges will recalculate it.'));
     item('Parts',total.parts);
     if(d.charges.freight)item('Delivery',d.charges.freight);
     if(tax.value()==='extra')item('VAT',d.charges.nonRecoverableTax);
     for(const k of Object.keys(extras))if(d.charges[k])item(purchaseChargeNames[k],k==='credit'?-d.charges[k]:d.charges[k]);
     item('Invoice total',total.invoice);
     if(total.delta){
       item('Payment difference',total.delta);item('Amount paid',total.effective);
       if(total.exchange)basis.append(el('small','Currency conversion splits all costs by line value.'));
     }
    }catch(e){if(autoPaid)paid.i.value='';basis.textContent=e.message;}
  }
