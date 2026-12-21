import fs from 'node:fs';
import {createHash} from 'node:crypto';
const root='static/admin/ironclad/';
const read=f=>fs.readFileSync(root+f,'utf8');
let src=read('app.mjs');
function swap(a,b){
 if(src.split(a).length!==2)throw Error('Unexpected procurement source '+a);
 src=src.replace(a,()=>b);
}
swap('min:Math.max(1,l.received||0)','min:1');
swap('const minimum=Math.max(1,l.received);','const minimum=1;');
swap(src.slice(src.indexOf('   if(item.received){'),src.indexOf('   }else row.append(legend,group(search.wrap'))+'   }else row.append',`   if(item.received){
    item.release=field('Unlink all receipts for this line',{type:'checkbox'});
    row.append(el('p',l.name+' · '+item.received+' received. Changing component, removing the line or entering fewer than '+item.received+' purchased units unlinks all its receipts.'),item.release.wrap);
   }
   row.append`);
swap('...(l.id?{lineId:l.id}:{})','...(l.id?{lineId:l.id}:{}),...(l.release?.value()?{release:true}:{})');
swap("draft?(received?'Review financial impact':'Save purchase changes')","draft?'Preview correction'");
swap("    const save=(preview=null)",`    await reviewEdit(payload);
   });
  let generation=0;
  const invalidate=()=>{generation++;f.querySelector('dialog')?.remove();};
  f.addEventListener('input',invalidate);f.addEventListener('change',invalidate);
  async function reviewEdit(payload){
    const ticket=++generation,voiding=payload.operation==='void';
    if((payload.reason||'').trim().length<3)throw Error('Give a correction reason of at least three characters.');
    payload.stock='keep';
    const save=(preview=null)`);
swap('    if(!received)return save();','    const applyLabel=voiding?"Confirm void":"Apply correction";');
swap('if(ended||!f.isConnected)return;',`if(ended||!f.isConnected||ticket!==generation)return;
    if(impact.stock!=='keep'||impact.voided!==voiding||!impact.preview)throw Error('Procurement corrections are awaiting database activation.');`);
swap("el('h2','Review financial impact'),",`el('h2',voiding?'Void '+draft.reference+'?':'Review correction'),
     el('p','Keep physical counts · no stock in or out. Sales and completed builds stay as recorded.'),
     ...(voiding?[el('p','This cancels the saved purchase and clears its active lines. Your audit history remains. No supplier refund is issued.')]:
       payload.lines.map((x,i)=>el('p',staged[i].choice.i.selectedOptions[0].textContent+' × '+x.quantity+' · '+money(x.gbpMinor)))),
     ...impact.released.map(x=>el('p','Unlink '+x.units+' × '+x.from+(x.to?' → '+x.to+' starts with zero received.':' · line removed.'))),
     ...(impact.released.length?[el('strong','Remaining units lose their purchase cost. Link eligible counted stock separately from Review purchase. Only receive genuinely new deliveries.')]:[]),`);
swap("button('Apply correction',()=>{review.close();void save(impact.preview);}", "button(applyLabel,()=>{if(ticket!==generation)return;generation++;review.close();void save(impact.preview);}");
swap("review.showModal();\n  });",`review.showModal();
  }`);
swap('if(draft)f.insertBefore(group(reason.wrap),footer);',`if(draft){
    f.insertBefore(group(reason.wrap),footer);
    f.insertBefore(el('p','Corrections keep physical quantities unchanged. Use Stock control for a separate count adjustment.'),footer);
    footer.append(button('Preview void',()=>reviewEdit({operation:'void',id:draft.id,revision:draft.revision,reason:reason.value()}).catch(report)));
  }`);
swap('    if(change.impact.consumedUnits){',`    if(change.impact.voided)audit.append(el('strong','Voided · counts preserved'));
    for(const x of change.impact.released||[])audit.append(el('p','Unlinked '+x.units+' × '+x.from+' · '+(x.to||'removed')+' · no stock movement'));
    if(change.impact.consumedUnits){`);
swap("import {postageAmount,purchaseUnitText,purchaseChargeNames}", "import {postageAmount,purchaseUnitText,purchaseChargeNames as originalNames}");
swap("const received=lines.some(line=>line.received>0),originalCharges", "const originalCharges");
swap("const whole=", `const purchaseChargeNames={...originalNames,freight:'Delivery',duty:'Customs duty',nonRecoverableTax:'VAT added separately',extra:'Other fees',credit:'Discount or credit'};
const whole=`);
swap("t+' (£GBP)'","t+' (£)'");
swap("const postage=charges[0][1],exceptional=charges.slice(1).map(([,input])=>input);",`
  const {freight:postage,nonRecoverableTax:vat,...extras}=Object.fromEntries(charges);
  const exceptional=Object.values(extras);
  const tax=field('How is VAT shown?',{value:originalCharges?.nonRecoverableTax?'extra':'included',
    options:[['included','Included in prices or no VAT'],['extra','Added at the end']]});
  const hint=el('p'),difference=field('I checked why the payment differs from the invoice',{type:'checkbox'});
  let previousMethod=method.value();
  tax.i.addEventListener('change',()=>{
    if(tax.value()==='extra'){
      previousMethod=method.value();
      if(method.value()!=='manual')method.i.value='value';
    }else method.i.value=previousMethod;
    syncTax();
  });
  function syncTax(){
    const separate=tax.value()==='extra';
    hidden(vat,!separate);vat.i.required=separate;
    hint.textContent=separate?'Enter line totals before VAT. Copy the VAT amount for these lines once. Customs duty is a separate charge.':'Enter the line totals as shown. No extra VAT will be added.';
  }`);
swap('Shared cost allocation','Split delivery, VAT and fees');
swap('By quantity (default)','By number of items');
swap('By GBP line value','By line value');
swap('Actual total paid (£GBP)','Amount paid (£)');
swap('Payment difference treatment','Why is the payment different?');
swap('Other evidenced adjustment','Other adjustment');
swap("Total component cost (£)","Line total (£)");
swap("const cur=code(),charge=Object.fromEntries(charges.map(([k,f])=>[k,pence(f.value())]))",`const cur=code(),charge=Object.fromEntries(charges.map(([k,f])=>[k,f===vat&&tax.value()!=='extra'?0:pence(f.value())]))`);
swap("if(requireSelected&&d.some",`if(requireSelected&&tax.value()==='extra'&&!charge.nonRecoverableTax)throw Error('Enter the VAT amount or choose included or no VAT.');
   if(requireSelected&&d.some`);
swap("basis.textContent=total?'Total purchase cost '+money(total.effective)+(total.invoice!==total.effective?' · Invoice total '+money(total.invoice):''):'Enter each component cost to calculate the purchase total.';",`
    const mismatch=!!total&&total.invoice!==total.effective;
    hidden(difference,!mismatch);
    if(mismatch)advanced.open=true;
    basis.textContent=total?[
      'Parts '+money(d.lines.reduce((n,x)=>n+x.gbpMinor,0)),
      'Delivery '+money(d.charges.freight),
      tax.value()==='extra'?'VAT +'+money(d.charges.nonRecoverableTax):'No extra VAT',
      ...Object.keys(extras).filter(k=>d.charges[k]).map(k=>purchaseChargeNames[k]+' '+money(k==='credit'?-d.charges[k]:d.charges[k])),
      'Invoice total '+money(total.invoice),
      ...(mismatch?['Paid '+money(total.effective),'Difference '+money(total.effective-total.invoice)]:[])
    ].join(' · '):'Enter each line total to calculate the invoice.';`);
swap("if(paid.value().trim()){",`if(total.invoice!==total.effective&&!difference.value())throw Error('Check the amount paid against the invoice before continuing.');
    if(paid.value().trim()){`);
swap("[supplier,reference,date,postage,notes]", "[supplier,reference,date,notes]");
swap("group(currency.wrap,evidence.wrap,...exceptional.map(x=>x.wrap),method.wrap,paid.wrap,paymentTreatment.wrap,paymentEvidence.wrap)", "group(...exceptional.map(x=>x.wrap),currency.wrap,evidence.wrap,paymentTreatment.wrap,paymentEvidence.wrap)");
swap("if(payment||draft?.method==='manual'||exceptional.some", "if(draft?.method==='manual'||exceptional.some");
swap("f.insertBefore(advanced,footer);f.insertBefore(basis,footer);",`syncTax();
  f.insertBefore(advanced,footer);
  f.insertBefore(group(tax.wrap,vat.wrap,postage.wrap,method.wrap),advanced);
  f.insertBefore(hint,advanced);
  f.insertBefore(group(paid.wrap),footer);
  f.insertBefore(basis,footer);
  f.insertBefore(difference.wrap,footer);
  for(const event of ['input','change'])f.addEventListener(event,e=>{if(e.target!==difference.i)difference.i.checked=false;});`);
swap("el('p','Keep physical counts",`...(voiding?[]:[el('p',tax.value()==='extra'?'VAT added '+money(payload.charges.nonRecoverableTax):'No extra VAT')]),
     el('p','Keep physical counts`);
src=src.replaceAll('Supplier invoice and exceptional costs','Customs, discounts and payment details');
const rev='ledger-'+createHash('sha256').update(src).digest('hex').slice(0,16);
for(const f of ['index.html','entry.mjs','app.mjs']){
 const value=f==='app.mjs'?src:read(f).replaceAll('ledger-922cced0430c598b',rev);
 if(read(f)===value)throw Error('Missing '+f);
 fs.writeFileSync(root+f,value);
}
