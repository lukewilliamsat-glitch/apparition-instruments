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
const rev='ledger-'+createHash('sha256').update(src).digest('hex').slice(0,16);
for(const f of ['index.html','entry.mjs','app.mjs']){
 const value=f==='app.mjs'?src:read(f).replaceAll('ledger-922cced0430c598b',rev);
 if(read(f)===value)throw Error('Missing '+f);
 fs.writeFileSync(root+f,value);
}
