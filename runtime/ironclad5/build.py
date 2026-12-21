from pathlib import Path
from hashlib import sha256
import subprocess
src=Path('runtime/ironclad5')
root=Path('static/admin/ironclad')
subprocess.run(['sha256sum','-c','runtime/ironclad4/files.sha256'],check=True)
s=(root/'app.mjs').read_text()
def replace(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
def span(a,b,v):
 start=s.rindex(a)
 replace(s[start:s.index(b,start)],v+'\n')
replace("const names={overview:", "const names={health:'Stock health',overview:")
replace("overview:['Overview'],inventory:", "overview:['Overview'],health:['Stock health'],inventory:")
replace("const renderers={overview,manufacturing,", "const renderers={overview,health:integrity,manufacturing,")
replace("box.append(actions(button('Review costs across all pages'", "box.append(actions(button('Stock health and duplicates',()=>go('health')),button('Review costs across all pages'")
replace("function drawNav(){",'\n'.join((src/f).read_text() for f in ['receipt.mjs','health.mjs','history.mjs'])+'\nfunction drawNav(){')
replace("draft?'Preview correction'","draft?'Review changes'")
replace('"Confirm void"', '"Confirm cancellation"')
replace("voiding?'Void '+draft.reference+'?'", "voiding?'Cancel purchase '+draft.reference+'?'")
span("    const danger=el('details',null,'advanced-correction');","  }\n  syncTax();","""    const cancel=button('',()=>reviewEdit({operation:'void',id:draft.id,revision:draft.revision,reason:reason.value()}).catch(report));
    cancel.className='v-bin';cancel.title='Cancel entire purchase';cancel.setAttribute('aria-label',cancel.title);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d','M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7');
    svg.append(path);cancel.append(svg);footer.append(cancel);""")
replace("const items=record.lines;","""const items=record.lines;
   if(record.header.id!==r.id||record.header.revision!==r.revision)throw Error('Purchase changed. Refresh the purchases list.');""")
span("    const ref=field('Delivery receipt reference'", "    const historical=el", """    const lineFields=items.filter(l=>(!focus||l.id===focus.line.id)&&l.quantity>l.received).map(l=>({
     l,q:field('Receive '+(l.name||l.component_id),{type:'number',min:0,maxValue:l.quantity-l.received,step:1,inputMode:'numeric'}),
     lot:field('Lot · '+(l.name||l.component_id),{max:100})
    }));
    if(!focus&&lineFields.length)deliveryForm(record.header,lineFields,s);""")
replace("value:r.reference+' / counted'", "value:receiptRef(record.header,'COUNT')")
replace("if(change.impact.consumedUnits){","if(change.impact.consumedUnits){\n     audit.open=!change.reconciliation;")
replace("const disposition=field('Outcome',{options:[['reviewed'", "const disposition=field('Outcome',{required:true,options:[['','Choose a reviewed outcome'],['reviewed'")
replace("const report=e=>message(e instanceof Error?e.message:String(e),true);","""const report=e=>{
  message(e instanceof Error?e.message:String(e),true);
  if(status.isConnected)status.scrollIntoView({block:'nearest'});
 };""")
replace("el('summary',date+' · '+h.output.name", "el('summary',(h.historical?'Earlier build linked · ':'')+date+' · '+h.output.name")
replace("desk.append(formNode,el('p','Missing a part?", """const hint=suggestion(components,id);
   if(!r&&hint){
    const selected=[part(hint.cap),...(hint.res?[part(hint.res)]:[])];
    desk.append(el('p','Suggested recipe · '+selected.map(x=>x.name+' ('+x.sku+')').join(' + ')),
      button('Use suggested parts',()=>{
       cap.i.value=hint.cap;res.i.value=hint.res;single.i.checked=!hint.res;sync();
       cap.i.focus();
      }));
   }
   desk.append(formNode,el('p','Missing a part?""")
replace("desk.append(recipe,editor,preview", "desk.append(recipe,previousBuild(part(id),r,parts,signal),editor,preview")
replace("    const controls=actions();","""    const controls=actions();
    if(r.category==='treble-bleeds')controls.append(button('Review build',()=>go('manufacturing',{output:r.component_id})));
    if(item.state==='untracked')controls.append(button('Count this stock',()=>go('stocktakes',{componentIds:r.component_id})));""")
repo=(root/'repository.mjs').read_text()
def update(a,b):
 global repo
 assert repo.count(a)==1
 repo=repo.replace(a,b)
# Read bounded error JSON separately. Preserve the original HTTP status and never
# treat the error body as a successful operation or surface database internals.
update("boundedJSON(r,4000", "boundedJSON(new Response(r.body,{headers:r.headers}),4000")
update("value?.message&&String(value.message).length<270?value.message:", """value?.code==='P0001'&&typeof value.message==='string'&&value.message.length<270?value.message:""")
update("if(value?.code==='40001')","""if(['history','checks'].includes(kind)&&(r.status===404||value?.code==='PGRST202'))throw Error('Extended checks and earlier builds await database activation.');
   if(['receive','receiveCounted'].includes(body.p_action)){
    if(value?.code==='23505'&&String(value?.message).includes('receipts_po_id_reference_key'))
     throw Error('This delivery reference is already on the purchase. Reopen the order and check the received quantities before adding anything else.');
    if(/exceeds outstanding|outstanding purchase|no rows|stale/i.test(value?.message||''))throw Error('The outstanding balance changed. Reopen this purchase and check what remains.');
    if(r.status>=500)throw Error('Delivery status uncertain. Check the received quantities before retrying.');
   }
   if(value?.code==='40001')""")
update("return {foundry:", """return {checks:signal=>rpc('checks',{},signal),history:(p_body,signal)=>rpc('history',{p_body,p_request:null},signal),foundry:""")
update("if(action==='foundrySave'", """if(action==='historicalBuild')return rpc('history',{p_body:payload,p_request:id});
   if(action==='foundrySave'""")
replace("}catch(e){if(!ended)report(e);}", """}catch(e){if(!ended)report(['receive','receiveCounted','historicalBuild'].includes(op)&&['AbortError','TimeoutError','TypeError'].includes(e.name)?
    Error('The result is uncertain. Reopen the purchase or build history and check stock before trying again.'):e);}""")
css=(root/'armoury.css').read_text()+'\n'+(src/'ui.css').read_text()
rev='ledger-'+sha256((s+css+repo).encode()).hexdigest()[:16]
for f in ['index.html','entry.mjs']:
 p=root/f
 data=p.read_text()
 assert 'ledger-6c715a23ca608e6d' in data
 p.write_text(data.replace('ledger-6c715a23ca608e6d',rev))
for name,data in [('app.mjs',s),('armoury.css',css),('repository.mjs',repo)]:
 (root/name).write_text(data)
