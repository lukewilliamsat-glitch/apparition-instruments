import {buildTrace} from './trace.mjs?build=grand1';
const purchaseChargeNames={...originalNames,freight:'Delivery',duty:'Customs duty',nonRecoverableTax:'VAT added separately',extra:'Other fees',credit:'Discount or credit'};
import {whole,keyOk,collectPages,classifyStock,costSnapshot} from './stock-read.mjs?build=grand1';
function unusedSource(b,component){
 return !String(b.evidence||'').startsWith('Foundry ')&&keyOk(b.id)&&(!b.component_id||b.component_id===component)&&
  ['opening','adjustment'].includes(b.origin)&&b.cost_minor===null&&b.remaining===b.quantity&&
  whole(b.quantity)&&b.quantity>0&&b.measured===0&&!b.receipt_ref&&!b.purchase_ref;
}
function estimateLink(stock,batches,line){
 const c=classifyStock(stock);
 if(c.state!=='gap'||c.held||!keyOk(line.id)||line.component_id!==stock.component_id||
  !whole(line.quantity)||!whole(line.received)||line.quantity<=line.received)return null;
 const sources=batches.filter(b=>b.component_id===stock.component_id&&unusedSource(b,stock.component_id));
 const max=Math.min(c.gap,line.quantity-line.received,Math.max(0,...sources.map(x=>x.remaining)));
 return max?{max,left:c.gap-max}:null;
}
function receiptCost(line,qty){
 const {quantity,received,merchandise_minor:goods,allocation_minor:extra}=line;
 if(!whole(quantity)||quantity===0||!whole(received)||!whole(qty)||qty===0||qty>quantity-received||
  !whole(goods)||!Number.isSafeInteger(extra)||!whole(goods+extra))return null;
 const allocated=n=>BigInt(goods+extra)*BigInt(n)/BigInt(quantity);
 return Number(allocated(received+qty)-allocated(received));
}

import {categories} from '../data.mjs?build=sentinel77a-c1';
const categoryOptions=empty=>[['',empty],...Object.entries(categories)];
import {adjustmentPayload,unenrolledIds} from './return-review.mjs?build=nexus-restoration';
import {acquisitionCoverage,gapCount} from './acquisition-coverage.mjs?build=watchtower-a';
import {postageAmount,purchaseUnitText,purchaseChargeNames as originalNames} from './purchase-costs.mjs?build=marketplace116a';
import {money,pence,statistics,toOhms,resistance,matchUnits,measuredToleranceBp,allocateShared,purchaseLineCosts} from './model.mjs?build=nocturne89-nexus';
const names={health:'Stock health',overview:'Overview',manufacturing:'Manufacturing',inventory:'Inventory Command',review:'Acquisition review',suppliers:'Suppliers',planning:'Purchase planner',purchases:'Procurement',batches:'Acquisition batches',measurements:'Measurements',sets:'Matched sets',stocktakes:'Stocktake',movements:'Movements',costs:'Order cost evidence'};
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const group=(...children)=>{const d=el('div',null,'form-grid');d.append(...children);return d;};
const field=(label,{type='text',value='',required=false,options,inputMode,max=300,min,step,maxValue}={})=>{
 const wrap=el('label',label),i=el(options?'select':'input');i.setAttribute('aria-label',label);
 if(options)for(const [k,t] of options){const o=el('option',t);o.value=k;i.append(o);}
 else{i.type=type;if(type!=='number')i.maxLength=max;if(inputMode)i.inputMode=inputMode;if(min!=null)i.min=String(min);if(step!=null)i.step=String(step);if(maxValue!=null)i.max=String(maxValue);}
 if(type==='checkbox')i.checked=Boolean(value);else i.value=value??'';
 i.required=required;wrap.append(i);return {wrap,i,value:()=>type==='checkbox'?i.checked:i.value};
};
const button=(text,fn,primary=false)=>{const b=el('button',text,primary?'primary':'');b.type='button';b.addEventListener('click',fn);return b;};
const section=(title,text)=>{const s=el('section');s.append(el('h2',title));if(text)s.append(el('p',text));return s;};
const actions=(...children)=>{const x=el('div',null,'actions');x.append(...children);return x;};
function table(headers,rows,empty='No matching records.'){
 const w=el('div',null,'table-wrap');if(!rows.length){w.append(el('p',empty));return w;}
 w.tabIndex=0;w.setAttribute('role','region');w.setAttribute('aria-label','Scrollable records');
 const t=el('table'),thead=el('thead'),head=el('tr'),body=el('tbody');for(const h of headers){const th=el('th',h);th.scope='col';head.append(th);}
 thead.append(head);t.append(thead,body);
 for(const values of rows){const tr=el('tr');for(const v of values){const td=el('td');if(v instanceof Node)td.append(v);else td.textContent=v??'Unknown';tr.append(td);}body.append(tr);}
 w.append(t);return w;
}
const int=(n,lo=0,hi=9007199254740991)=>{if(!/^\d+$/.test(String(n))||!Number.isSafeInteger(+n)||+n<lo||+n>hi)throw Error('Enter a valid whole quantity.');return +n;};
function receiptLines(fields){
 const lines=[];
 for(const {l,q,lot} of fields){
  const raw=q.value().trim().replace(/\.0+$/,''), left=Number(l.quantity)-Number(l.received);
  const label=l.name||l.component_id;
  const fail=msg=>{q.i.focus();throw Error(label+' — '+msg)};
  if(!Number.isSafeInteger(left)||left<1||left>100000)fail('reload the purchase to check its outstanding balance.');
  if(raw===''||/^0+$/.test(raw)){
   if(lot.value().trim())fail('enter a quantity for this lot or clear the lot.');
   continue;
  }
  if(!/^[0-9]+$/.test(raw)||!Number.isSafeInteger(Number(raw))||Number(raw)>left)
   fail('enter 1 to '+left+' whole units for this delivery. Already received '+l.received+' of '+l.quantity+'.');
  lines.push({lineId:l.id,quantity:Number(raw),lot:lot.value()});
 }
 if(!lines.length)throw Error('Enter a positive receipt quantity on at least one line.');
 return lines;
}
const qtyText=n=>Number(n||0).toLocaleString('en-GB');
export function mountArmoury(root,repository,{fixture=false}={}){
 const location=root.ownerDocument.location;
 const params=new URLSearchParams(location.search);
 let view=location.hash==='#suppliers'?'suppliers':Object.hasOwn(names,params.get('view'))?params.get('view'):'inventory';
 let offset=0,filter=view==='inventory'&&params.get('status')==='low'?{status:'low'}:{},request,epoch=0,ended=false,pendingId=null,mutation=false;
 if(['inventory','batches','movements','sets'].includes(view)&&params.get('component'))filter={componentId:params.get('component').slice(0,160)};
 if(view==='stocktakes'&&params.get('component'))filter={componentIds:params.get('component').slice(0,160)};
 if(view==='purchases'&&params.get('q')?.trim())filter={q:params.get('q').trim().slice(0,80)};
 if(view==='manufacturing'&&params.get('output'))filter={output:params.get('output').slice(0,160)};
 const head=el('header',null,'top'),identity=el('div'),nav=el('nav'),note=el('p',null,'badge'),status=el('p'),area=el('div');
 const title=el('h1','IRONCLAD');identity.append(el('p','COMMAND / WORKSHOP','kicker'),title,el('p','Stock, purchases and finished builds.'));
 head.append(identity);
 {const a=el('a','Edit components & catalogue stock');a.href='/admin/';head.append(a);const calc=el('a','Landed cost calculator');calc.href='/admin/ironclad/calculator/';head.append(calc);}
 nav.setAttribute('aria-label','Armoury workspaces');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 root.replaceChildren(head,nav,status,area);
 // Inserted inside the existing authenticated Armoury mount. Reuse its forms,
// cancellation lifecycle, purchase editor and mutation lock.
const groups={
 overview:['Overview'],health:['Stock health'],inventory:['Inventory','review','batches'],
 purchases:['Procurement','planning','suppliers'],manufacturing:['Manufacturing'],
 stocktakes:['Stock control','movements','measurements','sets','costs']
};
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
    all.append(actions(linkTo('Open marketplace reviews · '+market,'/admin/marketplace/#requires-attention')));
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

function drawNav(){
 nav.replaceChildren();
 const secondary=actions();
 for(const [key,[title,...children]] of Object.entries(groups)){
  const active=key===view||children.includes(view);
  const b=button(title,()=>go(key));
  if(active){
   b.setAttribute('aria-current','page');
   if(children.length)for(const id of [key,...children]){
    const sub=button(id===key?({inventory:'Stock list',purchases:'Purchase orders',stocktakes:'Stocktake'})[key]:id==='batches'?'Cost evidence':names[id],()=>go(id));
    if(id===view)sub.setAttribute('aria-current','page');
    secondary.append(sub);
   }
  }
  nav.append(b);
 }
 if(view==='inventory')secondary.append(button('Stocktake',()=>go('stocktakes')),button('Purchase planner',()=>go('planning')));
 if(secondary.children.length)nav.append(secondary);
}
function stockMenu(...buttons){
 const menu=el('details');
 menu.append(el('summary','Manage'),actions(...buttons));return menu;
}
function linkTo(label,href){const a=el('a',label);a.href=href;return a;}
async function overview(signal){
 const all=await collectPages(p=>read('inventory',p,signal),'component_id',signal);
 const box=section('Workshop overview','All inventory records · '+all.length+' components');
 const actionsList=el('div',null,'f-cards');
 for(const [name,rows,next,filter] of [
  ['Low stock',all.filter(r=>r.suggested>0),'inventory',{status:'low'}],
  ['Awaiting delivery',all.filter(r=>r.incoming>0),'inventory',{status:'incoming'}],
  ['Check balances',all.filter(r=>r.reconciliation),'inventory',{status:'reconciliation'}],
  ['Check costs',all.filter(r=>!['complete','empty'].includes(acquisitionCoverage(r).state)),'review',{}]
 ]){
  const b=button('',()=>go(next,filter));b.append(el('strong',rows.length),el('span',name));actionsList.append(b);
 }
 box.append(actionsList,actions(button('Record a purchase',()=>go('purchases',{editor:'quick'})),button('Make treble bleeds',()=>go('manufacturing'),true),linkTo('Packing queue','/admin/quartermaster/?section=queue')));
 return [box];
}
async function manufacturing(signal,p){
 const box=section('Make treble bleeds','Choose the finished product, then link its parts once. Record only units you have just made.');
 box.classList.add('f-work');
 let data;
 try{data=await repository.foundry('list',{},null,signal);}
 catch(e){
  if(!/PGRST202|Could not find the function|not activated/.test(e.message))throw e;
  box.append(el('p','Manufacturing is awaiting database activation. Purchasing and existing stock remain available.'));
  return [box];
 }
 const {components,recipes,history}=data;
 const part=id=>components.find(c=>c.id===id);
 if(p.output&&part(p.output)?.category!=='treble-bleeds'){
  box.append(el('p','This product is unavailable. Check the recipe and open manufacturing again.'),button('All recipes',()=>go('manufacturing')));
  return [box];
 }
 const choices=category=>[['','Choose a component'],...components.filter(c=>c.category===category).map(c=>[c.id,c.name+' · '+c.sku+' · '+c.available+' available'])];
 const output=field('Finished treble bleed',{options:choices('treble-bleeds'),value:p.output||recipes[0]?.output||''});
 const desk=el('div'),recent=el('details');
 recent.append(el('summary','Recent builds · '+history.length));
 const cost=m=>m==null?'Unknown':new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP',minimumFractionDigits:2,maximumFractionDigits:6}).format(m/1000000);
 for(const h of history){
  const rec=el('details'),date=new Date(h.builtAt).toLocaleString('en-GB',{timeZone:'Europe/London'});
  rec.append(el('summary',(h.historical?'Earlier build linked · ':'')+date+' · '+h.output.name+' × '+h.quantity),el('p','Build '+h.reference+' · Recipe '+h.version+' · '+cost(h.unitMicro)+' each'),
   ...h.parts.map(x=>el('p',x.name+' × '+x.take+' · '+x.waste+' lost · '+cost(x.unitMicro)+' each')),
   el('p',h.note),actions(linkTo('Open ARTIFICER','/admin/artificer/?'+new URLSearchParams({component:h.output.id,...(h.batch?{batch:h.batch}:{})})+'#measurement-bench'),
   button('Movements',()=>go('movements',{componentId:h.output.id})),button('Print label',()=>printLabel(box,[h.output.name,h.output.sku+' × '+h.quantity,date,h.reference]))));
  recent.append(rec);
 }
 recent.open=!!p.done;
 box.append(output.wrap,desk,recent);
 const add=()=>linkTo('Add a raw component','/admin/');
 function show(edit=false){
  desk.replaceChildren();
  const id=output.value(),r=recipes.find(x=>x.output===id);
  if(!id){desk.append(el('p','Choose a product to create or use its recipe.'),add());return;}
  if(!r||edit){
   const cap=field('Capacitor',{options:choices('capacitors'),required:true,value:r?.capacitor||''});
   const res=field('Resistor',{options:choices('resistors'),required:true,value:r?.resistor||''});
   const single=field('Capacitor only',{type:'checkbox',value:!!r&&!r.resistor});
   const sync=()=>{res.i.disabled=res.wrap.hidden=single.value();};
   single.i.onchange=sync;sync();
   const formNode=form(r?'Change recipe':'New recipe','One capacitor and one resistor make one unit. Saving a recipe leaves every count unchanged.',[cap,res,single],'Save recipe',async()=>{
    const body={output:id,version:r?.version||0,capacitor:cap.value(),resistor:single.value()?null:res.value(),capOnly:single.value()};
    await write('foundrySave',body,'Recipe saved. No stock moved.',()=>go('manufacturing',{output:id}));
   });
   if(r)formNode.append(button('Cancel',()=>show()));
   const hint=suggestion(components,id);
   if(!r&&hint){
    const selected=[part(hint.cap),...(hint.res?[part(hint.res)]:[])];
    desk.append(el('p','Suggested recipe · '+selected.map(x=>x.name+' ('+x.sku+')').join(' + ')),
      button('Use suggested parts',()=>{
       cap.i.value=hint.cap;res.i.value=hint.res;single.i.checked=!hint.res;sync();
       cap.i.focus();
      }));
   }
   desk.append(formNode,el('p','Missing a part? Add it as an individual stock item. Leave website sales off for workshop-only parts.'),add());return;
  }
  const parts=[part(r.capacitor),...(r.resistor?[part(r.resistor)]:[])];
  if(parts.some(x=>!x)){desk.append(el('p','A component needs review.'),button('Change recipe',()=>show(true)));return;}
  const max=Math.min(...parts.map(x=>x.available));
  const recipe=el('section',null,'f-recipe');
  recipe.append(el('p','RECIPE '+r.version+'  /  '+part(id).available+' FINISHED AVAILABLE','kicker'),
   el('p','Loose parts for up to '+max+' new units before waste. Check earlier builds first if these parts may already have been used.'),
   el('h3',parts.map(x=>'1 × '+x.name).join('  +  ')),el('p',parts.map(x=>x.sku+' · '+x.available+' available').join('   /   ')),
   button('Change recipe',()=>show(true)));
  const shared=parts.filter(x=>recipes.some(other=>other.output!==id&&[other.capacitor,other.resistor].includes(x.id)));
  for(const x of shared)recipe.append(el('p',x.name+' · '+x.available+' available across all recipes that use this part.'));
  const latest=history.find(h=>h.output.id===id&&!h.historical);
  if(latest){
   const trace=el('div'),at=new Date(latest.builtAt).toLocaleString('en-GB',{timeZone:'Europe/London'});
   const historyLink=button('Stock movements',()=>go('movements',{componentId:id}));
   const message=el('p','Checking recent stock movements…');
   message.setAttribute('role','status');
   trace.append(el('b','Last build · '+at+' · '+latest.quantity+' made'),message,historyLink);
   recipe.append(trace);
   void (async()=>{
    try{
     const rows=await read('movements',{componentId:id,limit:25,offset:0},signal);
     if(signal.aborted||!desk.contains(recipe))return;
     const trail=buildTrace(latest,rows);
     if(!trail)throw Error();
     const state=(label,m)=>label+' '+m.previous+' → '+m.resulting;
     const text=[trail.before&&state('Before build',trail.before),
      'Build '+latest.output.before+' → '+latest.output.after,trail.after&&state('After build',trail.after)].filter(Boolean);
     message.textContent=text.join(' · ');
     if(trail.before||trail.after)trace.insertBefore(el('p','A separate stock change occurred within 15 minutes of this build. Check the movement history and your physical count before making any corrections.'),historyLink);
    }catch{if(!signal.aborted)message.textContent='Check the full movement history for this build.';}
   })();
  }
  const number=(label,value=0)=>field(label,{type:'number',value,min:value,step:1,maxValue:99999,required:true});
  const count=number('Finished quantity',1),lost=number('Capacitors lost'),resLost=number('Resistors lost');
  const note=field('Build note or waste reason',{max:200});
  const preview=el('div');preview.setAttribute('aria-live','polite');
  let seq=0;
  const clear=()=>{seq++;preview.replaceChildren();};
  const inputs=[count,...(parts.length===2?[lost,resLost]:[lost]),note];
  const editor=form('Record a build','Waste is deducted separately and excluded from the finished unit cost.',inputs,'Preview build',async()=>{
   clear();const ticket=seq;
   const draft={output:id,version:r.version,quantity:int(count.value(),1,99999),capWaste:int(lost.value()),resWaste:int(resLost.value()),note:note.value().trim()};
   const plan=await repository.foundry('preview',draft,null,signal);
   if(ticket!==seq||!desk.contains(editor))return;
   preview.append(el('h3','Stock after this build'));
   for(const x of [...plan.parts,plan.output]){
    const line=el('div',null,'f-move'),name=el('div');
    name.append(el('strong',x.name),el('small',x.available+' available · '+cost(x.take?x.unitMicro:plan.unitMicro)+' each'));
    line.append(name,el('b',x.take?'−'+x.take:'+'+plan.quantity),el('span',x.before+' → '+x.after));
    preview.append(line);
   }
   if(plan.max<plan.quantity){
    preview.append(el('p','At most '+plan.max+' units can be made. '+plan.parts.filter(x=>x.take>x.available).map(x=>'Short by '+(x.take-x.available)+' × '+x.name+'.').join(' '),'error'));return;
   }
   const unknown=plan.unitMicro==null;
   const confirm=button('Confirm '+plan.quantity+' made',()=>write('foundryMake',{...draft,stamp:plan.stamp,acceptUnknown:unknown},
    'Build recorded once. Finished stock is ready for sale.',()=>go('manufacturing',{output:id,done:true})),true);
   if(unknown){
    const ack=field('Record finished stock with unknown cost',{type:'checkbox'});
    confirm.disabled=true;ack.i.onchange=()=>{confirm.disabled=!ack.value();};
    preview.append(el('p','At least one input has incomplete acquisition evidence. This build will have unknown cost.'),ack.wrap);
   }else preview.append(el('p','Acquisition cost transferred · '+cost(plan.valueMicro)));
   preview.append(actions(confirm,button('Cancel',clear)));
  });
  editor.addEventListener('input',clear);
  const buy=button('Order parts for this quantity',()=>{
   if(!count.i.reportValidity())return;
   const quantity=Number(count.value());
   go('purchases',{editor:'order',intent:'For '+part(id).sku+' × '+quantity+' · recipe '+r.version,
    raw:parts.map(x=>({component_id:x.id,sku:x.sku,name:x.name,quantity}))});
  });
  desk.append(recipe,previousBuild(part(id),r,parts,signal),editor,preview,actions(buy),el('p','Order the full recipe quantity and adjust lines for stock on hand. Receiving a purchase adds loose parts only.'));
 }
 output.i.onchange=()=>show();show();
 return [box];
}

 const message=(value,error=false)=>{status.textContent=value;status.classList.toggle('error',error);};
 const report=e=>{
  message(e instanceof Error?e.message:String(e),true);
  if(status.isConnected)status.scrollIntoView({block:'nearest'});
 };
 async function write(op,body,label,follow){
  if(mutation||ended)return;mutation=true;
  const stable=JSON.stringify([op,body]);
  if(!pendingId||pendingId.stable!==stable)pendingId={stable,id:crypto.randomUUID()};
  const locked=[...area.querySelectorAll('button:enabled,input:enabled,select:enabled'),...nav.querySelectorAll('button:enabled')];for(const b of locked)b.disabled=true;
  try{
   const result=await repository.write(pendingId.id,op,body);
   if(ended)return;
   pendingId=null;
   if(follow)await follow(result);else await refresh(true);
   if(!ended)message(label+(result.replayed?' Existing receipt returned.':''));
  }catch(e){if(!ended)report(['receive','receiveCounted','historicalBuild'].includes(op)&&['AbortError','TimeoutError','TypeError'].includes(e.name)?
    Error('The result is uncertain. Reopen the purchase or build history and check stock before trying again.'):e);}
  finally{mutation=false;for(const b of locked)if(b.isConnected)b.disabled=false;}
 }
 function form(title,description,fields,submit,callback){
  const f=el('form');f.append(el('h2',title));if(description)f.append(el('p',description));
  f.append(group(...fields.map(x=>x.wrap)));
  const save=el('button',submit,'primary');save.type='submit';f.append(actions(save));
  f.addEventListener('submit',event=>{event.preventDefault();if(mutation)return;try{Promise.resolve(callback()).catch(report);}catch(e){report(e);}});
  return f;
 }
 function go(name,params={}){
  if(ended)return;
  const url=new URL(location.href),linked=url.searchParams.get('component');
  url.hash='';url.search='';url.searchParams.set('view',name);
  if(name==='inventory'&&linked&&linked===params.componentId)url.searchParams.set('component',linked);
  try{
   const history=root.ownerDocument.defaultView.history;
   history.replaceState(name==='inventory'&&view===name?history.state:null,'',url);
  }catch(e){
   // Inventory filtering can continue in memory without changing workspace.
   if(name!=='inventory'||view!==name)throw e;
  }
  view=name;filter=params;offset=0;return refresh();
 }
 function readButton(label,fn){
  const b=button(label,()=>{if(!ended&&b.isConnected&&!b.disabled)return fn();});
  return b;
 }
 const read=(name,p,signal=request.signal)=>repository.read(name,p,signal);
 async function refresh(quiet=false){
  if(ended)return;request?.abort();request=new AbortController();const ticket=++epoch,signal=request.signal;
  drawNav();
  area.replaceChildren(el('p','Loading '+names[view]+'…'));if(!quiet)message('');
  try{
   const render=renderers[view],result=await render(signal,filter);
   if(ticket!==epoch||ended)return;
   area.replaceChildren(...result);
  }catch(e){if(!signal.aborted&&ticket===epoch){area.replaceChildren(el('p','This workspace is unavailable.'));report(e);area.append(readButton('Try again',()=>refresh()));}}
 }
 const pager=rows=>actions(...(offset>0?[readButton('Previous page',()=>{offset=Math.max(0,offset-25);refresh();})]:[]),
 ...(rows.length===25?[readButton('Next page',()=>{offset+=25;refresh();})]:[]),el('small','Page '+(offset/25+1)));
 const defaultPage=p=>({...p,limit:25,offset});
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
    if(r.category==='treble-bleeds')controls.append(button('Review build',()=>go('manufacturing',{output:r.component_id})));
    if(item.state==='untracked')controls.append(button('Count this stock',()=>go('stocktakes',{componentIds:r.component_id})));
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

 const renderers={overview,health:integrity,manufacturing,
 async planning(signal,p){
   const {planner}=await import('./planning.mjs?v=ironclad-vii');
   signal.throwIfAborted();
   const link=new URLSearchParams(location.search);
   return [await planner({repository,signal,go,sku:p.sku??link.get('sku')??'',productId:p.productId??link.get('productId')??''})];
 },
 review:acquisitionReview,
 async inventory(signal,p){
  const [rows,filterSuppliers]=await Promise.all([read('inventory',defaultPage(p),signal),read('suppliers',{limit:100},signal)]),box=section('Inventory overview','Physical is the existing stock count. Available is physical less holds, committed sets and quality exclusions. Incoming stock has not arrived.');
  const missingRates=rows.filter(r=>!r.pool).map(r=>r.component_id);
  const rates=missingRates.length&&repository.weighted?await repository.weighted(missingRates,signal).catch(()=>({})):{}; // backwards-compatible during release
  const rate=r=>r.pool??rates[r.component_id];
  const available=r=>rate(r)?rate(r).available:r.available;
  const totals=el('div',null,'metrics');for(const [label,x] of [['Available',rows.some(r=>available(r)==null)?null:rows.reduce((n,r)=>n+Number(available(r)),0)],['Physical',rows.reduce((n,r)=>n+Number(r.physical),0)],['Incoming',rows.reduce((n,r)=>n+Number(r.incoming),0)],['Reconcile',rows.filter(r=>r.reconciliation).length],['Acquisition gaps',gapCount(rows)]]){
   const b=el('div');b.append(el('span',label+' (page)'),el('b',x==null?'Review':qtyText(x)));totals.append(b);
  }
  const suppliers=filterSuppliers.map(s=>[s.id,s.name]);
  if(p.supplierId&&!suppliers.some(([id])=>id===p.supplierId)){
   suppliers.push([p.supplierId,'Selected supplier (unavailable)']);
  }
  const q=field('Search components',{value:p.q}),cat=field('Category',{value:p.category,options:categoryOptions('All categories')}),stock=field('Stock status',{value:p.status,options:[['','All stock'],['low','Low stock'],['out','Out of stock'],['incoming','Incoming'],['reconciliation','Needs reconciliation']]}),supplier=field('Supplier',{value:p.supplierId,options:[['','All suppliers'],...suppliers]}),measured=field('Measured only',{type:'checkbox',value:p.measured});
  const scope=p.componentId?'Filtered to one component. Clear filters to search all stock.':'';
  const filters=form('Find stock',scope,[q,cat,stock,supplier,measured],'Apply filters',()=>{
   if(!filters.isConnected)return;
   const values={componentId:p.componentId,q:q.value(),category:cat.value(),status:stock.value(),supplierId:supplier.value(),measured:measured.value()};
   return go('inventory',Object.fromEntries(Object.entries(values).filter(([,v])=>v)));
  });
  if(Object.values(p).some(Boolean))filters.querySelector('.actions').append(readButton('Clear filters',()=>go('inventory')));
  box.append(filters,totals);
  box.append(actions(button('Stock health and duplicates',()=>go('health')),button('Review costs across all pages',()=>go('review'))));
  const unenrolled=unenrolledIds(rows);
  if(unenrolled.length)box.append(el('p',unenrolled.length+' component(s) on this page need an opening stock count before acquisition costs can be recorded.'),actions(button('Count unenrolled stock on this page',()=>go('stocktakes',{componentIds:unenrolled.slice(0,50).join(',')}))));
  box.append(table(['Component','Physical','Available','Reserved / allocated / held','Incoming','Reorder','Known value','Acquisition coverage','Weighted average landed cost','Inspect'],rows.map(r=>[
   r.name+' · '+r.sku+' · '+r.stock_unit,qtyText(r.physical),available(r)==null?'Review':qtyText(available(r)),[r.reserved,r.allocated,r.quality_held].map(qtyText).join(' / '),qtyText(r.incoming),r.reconciliation||rate(r)?.reservationIntegrity==='review'||rate(r)?.balanceDelta!==undefined&&rate(r).balanceDelta!==0?'Review':r.suggested??'Not set',
   r.known_value_minor==null?'Unknown':money(r.known_value_minor)+' · '+qtyText(r.known_units)+' covered',
   acquisitionCoverage(r).label,
 rate(r)?.unitMicro==null?'Not available':'£'+(rate(r).unitMicro/1000000).toFixed(4)+' · '+rate(r).costedUnits+'/'+rate(r).units+' costed',
   stockMenu(button('Plan purchase',()=>go('planning',{sku:r.sku,productId:r.component_id})),button('Edit component',()=>{location.href='/admin/?edit=component&component='+encodeURIComponent(r.component_id);} ),button('Cost evidence',()=>go('batches',{componentId:r.component_id})),button('Movements',()=>go('movements',{componentId:r.component_id})),
   button('Count and stock rules',()=>inventoryDetail(box,r)),...(!['complete','empty'].includes(acquisitionCoverage(r).state)?[button('Review acquisition evidence',()=>r.revision==null?inventoryDetail(box,r):go('batches',{componentId:r.component_id}))]:[]))])),pager(rows));return [box];
 },
 async suppliers(signal,p){
  const rows=await read('suppliers',defaultPage(p),signal),box=section('Supplier register','Keep supplier references and contacts separate from catalogue identities. Archived suppliers retain their purchasing history.');
  const name=field('Supplier name',{required:true}),ref=field('Supplier reference'),site=field('Website',{type:'url'}),contact=field('Contact'),location=field('Location'),currency=field('Default currency',{value:'GBP',required:true,max:3}),notes=field('Supplier notes'),q=field('Find supplier',{value:p.q});
  box.append(form('Add supplier','',[name,ref,site,contact,location,currency,notes],'Create supplier',()=>write('supplier',{name:name.value(),reference:ref.value(),site:site.value(),contact:contact.value(),location:location.value(),currency:currency.value().toUpperCase(),notes:notes.value()},'Supplier created.')),
   form('Search suppliers','',[q],'Search',()=>go('suppliers',{q:q.value()})),
   table(['Name / ID','Reference / website','Contact / region','Currency','Purchases','Status','Actions'],rows.map(r=>[
    r.name+' · '+r.id,r.reference+' '+r.site,r.contact+' '+r.location,r.currency,r.purchase_count,r.active?'Active':'Archived',
    actions(button('Purchase history',()=>go('purchases',{supplierId:r.id})),...(r.active?[button('Archive',()=>write('supplierArchive',{id:r.id},'Supplier archived. Purchase history kept.'))]:[]))])),pager(rows));return [box];
 },
 async purchases(signal,p){
  const [rows,allSuppliers]=await Promise.all([p.editor?Promise.resolve([]):read('purchases',defaultPage(p),signal),read('suppliers',{limit:100},signal)]);
  const suppliers=[['','Select a supplier'],...allSuppliers.filter(s=>s.active).map(s=>[s.id,s.name])];
  const box=section('Purchase orders',p.editor?'Review the cost before saving.':'Keep track of what was ordered, what has arrived and what it cost.');
  if(p.editor){
   const record=p.draftId?await repository.purchaseRead(p.draftId,signal):null;
   const draft=record?.header;
   if(p.draftId&&(!draft||draft.state==='cancelled'))throw Error('This purchase is no longer editable.');
   if(p.plan&&!suppliers.some(([id])=>id===p.plan.supplierId))throw Error('Check that this supplier is still active before preparing a purchase.');
   const choices=await read('purchaseChoices',{limit:25,supplierId:draft?.supplier_id||p.plan?.supplierId},signal);
   if(draft&&!suppliers.some(([id])=>id===draft.supplier_id))suppliers.push([draft.supplier_id,allSuppliers.find(s=>s.id===draft.supplier_id)?.name||'Current supplier']);
   box.append(actions(button('Back to purchases',()=>go('purchases'))),purchaseForm(suppliers,choices,{draft,plan:p.plan,lines:record?.lines??p.raw??[],intent:p.intent,payment:record?.payment,quick:p.editor==='quick'}));
   return [box];
  }
  box.append(actions(button('Plan a treble bleed purchase',()=>go('manufacturing'))));
  const q=field('Search purchases',{type:'search',value:p.q,inputMode:'search'}),supplier=field('Filter by supplier',{value:p.supplierId,options:[['','All suppliers'],...allSuppliers.map(s=>[s.id,s.name+(s.active?'':' (archived)')])]}),
    state=field('Purchase status',{value:p.status,options:[['','All statuses'],['draft','Draft'],['ordered','Ordered'],['partial','Partially received'],['received','Received'],['cancelled','Cancelled']]});
  const toolbar=el('form',null,'purchase-toolbar'),submit=el('button','Filter');submit.type='submit';
  toolbar.append(q.wrap,supplier.wrap,state.wrap,submit);
  toolbar.addEventListener('submit',e=>{e.preventDefault();go('purchases',Object.fromEntries(Object.entries({q:q.value(),supplierId:supplier.value(),status:state.value()}).filter(([,v])=>v)));});
  box.append(actions(button('Record purchase & receive stock',()=>go('purchases',{editor:'quick'}),true),button('Create purchase order',()=>go('purchases',{editor:'new'}))),toolbar);
  const summaries=rows.length?await repository.purchaseSummary(rows.map(purchase=>purchase.id),signal):{};
  box.append(table(['Purchase','Supplier','Status','Components','Purchased / received','Component cost','Postage cost','Total purchase cost','Cost per component','Actions'],rows.map(r=>{
   const info=summaries[r.id],postage=postageAmount(r.charges);
   return [r.reference+' · '+(r.purchase_date||'Date unavailable'),r.supplier,r.state,(info?.components||[]).join(' / '),
    qtyText(r.ordered_qty)+' / '+qtyText(r.received_qty),info?.componentCost!=null?money(info.componentCost):'Unavailable',
    postage==null?'Breakdown unavailable':money(postage),money(r.total_minor),
    info?.components?.length===1?purchaseUnitText(r.total_minor,r.ordered_qty):'See purchase lines',
    actions(button('Review purchase',()=>purchaseDetail(box,r)),
     ...(r.state!=='cancelled'?[button('Edit purchase',()=>go('purchases',{editor:'edit',draftId:r.id}))]:[]),
     ...(r.state==='draft'?[button('Mark ordered',()=>write('purchaseState',{id:r.id,state:'ordered'},'Purchase marked as ordered.'))]:[]),
     ...(['draft','ordered'].includes(r.state)?[button('Cancel purchase',()=>{if(confirm('Cancel this unreceived purchase? Physical stock will not change.'))write('purchaseState',{id:r.id,state:'cancelled'},'Unreceived purchase cancelled.');})]:[]))];
  })),pager(rows));return [box];
 },
 async batches(signal,p){
  const rows=await read('batches',defaultPage(p),signal),box=section('Acquisition evidence','Opening stock and external increases retain an unknown cost unless separately evidenced. Receipt costs are fixed at acquisition.');
  const c=field('Component ID',{value:p.componentId});
  box.append(form('Find a batch','',[c],'Find batches',()=>go('batches',c.value()?{componentId:c.value()}:{})),
   table(['Batch / lot','Component / supplier part','Received / on hand','Landed unit cost','References','Next step'],rows.map(r=>[
   r.id+(r.lot?' · '+r.lot:''),r.component_id+(r.part_no?' · '+r.part_no:''),qtyText(r.quantity)+' / '+qtyText(r.remaining),
   r.cost_minor==null?'Unknown':'£'+(r.cost_minor/r.quantity/100).toFixed(4),
   [r.evidence?.startsWith('Foundry ')?'Manufactured · '+r.evidence:r.origin,r.purchase_ref,r.receipt_ref,r.supplier].filter(Boolean).join(' · '),
   actions(button('Measure this batch',()=>go('measurements',{batchId:r.id,componentId:r.component_id})),button('Print batch label',()=>printLabel(box,[r.component_id,r.id,r.lot||'No manufacturer lot'])),
    ...(r.origin==='opening'&&r.cost_minor==null?[button('Record opening cost',()=>openingCost(box,r))]:[]))
   ])),pager(rows));return [box];
 },
 async measurements(signal,p){
  const box=section('Measurement bench','Use ARTIFICER for typed readings and physical sets.');
  const link=el('a','Open ARTIFICER');const url=new URL('/admin/artificer/',location.origin);
  if(p.componentId)url.searchParams.set('component',p.componentId);
  if(p.batchId)url.searchParams.set('batch',p.batchId);
  url.hash='measurement-bench';link.href=url.href;box.append(link);return [box];
 },
 async sets(signal,p){
  const box=section('Precision matching','Use ARTIFICER for typed readings and physical sets.');
  const link=el('a','Open ARTIFICER');const url=new URL('/admin/artificer/',location.origin);
  if(p.componentId)url.searchParams.set('component',p.componentId);
  if(p.batchId)url.searchParams.set('batch',p.batchId);
  url.hash='precision-matching';link.href=url.href;box.append(link);return [box];
 },
 async stocktakes(signal,p){
  const box=section('Stocktakes','Choose specific IDs, or load up to 50 components from a category. A later movement invalidates the affected stocktake rather than overwriting new stock.');
  const c=field('Component IDs (comma separated)',{value:p.componentIds}),category=field('Or category',{value:p.category,options:categoryOptions('Choose a category')}),reason=field('Stocktake reason',{required:true});
  box.append(form('Open a stocktake','',[c,category,reason],'Capture expected quantities',async()=>{
   const ids=c.value().split(',').map(x=>x.trim()).filter(Boolean);
   if(!ids.length&&category.value()){const x=await read('inventory',{category:category.value(),limit:51});if(x.length>50)throw Error('Narrow scope to 50 components.');ids.push(...x.map(v=>v.component_id));}
   if(!ids.length)throw Error('Choose components or a category.');
   return write('stocktakeOpen',{componentIds:ids,reason:reason.value()},'Stocktake opened.',r=>go('stocktakes',{id:r.id}));
  }));
  const rows=await read('stocktakes',defaultPage({}),signal);box.append(table(['Record','Reason','State','Inspect'],rows.map(r=>[r.id,r.reason,r.state,button('Review count',()=>go('stocktakes',{id:r.id}))])),pager(rows));
  if(p.id){
   const lines=await read('stocktakeLines',{id:p.id},signal);
   if(lines.length){const fields=lines.map(l=>field('Count for '+l.component_id,{required:true,value:l.counted??l.expected,inputMode:'numeric'})),why=field('Correction reason',{required:true}),confirm=field('I reviewed and confirm these counts',{type:'checkbox'});
    box.append(table(['Component','Expected','Counted','Count validity'],lines.map(l=>[l.name,l.expected,l.counted??'Pending',l.stale?'New movement since capture':'Current'])));
    if(lines.every(l=>l.counted==null))box.append(form('Apply reviewed corrections','Saving applies only explicitly confirmed counts. The record is retained.',[...fields,why,confirm],'Apply stocktake',()=>write('stocktakeApply',{id:p.id,counts:Object.fromEntries(lines.map((l,i)=>[l.component_id,int(fields[i].value())])),reason:why.value(),confirmed:confirm.value()},'Stocktake applied.')));
   }
  }return [box];
 },
 async costs(signal,p){
  const box=section('BLACK LEDGER ECLIPSE · Cost evidence','A batch link is not a sale or a stock adjustment. Cost evidence does not change an existing financial record; review it in the financial draft.');
  const order=field('Order ID',{value:p.orderId||'',required:true}),line=field('Order line index (starts at 0)',{value:'0',required:true,inputMode:'numeric'}),
   batch=field('Acquisition batch ID',{required:true}),basis=field('Attribution basis',{value:'allocated_batch',options:[['allocated_batch','Allocated accounting basis, not physical proof'],['verified_physical_trace','Verified physical batch trace']]}),
   proof=field('Evidence reference',{required:true}),part=field('Constituent component ID (assemblies and kits only)'),units=field('Constituent quantity from this batch',{inputMode:'numeric'}),result=el('div');
  box.append(form('Find recorded acquisition costs','',[order],'Load order cost evidence',async()=>{
   try{
    const rows=await repository.readCosts(order.value(),signal);
    result.replaceChildren(table(['Line','Batch','Quantity','Landed cost','Attribution'],rows.map(r=>[r.line_index,r.batch_id,r.quantity,money(r.line_cost_minor),r.basis==='verified_physical_trace'?'Verified physical batch trace':'Allocated batch estimate']),'No acquisition evidence recorded.'));
   }catch(e){report(e);}
  }),result,form('Record historical acquisition evidence','For an assembly or kit, identify each saved BOM constituent and the quantity from this batch. Only complete evidence is suggested to ECLIPSE. Unpaid orders are rejected.',
   [line,batch,part,units,basis,proof],'Record verified evidence',()=>write('recordCost',{orderId:order.value(),lineIndex:int(line.value(),0,249),batchId:batch.value(),basis:basis.value(),evidence:proof.value(),...(part.value().trim()?{componentId:part.value().trim(),quantity:int(units.value(),1,10000)}:{})},'Acquisition evidence recorded. BLACK LEDGER was not changed.')));
  return [box];
 },
 async movements(signal,p){
  const box=section('Stock movement history','Existing stock changes are recorded without claiming order or physical batch attribution. Reservations and set commitments do not deduct physical quantity.');
  const c=field('Component ID',{value:p.componentId,required:true});
  box.append(form('Find movements','',[c],'Load movements',()=>go('movements',{componentId:c.value()})));
  if(p.componentId){const rows=await read('movements',defaultPage({componentId:p.componentId}),signal);box.append(table(['Kind','Previous','Delta','Result','Reason / source','Time'],rows.map(r=>[r.kind,r.previous,r.delta,r.resulting,r.reason+(r.source?' · '+r.source:''),new Date(r.created_at).toLocaleString('en-GB')])),pager(rows));}return [box];
 }
 };
 function inventoryDetail(box,r){
  box.querySelector('[data-inventory-detail]')?.remove();const s=section('Stock settings · '+r.sku,'Whole-item counts only. For discrepancies use a stocktake and keep the reason.');
  s.dataset.inventoryDetail='true';
 if(r.revision==null&&Number(r.physical)>0)s.append(el('p','Existing stock is not enrolled in acquisition tracking. After checking physical stock, save your actual stock rules to enrol it, then open Batches to record opening-stock evidence. Do not enter a new purchase or receipt for stock already owned.'));
 else if(!['complete','empty'].includes(acquisitionCoverage(r).state))s.append(el('p',acquisitionCoverage(r).label+'. Review existing batches before recording any costs.'));
const low=field('Low-stock threshold',{value:r.low??0}),target=field('Target stock',{value:r.target??0}),count=field('New physical quantity',{value:r.physical}),reason=field('Adjustment reason',{required:true}),kind=field('Adjustment type',{value:'adjustment',options:[['adjustment','Manual adjustment'],['damage','Damage or loss'],['return','Authorised return']]}),inspection=field('Return inspection (returns only)',{value:'unconfirmed',options:[['unconfirmed','Not confirmed / quarantined'],['saleable','Physically inspected · saleable']]}),reference=field('Return inspection reference (returns only)',{});
  s.append(form('Reorder thresholds','',[low,target],'Save thresholds',()=>write('threshold',{componentId:r.component_id,low:int(low.value()),target:int(target.value())},'Thresholds saved.')),
   form('Correct physical count','For returns, physically inspect the units and enter a unique inspection reference. A cash refund alone does not release stock. Quarantined or damaged returns must not be added as saleable stock.',[count,kind,reason,inspection,reference],'Save adjustment',()=>write('adjust',adjustmentPayload({componentId:r.component_id,expected:r.physical,expectedRevision:r.revision,quantity:int(count.value()),reason:reason.value(),kind:kind.value(),inspection:inspection.value(),reference:reference.value()}),'Audited stock adjustment saved.')),
   actions(button('Open stocktake',()=>go('stocktakes',{componentIds:r.component_id}))));
  box.append(s);s.scrollIntoView({block:'nearest'});
 }
// All input amounts are integer pence. Use the same cumulative rounding as the receipt writer.
function purchaseAmounts(d,paidAmount,treatment){
 const prices=d.lines.map(l=>l.gbpMinor),counts=d.lines.map(l=>l.quantity);
 if(prices.some(n=>n==null))return null;
 const sum=a=>a.reduce((a,b)=>a+b,0);
 const {freight,nonRecoverableTax,duty,extra,credit}=d.charges;
 const parts=sum(prices),invoice=parts+freight+nonRecoverableTax+duty+extra-credit;
 if(invoice<0)throw Error('The discount exceeds the invoice.');
 const effective=paidAmount??invoice,delta=effective-invoice;
 const exchange=delta!==0&&treatment==='exchange';
 const deliveryMode=exchange?'value':d.method;
 const byValue=n=>{
   if(n&&!parts)throw Error('Enter a positive parts total to share these charges by value.');
   return allocateShared(n,prices);
 };
 const vat=byValue(nonRecoverableTax);
 const delivery=deliveryMode==='value'?byValue(freight):allocateShared(freight,counts);
 const other=[duty,extra,-credit,delta].map(byValue);
 const shares=prices.map((n,i)=>vat[i]+delivery[i]+sum(other.map(row=>row[i])));
 // Currency conversion is settled by the existing payment RPC on the combined value.
 if(exchange){
   const combined=byValue(effective-parts);
   combined.forEach((n,i)=>shares[i]=n);
 }
 if(sum(shares)+parts!==effective||shares.some((n,i)=>n+prices[i]<0))throw Error('Check the purchase costs and credits.');
 return {parts,invoice,effective,delta,shares,vat,delivery,exchange,deliveryMode};
}

function assignAmounts(d,total){
 // Combined splits are safe only when their exact penny results match the preview.
 const weights=d.lines.map(l=>total.deliveryMode==='value'?l.gbpMinor:l.quantity);
 const standard=allocateShared(total.effective-total.parts,weights);
 d.method=total.deliveryMode;
 if(standard.some((n,i)=>n!==total.shares[i])){
   d.method='manual';
   d.lines.forEach((line,i)=>line.allocationMinor=total.shares[i]);
 }
}

 function purchaseForm(suppliers,initialChoices,{draft,plan,lines,payment,quick,intent}){
  const originalCharges=payment?.charges||draft?.charges||(plan?{freight:plan.freight}:null);
  const formatInput=n=>n==null?'':(n/100).toFixed(2),today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const supplier=field('Supplier',{required:true,options:suppliers,value:draft?.supplier_id||plan?.supplierId||''}),reference=field(quick?'Reference (optional)':'Purchase reference',{required:!quick,value:draft?.reference}),
   date=field(quick?'Purchase or receipt date':'Purchase date',{type:'date',value:draft?.purchase_date||today,required:true}),currency=field('Supplier invoice currency',{value:draft?.currency||'GBP',max:3,required:true}),
   evidence=field('Original supplier invoice reference or details (optional)',{value:draft?.evidence}),method=field('Split delivery',{value:draft?.method==='value'?'value':'quantity',options:[['quantity','By item count'],['value','By line value']]}),
   notes=field('Purchase notes (optional)',{value:draft?.notes??intent,max:300}),
   charges=Object.entries(purchaseChargeNames).map(([k,t])=>[k,field(t+' (£)',{inputMode:'decimal',value:formatInput(originalCharges?.[k])})]);
  
  const {freight:postage,nonRecoverableTax:vat,...extras}=Object.fromEntries(charges);
  const exceptional=Object.values(extras);
  const tax=field('How is VAT shown?',{value:originalCharges?.nonRecoverableTax?'extra':'included',
    options:[['included','Included in prices or no VAT'],['extra','Added at the end']]});
  const hint=el('p'),difference=field('I checked why the payment differs from the invoice',{type:'checkbox'});
  tax.i.addEventListener('change',syncTax);
  function syncTax(){
    const separate=tax.value()==='extra';
    hidden(vat,!separate);vat.i.required=separate;
    hint.textContent=separate?'Enter line totals before VAT. Enter VAT once for all lines at the same rate. It is split by line value. For mixed rates use VAT-inclusive line totals.':'Enter the line totals as shown. No extra VAT will be added.';
  }
  const reason=field('Correction reason',{required:!!draft,max:300});
  const paid=field('Amount paid (£)',{inputMode:'decimal',value:formatInput(payment?.paidMinor),required:!!payment}),
   paymentTreatment=field('Why is the payment different?',{value:payment?.paidMinor!==payment?.invoice?payment?.treatment||'':'',options:[['','Choose treatment'],['exchange','Currency conversion'],['credit','Supplier credit or discount'],['adjustment','Other adjustment']]}),
   paymentEvidence=field('Payment evidence (bank or receipt reference)',{max:300,value:payment?.paidMinor!==payment?.invoice?payment?.evidence:''});
  const staged=[],lineContainer=el('div',null,'purchase-lines'),basis=el('p',null,'cost-summary');basis.setAttribute('role','status');
  const hidden=(f,hide)=>{f.wrap.hidden=hide;f.i.disabled=hide;};
  const code=()=>currency.value().trim().toUpperCase();
  const defaultChoice=({component_id,name,sku})=>[component_id,name+(sku?' · '+sku:'')];
  function addLine(l={}){
   if(staged.length>=30)return;
   const row=el('fieldset'),legend=el('legend','Component'),search=field('Purchased component',{type:'search',max:300}),
    part=field('Supplier part number',{value:l.part_no,max:100}),quantity=field(quick?'Quantity received':'Quantity purchased',{required:true,value:String(l.quantity||1),type:'number',min:1,maxValue:100000,step:1,inputMode:'numeric'}),
    unit=field('Supplier unit price (purchase currency, optional)',{required:false,inputMode:'decimal',value:formatInput(l.supplier_unit_minor)}),
    gbp=field('Line total (£)',{required:true,inputMode:'decimal',value:formatInput(l.merchandise_minor)}),
    lineTotal=el('p',null,'line-total');
   const picker=el('div',null,'part-picker'),list=el('div',null,'part-results');
   const input=search.i;
   list.id='parts-'+crypto.randomUUID();list.setAttribute('role','listbox');list.hidden=true;
   input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');
   input.setAttribute('aria-controls',list.id);input.setAttribute('aria-expanded','false');
   input.placeholder='Search by name or SKU';input.autocomplete='off';
   picker.append(search.wrap,list);
   let chosen=l.component_id||'',rows=[],serial=0,timer,index=-1;
   const choice={value:()=>chosen,i:input};
   function close(){
    serial++;clearTimeout(timer);list.hidden=true;input.setAttribute('aria-expanded','false');
    input.removeAttribute('aria-activedescendant');index=-1;
   }
   function pick(x){
    close();chosen=x.component_id;input.value=defaultChoice(x)[1];
    part.i.value=x.part_no||'';input.setCustomValidity('');
    input.dispatchEvent(new Event('change',{bubbles:true}));
   }
   function show(results){
    index=-1;rows=results;list.replaceChildren();input.removeAttribute('aria-activedescendant');
    for(const [i,x] of rows.entries()){
     const o=el('div',defaultChoice(x)[1]);o.id=list.id+'-'+i;o.setAttribute('role','option');
     o.addEventListener('mousedown',e=>e.preventDefault());
     o.addEventListener('click',()=>pick(x));list.append(o);
    }
    if(!rows.length)list.append(el('p','No matching components'));
    list.hidden=false;input.setAttribute('aria-expanded','true');
   }
   async function find(term){
    const ticket=++serial;
    try{
     const results=await read('purchaseChoices',{q:term,limit:25,supplierId:supplier.value()||undefined});
     if(ticket===serial&&row.isConnected&&document.activeElement===input)show(results);
    }catch(e){if(ticket===serial&&e.name!=='AbortError')report(e);}
   }
   input.required=true;
   if(chosen)input.value=defaultChoice(initialChoices.find(x=>x.component_id===chosen)||l)[1];
   input.addEventListener('focus',()=>{input.select();if(!chosen&&!input.value)show(initialChoices);find(chosen?'':input.value.trim());});
   input.addEventListener('click',()=>{if(list.hidden)find(chosen?'':input.value.trim());});
   input.addEventListener('input',()=>{
    close();chosen='';part.i.value='';input.setCustomValidity('Choose a matching component.');
    timer=setTimeout(()=>find(input.value.trim()),160);
   });
   input.addEventListener('blur',close);
   input.addEventListener('keydown',e=>{
    if(e.key==='Escape'){close();return;}
    if(e.key==='Enter'){e.preventDefault();if(!list.hidden&&rows[index])pick(rows[index]);return;}
    if(!['ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    if(list.hidden){find(chosen?'':input.value.trim());return;}
    if(!rows.length)return;
    index=e.key==='ArrowDown'?(index+1)%rows.length:index<=0?rows.length-1:index-1;
    Array.from(list.children).forEach((o,i)=>o.setAttribute('aria-selected',String(i===index)));
    const option=list.children[index];input.setAttribute('aria-activedescendant',option.id);option.scrollIntoView({block:'nearest'});
   });
   const item={id:l.id,received:l.received||0,choice,part,quantity,unit,gbp,lineTotal};staged.push(item);
   const grid=group(picker,quantity.wrap,gbp.wrap);grid.classList.add('line-grid');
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
   lineContainer.append(row);paint();
  }
  function values(requireSelected=false){
   const cur=code(),charge=Object.fromEntries(charges.map(([k,f])=>[k,f===vat&&tax.value()!=='extra'?0:pence(f.value())])),foreign=cur!=='GBP';
   if(requireSelected&&!/^[A-Z]{3}$/.test(cur))throw Error('Enter a three-letter purchase currency code.');
   const d=staged.map(l=>{
    const minimum=1; let quantity; try{quantity=int(l.quantity.value().trim().replace(/\.0+$/,''),minimum,100000)}catch{throw Error('Purchase line '+(staged.indexOf(l)+1)+' requires a whole purchased quantity from '+minimum+' to 100000. Already received '+l.received+'.')}
    const gbpMinor=l.gbp.value().trim()?pence(l.gbp.value()):null;
    // GBP totals are authoritative. The legacy supplier unit field is minor-unit precision only.
    const unitMinor=foreign?(l.unit.value().trim()?pence(l.unit.value()):null):Math.round((gbpMinor??0)/quantity);
    return {...(l.id?{lineId:l.id}:{}),...(l.release?.value()?{release:true}:{}),componentId:l.choice.value(),partNo:l.part.value(),quantity,unitMinor,gbpMinor};
   });
   if(requireSelected&&tax.value()==='extra'&&!charge.nonRecoverableTax)throw Error('Enter the VAT amount or choose included or no VAT.');
   if(requireSelected&&d.some(l=>!l.componentId||l.gbpMinor===null))throw Error('Choose each component and enter its actual GBP line total before shared costs.');
   return {supplierId:supplier.value(),reference:reference.value(),date:date.value(),notes:notes.value(),currency:cur,evidence:evidence.value(),method:method.value(),charges:charge,lines:d};
  }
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
  const heading=draft?'Edit purchase':quick?'Quick stock purchase':'New purchase order';
  const f=form(heading,quick?'Record a purchase and the stock already received.':null,
   [supplier,reference,date,notes],draft?'Review changes':quick?'Record purchase & receive stock':'Save purchase draft',async()=>{
    const payload=values(true),total=costing(payload);
    if(total.invoice!==total.effective&&!difference.value())throw Error('Check the amount paid against the invoice before continuing.');
    assignAmounts(payload,total);
    if(payment||(!autoPaid&&paid.value().trim())){
     if(!total.delta&&payment&&payment.paidMinor===total.effective)payload.payment={paidMinor:total.effective,treatment:payment.treatment||'adjustment',evidence:payment.evidence};
     else {
     if(total.invoice!==total.effective&&(!paymentTreatment.value()||paymentEvidence.value().trim().length<3))throw Error('Choose the payment difference treatment and record its evidence.');
     payload.payment={paidMinor:total.effective,treatment:total.delta?paymentTreatment.value():'adjustment',evidence:total.delta?paymentEvidence.value().trim():'Payment confirmed against invoice'};}
    }
    if(!draft)return write(quick?'quickPurchase':'purchase',payload,quick?'Purchase recorded and stock received.':'Purchase draft created.',()=>go('purchases'));
    Object.assign(payload,{id:draft.id,revision:draft.revision,reason:reason.value()});
    await reviewEdit(payload);
   });
  let generation=0;
  const invalidate=()=>{if(status.classList.contains('error'))message('');generation++;f.querySelector('dialog')?.remove();};
  f.addEventListener('input',invalidate);f.addEventListener('change',invalidate);
  async function reviewEdit(payload){
    const ticket=++generation,voiding=payload.operation==='void';
    if((payload.reason||'').trim().length<3)throw Error('Give a correction reason of at least three characters.');
    payload.stock='keep';
    const save=(preview=null)=>write('purchaseCorrection',{...payload,preview},'Purchase correction saved.',()=>go('purchases'));
    const applyLabel=voiding?"Confirm cancellation":"Apply correction";
    const impact=await repository.purchasePreview(payload,request.signal);
    if(ended||!f.isConnected||ticket!==generation)return;
    if(impact.stock!=='keep'||impact.voided!==voiding||!impact.preview)throw Error('Procurement corrections are awaiting database activation.');
    f.querySelector('dialog')?.remove();
    const review=el('dialog');review.append(el('h2',voiding?'Cancel purchase '+draft.reference+'?':'Review correction'),
     ...(voiding?[]:[el('p',tax.value()==='extra'?'VAT added '+money(payload.charges.nonRecoverableTax):'No extra VAT')]),
     el('p','Keep physical counts · no stock in or out. Sales and completed builds stay as recorded.'),
     ...(voiding?[el('p','This cancels the saved purchase and clears its active lines. Your audit history remains. No supplier refund is issued.')]:
       payload.lines.map((x,i)=>el('p',staged[i].choice.i.value+' × '+x.quantity+' · '+money(x.gbpMinor)))),
     ...impact.released.map(x=>el('p','Unlink '+x.units+' × '+x.from+(x.to?' → '+x.to+' starts with zero received.':' · line removed.'))),
     ...(impact.released.length?[el('strong','Remaining units lose their purchase cost. Link eligible counted stock separately from Review purchase. Only receive genuinely new deliveries.')]:[]),
     el('p','Purchase total '+money(impact.previousTotalMinor)+' → '+money(impact.totalMinor)),
     el('p','Remaining stock value change '+money(impact.remainingDeltaMinor)),
     el('p','Previously used stock cost difference '+money(impact.consumedDeltaMinor)),
     ...(impact.consumedUnits?[el('p','Record the reconciliation outcome in Purchase history. Saved sales costs stay as recorded.')]:[]),
     actions(button('Back',()=>review.close()),button(applyLabel,()=>{if(ticket!==generation)return;generation++;review.close();void save(impact.preview);},true)));
    review.addEventListener('close',()=>review.remove(),{once:true});f.append(review);review.showModal();
  }
  const footer=f.querySelector('.actions'),advanced=el('details',null,'purchase-advanced');
  advanced.append(el('summary','Customs, discounts and supplier details'),
   group(...exceptional.map(x=>x.wrap),currency.wrap,evidence.wrap));
  if(code()!=='GBP'||exceptional.some(x=>Number(x.value())))advanced.open=true;
  f.insertBefore(lineContainer,footer);f.insertBefore(actions(button('Add purchase line',()=>{invalidate();difference.i.checked=false;addLine();})),footer);
  if(draft){
    f.insertBefore(group(reason.wrap),footer);
    f.insertBefore(el('p','Corrections keep physical quantities unchanged. Use Stock control for a separate count adjustment.'),footer);
    const cancel=button('',()=>reviewEdit({operation:'void',id:draft.id,revision:draft.revision,reason:reason.value()}).catch(report));
    cancel.className='v-bin';cancel.title='Cancel entire purchase';cancel.setAttribute('aria-label',cancel.title);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d','M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7');
    svg.append(path);cancel.append(svg);footer.append(cancel);
  }
  syncTax();
  f.insertBefore(advanced,footer);
  f.insertBefore(group(tax.wrap,vat.wrap,postage.wrap,method.wrap),advanced);
  f.insertBefore(hint,advanced);
  f.classList.add('procure');
  const discrepancy=el('div');
  discrepancy.append(group(paymentTreatment.wrap,paymentEvidence.wrap),difference.wrap);
  const reset=button('Use invoice total',()=>{autoPaid=true;paid.i.value='';paid.i.dispatchEvent(new Event('change',{bubbles:true}));});
  if(payment)reset.hidden=true;
  f.insertBefore(group(paid.wrap),footer);
  f.insertBefore(el('small','The amount follows the invoice until you enter a payment. Existing payments stay fixed.'),footer);
  discrepancy.append(reset);
  f.insertBefore(basis,footer);
  f.insertBefore(discrepancy,footer);
  for(const event of ['input','change'])f.addEventListener(event,e=>{if(e.target!==difference.i)difference.i.checked=false;});
  f.addEventListener('input',paint);f.addEventListener('change',paint);
  for(const line of lines.length?lines:[{}])addLine(line);
  // A mixed split uses the existing exact-pence format. Recover the delivery choice on reopen.
  if(draft?.method==='manual'&&originalCharges?.freight){
   const saved=values();if(!saved.lines.some(x=>x.gbpMinor>0))return f;
   const matches=kind=>costing({...saved,method:kind}).shares.every((n,i)=>n===lines[i].allocation_minor);
   if(!matches('quantity')&&matches('value')){method.i.value='value';}
   savedDelivery=method.value();paint();
  }
  return f;
 }
 async function purchaseDetail(box,r,focus=null){
  try{
   const record=await repository.purchaseRead(r.id,request.signal);
   if(!record||!box.isConnected)return;
   const items=record.lines;
   if(record.header.id!==r.id||record.header.revision!==r.revision)throw Error('Purchase changed. Refresh the purchases list.');
   if(focus&&(record.header.id!==r.id||record.header.revision!==r.revision||
    !['ordered','partial'].includes(record.header.state)||!items.some(x=>x.id===focus.line.id&&
     x.component_id===focus.line.component_id&&x.received===focus.line.received&&x.quantity===focus.line.quantity)))
    throw Error('Purchase changed. Refresh the acquisition review.');
   box.querySelector('[data-purchase-detail]')?.remove();
   const s=section('Purchase '+r.reference);
   const charges=record.payment?.charges||record.header.charges;
   const cost=el('p','Total purchase cost '+money(r.total_minor)+' · Postage cost '+(postageAmount(charges)==null?'Breakdown unavailable':money(postageAmount(charges))));
   s.dataset.purchaseDetail='true';
   s.append(cost,table(['Component','Quantity purchased','Quantity received','Component cost','Total purchase cost','Cost per component'],items.map(l=>{
    const total=l.merchandise_minor+l.allocation_minor;
    return [l.name,l.quantity,l.received,money(l.merchandise_minor),money(total),purchaseUnitText(total,l.quantity)];
   })));
   const invoice=el('details');invoice.append(el('summary','Customs, discounts and payment details'),
    ...Object.entries(purchaseChargeNames).filter(([key])=>key!=='freight'&&charges?.[key]).map(([key,label])=>el('p',label+' '+money(charges[key]))),
    el('p','Supplier invoice '+record.header.currency+' · '+(record.header.evidence||'No reference recorded')),
    ...(record.payment?[el('p','Recorded invoice total '+money(record.payment.invoice)+' · Actual GBP payment '+money(record.payment.paidMinor)),el('p',record.payment.evidence)]:[]));
   s.append(invoice);
   for(const change of record.history){
    const audit=el('details');
    audit.append(el('summary',new Date(change.changed_at).toLocaleString('en-GB')+' · '+change.reason),
     el('p','Actor '+change.actor),el('p','Purchase reference '+change.previous_header.reference+' → '+change.corrected_header.reference),
     el('p','Received cost difference '+money(change.impact.receivedDeltaMinor)+' · Remaining value difference '+money(change.impact.remainingDeltaMinor)));
    if(change.impact.voided)audit.append(el('strong','Voided · counts preserved'));
    for(const x of change.impact.released||[])audit.append(el('p','Unlinked '+x.units+' × '+x.from+' · '+(x.to||'removed')+' · no stock movement'));
    if(change.impact.consumedUnits){
     audit.open=!change.reconciliation;
     audit.append(el('p','Previously used stock difference '+money(change.impact.consumedDeltaMinor)+' · '+(change.reconciliation?'Reconciliation '+change.reconciliation.disposition:'Needs accounting review')));
     if(change.reconciliation)audit.append(el('p',change.reconciliation.evidence));
     else if(!focus){
      const disposition=field('Outcome',{required:true,options:[['','Choose a reviewed outcome'],['reviewed','Reviewed · no separate entry'],['recorded','Recorded in accounts']]}),proof=field('Reconciliation reference or reason',{required:true});
      audit.append(form('Record reconciliation outcome',null,[disposition,proof],'Save reconciliation',
       ()=>write('purchaseReconciliation',{correctionId:change.id,disposition:disposition.value(),evidence:proof.value()},'Reconciliation outcome recorded.',()=>purchaseDetail(box,r))));
     }
    }
    s.append(audit);
   }
   if(['ordered','partial'].includes(record.header.state??r.state)){
    const lineFields=items.filter(l=>(!focus||l.id===focus.line.id)&&l.quantity>l.received).map(l=>({
     l,q:field('Receive '+(l.name||l.component_id),{type:'number',min:0,maxValue:l.quantity-l.received,step:1,inputMode:'numeric'}),
     lot:field('Lot · '+(l.name||l.component_id),{max:100})
    }));
    if(!focus&&lineFields.length)deliveryForm(record.header,lineFields,s);
    const historical=el('details');historical.append(el('summary','Record purchase for stock already counted'));
    historical.append(el('p','Link evidenced historical purchases to untouched, uncosted stock already on hand. This transfers cost evidence without adding physical units.'));
    const selectLine=field('Outstanding component',{options:[['','Choose a component'],...lineFields.map(({l})=>[l.id,l.name+' · '+(l.quantity-l.received)+' outstanding'])]});
    const editor=el('div');historical.append(selectLine.wrap,editor);
    let attempt=0;
    selectLine.i.addEventListener('change',async()=>{
     const ticket=++attempt,l=lineFields.find(x=>x.l.id===selectLine.value())?.l;
     editor.replaceChildren();if(!l)return;
     editor.append(el('p','Checking eligible stock…'));
     try{
      const localSignal=request.signal;
      const [stock,batches]=await Promise.all([read('inventory',{componentId:l.component_id,limit:1},localSignal),
       collectPages(p=>read('batches',{componentId:l.component_id,...p},localSignal),'id',localSignal)]);
      if(ticket!==attempt||!editor.isConnected)return;
      const row=stock[0];editor.replaceChildren();
      const eligible=batches.filter(b=>unusedSource(b,l.component_id));
      if(focus&&(!row||row.revision!==focus.stock.revision||row.physical!==focus.stock.physical||
       row.known_units!==focus.stock.known_units||!estimateLink(row,batches,l))){
       editor.append(el('p','Stock changed. Refresh the review before continuing.','error'));return;
      }
      if(row&&(row.component_id!==l.component_id||row.reconciliation||row.pool&&
        (classifyStock(row).state!=='gap'||row.available!==row.physical))){
       editor.append(el('p','Check the stock balance and active holds before linking evidence.'));return;
      }
      if(!row||row.revision==null||!eligible.length){editor.append(el('p','No eligible uncosted stock is available. Review inventory evidence.'));return;}
      const source=field('Stock already counted',{required:true,options:[['','Choose the original stock entry'],...eligible.map(b=>[b.id,b.origin+' · '+b.remaining+' units · '+new Date(b.received_at).toLocaleDateString('en-GB')])]});
      const qty=field('Quantity already in stock',{required:true,type:'number',min:1,maxValue:l.quantity-l.received,step:1,inputMode:'numeric'});
      const date=field('Original receipt date',{required:true,type:'date'});
      const proof=field('Invoice or receipt evidence',{required:true,max:300});
      const reference=field('Historical receipt reference',{required:true,max:100,value:receiptRef(record.header,'COUNT')});
      const impact=el('p',null,'counted-preview');impact.setAttribute('role','status');
      const limitFor=b=>Math.min(b?.remaining??0,l.quantity-l.received,whole(row.known_units)?row.physical-row.known_units:row.physical);
      function previewCounted(){
       const b=eligible.find(x=>x.id===source.value()),n=Number(qty.value()),limit=limitFor(b);
       qty.i.max=String(limit);
       const cost=receiptCost(l,n);
       impact.textContent=!b?'Select a stock entry and verify the original invoice.':
        !whole(n)||n<1||n>limit||cost==null?'Choose 1 to '+limit+' units from the selected entry.':
        'Physical stock stays at '+row.physical+' · Cost linked '+money(cost)+' · '+(l.quantity-l.received-n)+' outstanding on this line'+
        (whole(row.known_units)?' · '+(row.physical-row.known_units-n)+' units still without cost':'');
      }
      source.i.addEventListener('change',previewCounted);qty.i.addEventListener('input',previewCounted);previewCounted();
      editor.append(el('p','Current physical stock · '+row.physical+' · No additional stock will be received.'),impact,
       form('Link historical purchase',null,[source,qty,date,proof,reference],'Review and record cost evidence',()=>{
        const number=int(qty.value(),1,l.quantity-l.received),batch=eligible.find(b=>b.id===source.value());
        if(!batch||number>limitFor(batch)||receiptCost(l,number)==null||proof.value().trim().length<5||!date.value()||!reference.value().trim())throw Error('Select the original stock, quantity, receipt date and supporting evidence.');
        if(!confirm('Record '+number+' already-counted '+l.name+' units at '+money(receiptCost(l,number))+' total against this purchase? Physical stock remains '+row.physical+'. Only acquisition evidence changes.'))return;
        return write('receiveCounted',{id:r.id,revision:record.header.revision,reference:reference.value(),date:date.value(),notes:proof.value(),lines:[{lineId:l.id,quantity:number,batchId:batch.id,stockRevision:row.revision,physical:row.physical,lot:''}]},'Historical acquisition evidence linked. Physical stock unchanged.');
       }));
     }catch(e){if(ticket===attempt&&editor.isConnected)editor.replaceChildren(el('p','Stock evidence could not be loaded. Refresh and try again.'));}
    });
    s.append(historical);
    if(focus)historical.open=true;
   }
   box.append(s);
   if(focus){
    const line=s.querySelector('[aria-label="Outstanding component"]');
    if(line){line.value=focus.line.id;line.dispatchEvent(new Event('change'));line.focus();}
   }
   s.scrollIntoView({block:'nearest'});
  }catch(e){report(e);}
 }
 function openingCost(box,r){
  box.querySelector('[data-opening-cost]')?.remove();
  const date=field('Historical acquisition date',{type:'date',required:true}),cost=field('Acquisition total for the original batch (£)',{required:true,inputMode:'decimal'}),evidence=field('Acquisition evidence reference',{required:true});
  const f=form('Record opening-stock evidence','Use a verified invoice for the original '+r.quantity+' units. Evidence is recorded once and does not restate saved financial records.',
   [date,cost,evidence],'Save opening cost evidence',()=>write('openingEvidence',{batchId:r.id,date:date.value(),totalMinor:pence(cost.value()),evidence:evidence.value()},'Opening cost evidence recorded.'));
  f.dataset.openingCost='true';box.append(f);f.scrollIntoView({block:'nearest'});
 }
 function printLabel(box,lines){box.querySelector('.stock-label')?.remove();const label=el('section',null,'stock-label');label.append(el('h3','Apparition internal stock label'),...lines.map(l=>el('p',l)),button('Print label',()=>window.print()));box.append(label);label.scrollIntoView({block:'nearest'});}
 refresh();
 return {dispose(){ended=true;request?.abort();}};
}
