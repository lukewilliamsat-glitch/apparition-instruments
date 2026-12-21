function receiptRef(order,kind='IN'){
 const prefix=String(order.reference||'PO').replace(/[^a-z0-9_-]/gi,'').slice(0,40)||'PO';
 return prefix+'-'+kind+'-R'+int(order.revision)+'-'+String(order.id).slice(0,8);
}
function deliveryForm(order,fields,box){
 const ref=field('Delivery receipt reference',{required:true,max:100,value:receiptRef(order)});
 const notes=field('Receipt notes');
 const live=el('p',null,'cost-summary'),lots=el('details'),more=el('details');
 live.setAttribute('role','status');
 const receive=form('Receive delivery','Only enter loose stock arriving now. For parts already counted, use the historical option below.',[],'Review delivery',async()=>{
  const lines=receiptLines(fields),reference=ref.value().trim();
  if(!reference)throw Error('Enter a delivery reference.');
  const payload={id:order.id,reference,notes:notes.value(),lines};
  const ticket=++version;
  const latest=await repository.purchaseRead(order.id,request.signal);
  if(!receive.isConnected||ticket!==version)return;
  if(!same(latest))throw Error('The purchase changed. Reopen it to check outstanding quantities.');
  const dialog=el('dialog'),total=lines.reduce((n,x)=>n+x.quantity,0);
  dialog.append(el('h2','Add '+total+(total===1?' unit':' units')+' to stock?'),el('p','Purchase '+order.reference+' · '+reference));
  for(const x of lines){
   const line=fields.find(y=>y.l.id===x.lineId).l;
   dialog.append(el('p','+'+x.quantity+' × '+line.name+(x.lot?' · Lot '+x.lot:'')+' · '+money(receiptCost(line,x.quantity))));
  }
  dialog.append(el('strong','Exclude anything already counted or used in builds.'),actions(
   button('Back',()=>dialog.close()),button('Confirm delivery',async()=>{
    if(version!==ticket||mutation)return;
    const current=++version;dialog.close();
    try{
     const saved=await repository.purchaseRead(order.id,request.signal);
     if(version!==current||!receive.isConnected)return;
     if(!same(saved))throw Error('This purchase has changed. Reopen it before receiving more stock.');
    }catch(e){if(receive.isConnected)report(e);return;}
    void write('receive',payload,'Delivery recorded. Physical stock updated.');
   },true)));
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  receive.append(dialog);dialog.showModal();
 });
 function same(record){
  return record?.header?.id===order.id&&record.header.revision===order.revision&&
   ['ordered','partial'].includes(record.header.state)&&fields.every(({l})=>{
    const fresh=record.lines.find(x=>x.id===l.id);
    return fresh&&['component_id','quantity','received','merchandise_minor','allocation_minor'].every(k=>fresh[k]===l[k]);
   });
 }
 let version=0;
 function update(){
  version++;receive.querySelector('dialog')?.remove();
  let units=0,total=0;
  for(const {l,q} of fields){
   const n=Number(q.value()),cost=n?receiptCost(l,n):0;
   if(!whole(n)||q.i.validity.badInput||cost==null){live.textContent='Check quantities against the outstanding balance.';return;}
   units+=n;total+=cost;
  }
  live.textContent='Stock increase  +'+units+(units===1?' unit':' units')+' · '+money(total);
 }
 const fill=button('Fill outstanding',()=>{for(const {l,q} of fields)q.i.value=String(l.quantity-l.received);update();});
 const clear=button('Clear quantities',()=>{for(const {q,lot} of fields){q.i.value='';lot.i.value='';}update();});
 const lines=table(['Component','Ordered','Received','Due','Add now'],fields.map(({l,q})=>{
  const item=el('div');item.append(el('strong',l.name),el('small',l.sku||l.component_id));
  return [item,l.quantity,l.received,l.quantity-l.received,q.i];
 }));
 lines.classList.add('receipt-lines');
 for(const td of lines.querySelectorAll('td'))td.dataset.title=lines.querySelectorAll('th')[td.cellIndex].textContent;
 lots.append(el('summary','Manufacturer lots (optional)'),group(...fields.map(x=>x.lot.wrap)));
 more.append(el('summary','Receipt reference and notes'),el('p','A new reference is generated for each delivery. Keep it for retries.'),group(ref.wrap,notes.wrap));
 ref.i.oninvalid=()=>{more.open=true;};
 receive.querySelector('.form-grid').replaceWith(actions(fill,clear),lines,lots,more,live);
 receive.addEventListener('input',update);update();
 box.append(receive);
}
