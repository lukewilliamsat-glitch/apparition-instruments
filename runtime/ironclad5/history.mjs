// Suggestions are exact, unique SKU matches. Never save on selection.
function suggestion(components,id){
 const sku=components.find(x=>x.id===id)?.sku;
 const pair={
  'AI-TB-CLASSIC-1NF':['AI-CAP-GEN-FILM-102-S01'],
  'AI-TB-DUNCAN-1NF-150K':['AI-CAP-GEN-FILM-102-S01','AI-RES-GEN-MF-150K-S01'],
  'AI-TB-PREMIUM-225P-1NF-150K':['AI-CAP-CDE-225P-102K-S01','AI-RES-DALE-CMF55-150K-F-S01']
 };
 if(!Object.hasOwn(pair,sku))return null;
 const parts=pair[sku].map((s,i)=>components.filter(c=>c.sku===s&&c.category===(i?'resistors':'capacitors')));
 return parts.every(a=>a.length===1)?{cap:parts[0][0].id,res:parts[1]?.[0].id||''}:null;
}
function previousBuild(target,r,parts,signal){
 const detail=el('details',null,'v-history'),content=el('div');
 detail.append(el('summary','Reconcile an earlier build'),el('p','For finished units already in inventory when you entered their loose parts. This deducts the original inputs once and keeps the finished count unchanged.'),content);
 let ticket=0;
 detail.ontoggle=async()=>{
  const seq=++ticket;
  content.replaceChildren();
  if(!detail.open)return;
  content.append(el('p','Checking earlier stock…'));
  try{
   const records=await collectPages(page=>read('batches',{componentId:target.id,...page},signal),'id',signal);
   if(seq!==ticket||!detail.isConnected)return;
   const eligible=records.filter(b=>b.component_id===target.id&&b.origin==='adjustment'&&b.cost_minor===null&&b.remaining>0&&b.measured===0&&!b.receipt_ref&&!b.purchase_ref&&!String(b.evidence||'').startsWith('Foundry '));
   content.replaceChildren();
   if(!eligible.length){content.append(el('p','No eligible adjustments. Review opening stock and measured units separately.'),button('Review costs',()=>go('review')));return;}
   const choice=field('Original finished stock entry',{required:true,options:[['','Choose an entry'],...eligible.map(b=>[b.id,b.quantity+' made · '+b.remaining+' left · '+String(b.received_at).slice(0,10)+' · '+b.id.slice(0,8)])]});
   const counted=label=>field(label,{required:true,type:'number',min:0,step:1,inputMode:'numeric'});
   const finished=counted('Total finished units counted now'),inputs=parts.map(x=>counted('Loose count · '+x.name+' · '+x.sku));
   const proof=field('Build evidence and purchase reference',{required:true,max:200});
   const info=el('p'),preview=el('div');preview.setAttribute('aria-live','polite');
   const editor=form('Review existing units','Choose a whole original entry only if all units were made from this recipe. Count everything on the bench first. Current weighted costs apply to remaining stock only.',[choice,finished,...inputs,proof],'Preview reconciliation',async()=>{
    const batch=eligible.find(x=>x.id===choice.value());
    if(!batch||proof.value().trim().length<8)throw Error('Choose the entry and give at least eight characters of evidence.');
    const body={output:target.id,version:r.version,batch:batch.id,quantity:batch.quantity,remaining:batch.remaining,
     finished:int(finished.value()),counts:Object.fromEntries(parts.map((x,i)=>[x.id,int(inputs[i].value())])),evidence:proof.value().trim()};
    clear();const version=step;
    try{
     const plan=await repository.history(body,signal);
     if(version!==step||!editor.isConnected)return;
     if(!plan?.historical||!plan.stamp||plan.batch!==batch.id||plan.output.before!==plan.output.after)throw Error('Reopen Manufacturing to review this build.');
     preview.append(el('h3','Confirm stock and costs'),el('p',plan.quantity+' originally made · '+plan.used+' used · '+plan.remaining+' left from this entry'),
      ...plan.parts.map(x=>el('p',x.name+' · '+x.before+' → '+x.after+' loose (−'+x.take+')')),
      el('strong',target.name+' stays at '+plan.output.before+' · £'+(plan.unitMicro/1e6).toFixed(6)+' each for the '+plan.remaining+' remaining'),
      el('p','Past sales, previously consumed costs and purchase reviews stay unchanged.'));
     const ack=field('I checked the recipe and loose counts. These inputs have not already been deducted.',{type:'checkbox'});
     const commit=button('Deduct parts and link costs',()=>{
      if(version!==step||!ack.value()||mutation)return;
      void write('historicalBuild',{...body,stamp:plan.stamp,confirm:true},'Earlier build reconciled. Finished count preserved.',()=>go('manufacturing',{output:target.id,done:true}));
     },true);
     commit.disabled=true;ack.i.onchange=()=>{commit.disabled=!ack.value();};
     preview.append(ack.wrap,actions(commit,button('Back',clear)));
    }catch(e){if(version===step&&editor.isConnected)preview.append(el('p',e.message,'error'));}
   });
   let step=0;function clear(){step++;preview.replaceChildren();}
   editor.addEventListener('input',clear);editor.addEventListener('change',clear);
   choice.i.onchange=()=>{
    const b=eligible.find(x=>x.id===choice.value());
    info.textContent=b?'Original entry '+b.id+' · '+(b.notes||b.evidence||'No note')+' · '+(b.quantity-b.remaining)+' already used. Check these against your build records.':'';
   };
   editor.insertBefore(info,editor.querySelector('.actions'));
   content.append(editor,preview,button('Count parts and finished stock',()=>go('stocktakes',{componentIds:[target,...parts].map(x=>x.id).join(',')})));
  }catch(e){if(seq===ticket&&detail.isConnected)content.replaceChildren(el('p',e.message,'error'));}
 };
 return detail;
}
