 async function acquisitionReview(signal){
  const scan=(view,filter,id)=>collectPages(p=>read(view,{...filter,...p},signal),id,signal);
  const rows=await scan('inventory',{},'component_id'),summary=costSnapshot(rows);
  const box=section('Acquisition review','All inventory pages, including inactive components. Tracked totals exclude unenrolled stock and records awaiting reconciliation.');
  box.classList.add('ledger');
  const metrics=el('div',null,'metrics');
  for(const [label,value] of [['Tracked units',summary.units],['Costed units',summary.costed],['Missing costs',summary.missing],['Outside tracking',summary.untracked],['Rows to reconcile',summary.review]]){
   const item=el('div');item.append(el('span',label),el('b',value));metrics.append(item);
  }
  const search=field('Find by component or SKU',{type:'search'}),scope=field('Review category',{options:[
   ['all','All exceptions'],['gap','Missing costs'],['incoming','With open purchases'],['untracked','Outside tracking'],['check','Reconcile first']]});
  const toolbar=group(search.wrap,scope.wrap),list=el('div'),counter=el('p');
  counter.setAttribute('role','status');toolbar.classList.add('ledger-search');
  toolbar.append(button('Refresh evidence',()=>refresh()));
  box.append(metrics,toolbar,counter,list);
  const current=async id=>{
   const stock=await read('inventory',{componentId:id,limit:1},signal);
   if(stock.length!==1||stock[0].component_id!==id)throw Error('Inventory changed. Refresh the review.');
   return stock[0];
  };
  let openPurchases;
  async function outstanding(){
   const orders=(await Promise.all(['ordered','partial'].map(status=>scan('purchases',{status},'id')))).flat();
   if(new Set(orders.map(x=>x.id)).size!==orders.length||orders.length>50)throw Error('Open Procurement to review the current purchases.');
   const results=[];
   for(const order of orders){
    signal.throwIfAborted();
    const lines=await read('purchaseLines',{id:order.id},signal);
    if(!Array.isArray(lines)||!lines.length||new Set(lines.map(x=>x.id)).size!==lines.length||
      lines.some(x=>!keyOk(x.id)||!keyOk(x.component_id)||!whole(x.received)||!whole(x.quantity)||x.quantity<x.received)||
      lines.reduce((n,x)=>n+x.quantity,0)!==order.ordered_qty||lines.reduce((n,x)=>n+x.received,0)!==order.received_qty)
      throw Error('Purchase quantities changed. Refresh the review.');
    for(const line of lines)if(line.quantity>line.received)results.push({order,line});
   }
   return results;
  }
  async function inspect(item,body){
   const id=item.row.component_id;
   const loading=el('p','Checking stock history…');
   body.replaceChildren(loading);
   try{
    const [stock,batches]=await Promise.all([current(id),scan('batches',{componentId:id},'id')]);
    if(signal.aborted||!loading.isConnected)return;
    if(stock.revision!==item.row.revision||stock.physical!==item.count||stock.known_units!==item.known||
     classifyStock(stock).state!=='gap'||batches.some(b=>b.component_id!==id||!whole(b.quantity)||!whole(b.remaining)||b.remaining>b.quantity)||
     batches.reduce((n,b)=>n+b.remaining,0)!==item.count||
     batches.reduce((n,b)=>n+(b.cost_minor===null?b.remaining:0),0)!==item.gap)
     throw Error('Stock or cost coverage changed. Refresh the review.');
    const entries=batches.filter(b=>b.cost_minor===null&&b.remaining>0);
    const lines=el('div');lines.append(el('h3','Where the gap came from'));
    for(const b of entries){
     const reason=b.quantity!==b.remaining?'Partly used. Review the original quantity.':b.measured?'Measured units require review.':
      unusedSource(b,id)?'Untouched entry. Verify the source and date.':'Check the source record.';
     lines.append(el('p',(b.origin==='opening'?'Opening stock':b.origin==='adjustment'?'Stock adjustment':'Other stock')+
      ' · '+b.remaining+' of '+b.quantity+' left · '+reason));
    }
    if(entries.some(b=>b.origin==='opening'))lines.append(el('p','For opening stock, use evidence for the full original quantity, including units already used.'));
    if(stock.available!==stock.physical)lines.append(el('p','Stock is held. Resolve reservations before linking costs.'));
    if(stock.incoming>0){
     openPurchases??=outstanding();
     const matches=(await openPurchases).filter(x=>x.line.component_id===id);
     if(signal.aborted||!loading.isConnected)return;
     if(matches.reduce((n,x)=>n+x.line.quantity-x.line.received,0)!==stock.incoming)throw Error('Incoming quantity changed. Refresh the review.');
     lines.append(el('h3','Open purchases'),el('p','Outstanding quantities can include deliveries already counted. Match the invoice and original delivery before linking.'));
     for(const {order,line} of matches){
      const bound=estimateLink(stock,batches,line);
      const record=el('div',null,'ledger-match');
      record.append(el('strong',order.reference+' · '+order.supplier+' · '+order.purchase_date),
       el('p',line.received+' of '+line.quantity+' received · '+(line.quantity-line.received)+' outstanding'));
      if(bound){
       record.append(el('p','Up to '+bound.max+' units from one entry. At that quantity, '+bound.left+' would still lack costs. Physical stock stays at '+item.count+'.'),
        button('Review counted stock',()=>purchaseDetail(record,order,{line,stock}),true));
      }else record.append(el('p','No untouched source available for this line. Check stock history before making any adjustment.'));
      lines.append(record);
     }
    }else lines.append(el('p','No outstanding purchase quantity recorded for this component.'));
    body.replaceChildren(lines);
   }catch(e){
    if(!signal.aborted&&loading.isConnected)body.replaceChildren(el('p',e.message||'Evidence unavailable. Refresh the review.','error'),button('Retry review',()=>refresh()));
   }
  }
  function renderList(){
   const term=search.value().trim().toLowerCase(),key=scope.value();
   const visible=summary.items.filter(i=>(key==='all'||key===i.state||key==='incoming'&&i.row.incoming>0)&&
    [i.row.sku,i.row.name,i.row.component_id].join(' ').toLowerCase().includes(term));
   counter.textContent=visible.length+' of '+summary.items.length+' components needing review · '+rows.length+' inventory records checked';
   list.replaceChildren();
   if(!visible.length)list.append(el('p',summary.items.length?'No exceptions match these filters.':'No acquisition gaps found.'));
   for(const item of visible){
    const r=item.row,card=el('article'),info=el('div'),body=el('div');
    info.append(el('small',r.sku||r.component_id),el('h3',r.name));
    const label=item.state==='gap'?item.gap+' without cost':item.state==='check'?'Reconcile first':item.count+' outside tracking';
    info.append(el('strong',label));
    if(item.state==='gap'){
     const bar=el('progress');bar.max=item.count;bar.value=item.known;
     bar.setAttribute('aria-label',r.name+' units costed');
     info.append(bar,el('span',item.known+' of '+item.count+' costed · '+r.incoming+' outstanding on purchases'));
    }else info.append(el('span',item.state==='check'?'Check quantities and reservations before assigning costs.':'Confirm this component is still in use before enrolling it.'));
    const controls=actions();
    if(item.state==='gap'){
     const show=button('Inspect evidence',()=>{
      if(body.hidden){body.hidden=false;show.textContent='Close evidence';show.setAttribute('aria-expanded','true');void inspect(item,body);}
      else{body.hidden=true;show.textContent='Inspect evidence';show.setAttribute('aria-expanded','false');body.replaceChildren();}
     },true);
     show.setAttribute('aria-expanded','false');controls.append(show);
    }
    controls.append(button('View stock',()=>go('inventory',{componentId:r.component_id})));
    if(item.state!=='untracked')controls.append(button('View batches',()=>go('batches',{componentId:r.component_id})));
    body.hidden=true;body.className='ledger-detail';card.append(info,controls,body);list.append(card);
   }
  }
  search.i.addEventListener('input',renderList);scope.i.addEventListener('change',renderList);renderList();
  return [box];
 }
