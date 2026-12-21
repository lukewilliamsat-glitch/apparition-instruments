// Compare likely catalogue overlaps without joining identities or adding balances.
function similarities(rows){
 const groups=new Map();
 for(const r of rows){
  const name=String(r.name||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const brand=name.match(/^(cts|alpha|bourns)/)?.[1],value=name.match(/[ab]\d+k/)?.[0];
  let key=name;
  if(brand&&value){
   const style=name.includes('pushpull')?'pushpull':name.includes('mini')?'mini':'standard';
   const shaft=name.includes('short')?'short':name.includes('long')?'long':'';
   key=[brand,value,style,style==='pushpull'?shaft:''].join('-');
  }
  if(!key)continue;
  key=r.category+'|'+key;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(r);
 }
 return [...groups.values()].filter(g=>g.length>1&&g.some(x=>x.physical>0));
}
async function integrity(signal){
 const box=section('Stock health','Check inventory, cost evidence and previous corrections. Refreshes every five minutes while this page is visible.');
 box.classList.add('v-health');
 const output=el('div'),statusLine=el('p'),run=button('Check now',scan);
 statusLine.setAttribute('role','status');box.append(actions(run,statusLine),output);
 let busy=false;
 async function scan(){
  if(busy||signal.aborted)return;
  busy=run.disabled=true;statusLine.textContent='Checking all pages…';
  try{
   const [rows,report]=await Promise.all([collectPages(page=>read('inventory',page,signal),'component_id',signal),
    repository.checks(signal).catch(e=>({unavailable:e.message}))]);
   if(signal.aborted)return;
   const s=costSnapshot(rows),count=s.units+s.untracked,checked=report&&!report.unavailable;
   const tracked=rows.filter(r=>['complete','gap'].includes(classifyStock(r).state)&&r.known_units>0);
   const value=tracked.every(r=>whole(r.pool.knownValueMinor))?tracked.reduce((v,r)=>v+r.pool.knownValueMinor,0):null;
   const panel=el('div',null,'metrics'),items=el('div'),all=el('div');
   for(const [name,v] of [['Cost coverage',s.review?'Review':count?(100*s.costed/count).toFixed(1)+'%':'—'],['Costed units',s.costed],['Known value',value===null?'Review':money(value)],['Missing costs',s.missing],['Outside tracking',s.untracked],['Check balances',s.review]]){
    const cell=el('div');cell.append(el('span',name),el('b',v));panel.append(cell);
   }
   all.append(panel,el('p',rows.length+' records including inactive stock. Known value excludes unpriced units and disputed balances.'),
    actions(button('Review acquisition gaps',()=>go('review')),button('Review earlier builds',()=>go('manufacturing'))));
   const inactive=new Set(report?.inactive||[]);
   const outside=s.items.filter(x=>x.state==='untracked').map(x=>x.row);
   const task=(title,info,children,expanded=false)=>{
    const d=el('details'),summary=el('summary',title);d.open=expanded;d.append(summary,el('p',info),...children);items.append(d);
   };
   const countGroup=group=>button('Count selected stock',()=>go('stocktakes',{componentIds:group.map(x=>x.component_id).join(',')}));
   const untracked=checked?outside.filter(r=>!inactive.has(r.component_id)):outside;
   if(outside.length)task('Outside tracking · '+outside.length+' records',checked?'Check current stock separately from archived records. Count only what you have on hand.':'Review each component before counting.',[
    ...(checked&&untracked.length&&untracked.length<=50?[actions(button('Count active records ('+untracked.length+')',()=>go('stocktakes',{componentIds:untracked.map(x=>x.component_id).join(',')})))]:[]),
    ...outside.map(r=>actions(el('span',r.name+' · '+r.physical+(inactive.has(r.component_id)?' · Inactive':'')),button('Count '+r.sku,()=>go('stocktakes',{componentIds:r.component_id}))))]);
   const pairs=similarities(rows);
   if(pairs.length)task('Similar components · '+pairs.length+(pairs.length===1?' group':' groups'),'Compare manufacturer references, shaft lengths and stock first. Choose the correct record for future purchases. Retire a redundant record only after checking any orders, kits and mappings.',pairs.map(g=>{
    const block=el('article');
    for(const r of g)block.append(actions(linkTo(r.name+' · '+r.sku,'/admin/?edit=component&component='+encodeURIComponent(r.component_id)),
     el('span',r.physical+' on hand'+(inactive.has(r.component_id)?' · Inactive':'')),button('Movements',()=>go('movements',{componentId:r.component_id}))));
    block.append(countGroup(g));return block;
   }));
   if(!checked)items.prepend(el('p',report?.unavailable||'Extended checks unavailable.','error'));
   else{
    const {movementErrors,receiptErrors,orderCount,reviewCount,market}=report;
    all.append(el('p','Movement discrepancies · '+movementErrors+'   /   Receipt discrepancies · '+receiptErrors,movementErrors||receiptErrors?'error':'badge'));
    if(movementErrors||receiptErrors)task('Check ledger differences','First 30 affected records per list',[
     ...report.movementIds.map(id=>button('Movements · '+id,()=>go('movements',{componentId:id}))),
     ...report.receiptRefs.map(ref=>button('Review · '+ref,()=>go('purchases',{q:ref})))],true);
    if(reviewCount)task('Purchase corrections · '+reviewCount,'Review previously used costs in purchase history. Recording an outcome leaves sales unchanged.',report.reviews.map(r=>actions(
     button('Review '+r.ref,()=>go('purchases',{q:r.ref})),el('span',money(r.amount)+' previously used cost change'))),true);
    task('Order costs · '+orderCount+' flagged','Latest 30 exceptions. Verify the underlying order and invoice before classifying tests or saving a cost.',report.orders.map(o=>actions(
     linkTo(o.ref,'/admin/orders/?id='+encodeURIComponent(o.id)),el('span',o.issue),button('Cost evidence',()=>go('costs',{orderId:o.id})))),orderCount>0);
    all.append(actions(linkTo('Open marketplace reviews · '+market,'/admin/marketplace/')));
   }
   const prior=[...output.querySelectorAll('details')];
   const focused=document.activeElement;
   const remember=output.contains(focused)&&focused.textContent;
   for(const d of items.querySelectorAll('details')){
    const same=prior.find(x=>x.firstChild.textContent===d.firstChild.textContent);
    if(same)d.open=same.open;
   }
   output.replaceChildren(all,items);
   if(remember)([...output.querySelectorAll('summary,a,button')].find(x=>x.textContent===remember)||run).focus({preventScroll:true});
   statusLine.textContent='Checked '+new Date().toLocaleTimeString('en-GB');
  }catch(e){if(!signal.aborted){statusLine.textContent='Check failed';output.replaceChildren(el('p',e.message,'error'));}}
  finally{busy=run.disabled=false;}
 }
 await scan();
 if(!signal.aborted){
  const timer=setInterval(()=>{if(!document.hidden)void scan();},300000);
  signal.addEventListener('abort',()=>clearInterval(timer),{once:true});
 }
 return [box];
}
