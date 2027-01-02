
import {compareBatches,tierCSV} from './volume.mjs';
import {archive} from './run-ui.mjs';
import {$,esc,btn,num,select,input,money,today,fmt,download,tell,uid} from '../../lab/ui.mjs';
import {table,csv} from '../../lab/tables.mjs';
import {fresh,templates,item,simulate,currencies,validate} from './production.mjs';
const pennies=v=>Math.round(100*Number(v)),paid=(k,t,p)=>num(k,t+' · £',p[k]/100,0,100000,.01);
const integer=(k,t,value,min=0,max=1440)=>num(k,t,value,min,max,1);
const menu=rows=>Object.fromEntries(rows.map(r=>[r.id,r.name]));
const bills={price:'Selling price',delivery:'Delivery charged',pack:'Packaging',postage:'Postage',fixed:'Fixed sales fee',hourly:'Hourly cost',overhead:'Batch overhead',target:'Batch profit target'};
const tasks={setup:'Setup per batch',prep:'Prep per unit',assembly:'Assembly per unit',test:'Test per unit',finish:'Pack per unit'};
const showTime=minutes=>Math.floor(minutes/60)+' h '+minutes%60+' min';
const quoteHeaders=['Material','Quote','Buy','Arrives in','Order by','Cash','Per bought piece','Extra pieces'];
function order(o,name){
 return [name,o.q.vendor,o.buy,o.q.lead+' days',o.late?o.orderBy+' · late':o.orderBy,money(o.cash),'£'+(o.unit/100).toFixed(4),o.surplus]
}
function assumptions(p,board){
 return `<section class="box stack"><h2>01 · Plan a run</h2>
 <form data-do="batchReset" class="actions">${select('type','Start from a template',Object.fromEntries(Object.entries(templates).map(([k,v])=>[k,v[0]])),p.type)}<button>New plan</button></form>
 ${board.scenarios.length?`<form data-do="batchUse" class="actions">${select('scenario','Reuse a forecast',menu(board.scenarios))}<button>Copy assumptions</button></form>
 <small>Copies quantity, charges, fees, overhead, total minutes per unit and rate. Material costs come from this plan.</small>`:''}
 <form class="stack" data-do="batchSet">
 <div class="fields">${integer('qty','Units',p.qty,1,10000)}${input('targetDate','Finish by',p.targetDate,'type="date" min="2000-01-01" max="2099-12-31" required')}
 ${integer('capacity','Bench min / day',p.capacity,1,1440)}</div>
 <h3>Unit costs &amp; batch targets</h3>
 <div class="fields">${Object.entries(bills).map(([k,t])=>paid(k,t,p)).join('')}${num('fee','Sales fee · %',p.fee/100,0,100)}</div>
 <h3>Labour · minutes</h3>
 <div class="fields">${Object.entries(tasks).map(([k,t])=>integer(k,t,p[k])).join('')}
 ${integer('done','Observed units',p.done,0,10000)}${integer('spent','Observed min, excl. setup',p.spent,0,1000000)}</div>
 <small>For a timing sample, record finished units and their total working minutes excluding setup. Keep both at zero to omit.</small>
 <button class="primary">Apply run settings</button></form></section>`
}
function materials(p,r,selected,edit,board){
 const m=selected,offer=m?.quotes.find(x=>x.id===edit);
 const q=offer||{currency:'GBP',vendor:'',rate:1000000,unit:0,moq:1,pack:1,freight:0,extra:0,lead:0};
 const available=s=>s.quotes.map(x=>[x.id,x.vendor+' · '+x.currency+' '+(x.unit/10000).toFixed(4)]);
 return `<section class="box stack" id="materials"><h2>02 · Materials</h2>
 <div class="actions">${p.items.map(x=>btn('batchPick',x.name,x.id,x===m?'primary':'')).join('')}${btn('batchPick','+ New line','new')}</div>
 <form data-do="batchLine" class="stack">
 ${input('part','Part or SKU',m?.name??'','maxlength="100" required')}
 <div class="fields">${integer('per','Pieces per unit',m?.per??1,1,100)}${integer('spares','Batch allowance',m?.spares??0,0,2000000)}
 ${integer('held','Pieces provided',m?.held??0,0,2000000)}${num('carried','Provided cost each · £',(m?.carried??0)/100,0,1000000)}</div>
 <small>Allowances are costed as consumed. Provided pieces are manual assumptions. No inventory is read or changed.</small>
 <div class="actions"><button class="primary">${m?'Apply material':'Add material'}</button>${m?btn('batchRemove','Remove line',m.id):''}</div></form>
 ${m?`<h3>Supplier comparison · ${esc(m.name)}</h3>
 <p>Automatic selection prioritises on-time quotes, then lowest cash outlay. You can pin a quote. Enter the allocated freight for this line only.</p>
 ${m.quotes.length?`<form data-do="batchSelect" class="actions">${select('preferred','Quote to cost',{'':'Automatic',...Object.fromEntries(available(m))},m.preferred)}<button>Use selection</button></form>`:''}
 ${m.quotes.length?table(quoteHeaders,r.materials.find(l=>l.m===m).quotes.map(o=>order(o,m.name)),'Quotes at this quantity'):''}
 ${m.quotes.map((v,i)=>`<div class="line"><span>${i+1}. ${esc(v.vendor)} · ${v.currency} ${(v.unit/10000).toFixed(4)}</span><div class="actions">${btn('batchEdit','Edit',v.id)}${btn('batchDrop','Remove',v.id)}</div></div>`).join('')}
 <h3>${offer?'Edit quote':'Add a quote'}</h3>
 ${board.suppliers.length?`<form data-do="batchVendor" class="actions">${select('supplier','Copy supplier and lead time',menu(board.suppliers))}<button>Fill from board</button></form>`:''}
 <form data-do="batchOffer" class="stack">
 ${input('vendor','Supplier / quote reference',q.vendor,'maxlength="130" required')}
 <div class="fields">${select('currency','Quote currency',currencies,q.currency)}
 ${num('unit','Unit in quote currency',q.unit?q.unit/10000:'',.0001,10000,.0001)}
 ${num('exchange','GBP per currency unit',q.rate/1e6,.000001,100,.000001)}
 ${integer('moq','Minimum order',q.moq,1,3000000)}${integer('packSize','Pack multiple',q.pack,1,100000)}
 ${num('freight','Freight · £',q.freight/100,0,1000000)}${num('extra','Extra landed costs · %',q.extra/100,0,100)}
 ${integer('lead','Lead days',q.lead,0,730)}</div>
 <small>Use your own exchange rate. Extra percentage applies to converted goods plus freight. All days are calendar days.</small>
 <div class="actions"><button class="primary">${offer?'Update quote':'Add quote'}</button>${offer?btn('batchEdit','Cancel'):''}</div></form>`:''}
 </section>`
}
const header=['Material','Required','Provided','Short','Costed to run','Quote status'];
const usage=r=>r.materials.map(l=>[l.m.name,l.needed,l.usedHeld,l.shortage,l.covered?money(l.assigned):'—',l.best?l.best.q.vendor:l.covered?'Provided':'Quote needed']);
const purchases=r=>r.materials.filter(l=>l.best).map(l=>order(l.best,l.m.name));
const profitHead=['Scenario','Sales','Fees','Post & pack','Labour','Before labour','After labour','Margin'];
function profits(r){
 return [['Planned',r.forecast],['Observed pace',r.actual],['+10% materials, +20% time',r.stressed]].filter(([,f])=>f)
 .map(([label,f])=>[label,money(f.income),money(f.fees),money(f.fulfil),money(f.labour),money(f.before),money(f.after),f.margin==null?'—':f.margin.toFixed(1)+'%'])
}
function results(p,r){
 const t=r.time;
 return `<section class="box stack" id="run-results">
 <div><span class="stamp">Planning estimate / ${p.qty} × ${esc(templates[p.type][0])}</span>
 <h2>${r.complete?money(r.forecast.after)+' after labour':'Complete your costings'}</h2>
 <p>${r.complete?'Allocated materials '+money(r.parts)+'. Purchase outlay '+money(r.cash)+'.':r.gaps?r.gaps+' material lines need a quote. Profit is withheld until the list is covered.':'Add a material to see a forecast.'}</p>
 <small>Figures reflect applied values. A zero entry means zero cost. Use consistent figures for costs, fees and taxes. No taxes are added automatically.</small></div>
 <div>${table(header,usage(r),'Required pieces · includes allowance')}</div>
 ${purchases(r).length?`<div>${table(quoteHeaders,purchases(r),'Procurement plan · '+money(r.cash)+(r.complete?'':' covered lines only'))}</div>`:''}
 <small>Cash includes complete packs. Material cost includes provided pieces used and the share of each landed order allocated to this batch. Extra pieces carry the remaining cost.</small>
 <div><h3>Bench schedule</h3><p>${showTime(t.planned)} including setup · ${t.days} calendar days · start by ${fmt(t.start)}.</p>
 ${r.late?'<p class="note">At least one date is already past. Recheck lead times and the finish date.</p>':''}
 ${table(['Stage','Per unit · min','Run · min'],[['Setup','—',p.setup],...t.workPlans.map(x=>[x.step,x.minutes,x.total])],'Time by operation')}
 <p>${t.observed===null?'No timing sample.':'Observed '+t.observed.toFixed(2)+' min / unit. '+(t.efficiency===null?'Set planned time to compare.':'Planned divided by observed time · '+t.efficiency.toFixed(1)+'%.')+' Projected run '+showTime(t.observedMinutes)+'.'}</p></div>
 ${r.complete?`<div>${table(profitHead,profits(r),'Batch forecast · includes overhead')}
 <p>Price per item to reach ${money(p.target)} after labour · <b>${r.floor===null?'Unreachable at £100,000 or below':money(r.floor)}</b>. Charged delivery stays separate.</p>
 <small>One sale per unit. Percentage fees apply to price plus delivery and round per sale. Labour rounds once for the run.</small></div>`:''}
 </section>`
}
function sheet(p,r){
 const rows=[['Private batch estimate',templates[p.type][0],p.qty,p.targetDate],['No inventory or purchasing action'],header,...usage(r),[],quoteHeaders,...purchases(r),[],['Setup',p.setup,'min'],['Bench time',r.time.planned,'min','Start by',r.time.start],['Costed materials pence',r.complete?r.parts:'Incomplete'],['Purchase pence',r.cash],profitHead,...profits(r),['Price floor pence',r.floor??'Unavailable'],[],['All quotes'],quoteHeaders];
 for(const l of r.materials)for(const q of l.quotes)rows.push(order(q,l.m.name));
 return csv(rows)
}
export function workspace({show,board,available,authorise,request}){
 let p=null,selected='',edit='',dirty=false,revision=0;
 const pending=new Set();
 function edited(el){
  library.inputChanged(el);
  if(el.name==='sheetChoice'){
   const count=document.querySelectorAll('#registered266 input[name="sheetChoice"]:checked').length;
   const status=$('#label-count');
   if(status)status.textContent=count+' selected'+(count>12?' · Choose up to 12':'');
   return
  }
  const key=el.closest('form')?.dataset.do;
  if(!['batchSet','batchOffer','batchSelect','batchLine','runTargets','runIssue'].includes(key))return;
  pending.add(key);
  const note=$('#draft-note');
  if(note){note.hidden=false;note.className='note';note.textContent=key==='runIssue'?'Inspection in progress. Finish it before leaving this view.':'Unapplied fields. Apply the section before saving or comparing plans.'}
 }
 function acknowledge(k){
  if(!pending.size||pending.size===1&&pending.has(k))return true;
  if(['runSave','runCopy','runIssue','runDiff','runPaper','batchDownload','runBackup','tierCSV','batchCSV'].includes(k)){
   tell('Apply edited sections or discard the draft inputs first.');return false
  }
  if(['copyBags','applyLimit','batchVendor','runCard','sheetLabels','measuredLabel','labelTest','sheetTest'].includes(k))return true;
  return confirm('Leave the section and discard unapplied inputs? Applied values stay in the working plan.')
 }
 const library=archive({show,plan:()=>p,replace(next,changes){
  simulate(next,today());p=next;selected=p.items[0]?.id??'';edit='';dirty=changes;revision++
 },dirty:()=>dirty,mark:value=>{dirty=value;revision++},request,authorise,available});
 const current=()=>p.items.find(m=>m.id===selected);
 function view(){
  pending.clear();
  if(!p){p=fresh('lp',today());selected=p.items[0].id}
  const r=simulate(p,today()),b=board();
  return `<div id="batch"><section class="box"><h2>Production planner</h2>
  <div class="line"><b>Applied settings</b>${btn('discardPending','Reset unapplied fields')}</div>
  <p>Private working copy · ${dirty?'changes in memory':'no pending changes'}. Apply each section before switching. Save to the production library to retain quotes and inspection targets. The shared board and simple plan file are separate.</p>
  <div class="actions">${btn('batchDownload','Download costs only')}${btn('batchCSV','Planning CSV')}
  <form data-do="batchLoad" class="actions"><label>Restore private plan<input type="file" name="upload" required accept=".json"></label><button>Restore</button></form></div></section>
  ${library.view()}
  <details class="box"><summary>Try a 50 mm label</summary>
   <p>Make a test print before issuing a certificate. Use the PNG for a label printer or the PDF on plain A4. Both lead to the verification page without opening a record.</p>
   <div class="actions">${btn('labelTest','Test PNG')}${btn('sheetTest','Test PDF')}</div>
   <p>Set the PNG to 50 × 50 mm with no cropping. Print the A4 PDF at 100% and measure the line. Scan a test label before printing a batch. Open Certificate history for measured labels.</p>
  </details><section> class="box">${compareBatches(p,today())}</section>
  <div class="split"><div class="stack">${assumptions(p,b)}${materials(p,r,current(),edit,b)}</div>${results(p,r)}</div></div>`
 }
 function update(fn,focus='materials'){
  if(!available()||!p)throw Error('Reopen the planner.');
  const next=structuredClone(p);
  const move=fn(next,next.items.find(m=>m.id===selected));
  simulate(next,today());
  library.verifyChange(next);p=next;dirty=true;revision++;edit='';
  if(typeof move==='string')selected=move;
  show();$('#'+focus)?.scrollIntoView({block:'nearest'})
 }
 function open(next){
  simulate(next,today());library.clear();p=next;selected=p.items[0]?.id??'';edit='';dirty=false;revision++;show()
 }
 let preparing=false;
 async function labels(button,format,codes){
  const proof=codes===null;
  if(preparing)throw Error('Finish the current label download first.');
  if(!proof&&(!codes.length||codes.length>12||new Set(codes).size!==codes.length))throw Error('Choose one to twelve different certificates on this page.');
  const rev=revision;
  const check=()=>{
   if(!available()||rev!==revision||!button.isConnected)throw Error('Reopen the production planner and check the selection.');
   if(!proof&&format==='pdf'&&choices().join()!==codes.join())throw Error('Selection changed. Try again.')
  };
  preparing=true;
  try{
   const {marks,png,sheet}=await import('./label-art.mjs');
   check();const lists=[];
   if(proof)lists.push(marks(null,null));
   else for(const code of codes){
    check();const data=await request('rpc/ai266_verify',{code});check();
    if(data?.status!=='issued')throw Error('A label is unavailable or withdrawn. Refresh certificate history.');
    lists.push(marks(data,code))
   }
   const file=format==='pdf'?sheet(lists,proof):await png(lists[0]);
   check();await authorise();check();
   const slug=proof?'Test':format==='pdf'?'Labels-'+lists.length:codes[0];
   download('Apparition-50mm-'+slug+'.'+format,file,file.type);
   tell(proof?'Test artwork ready. No certificate issued.':'Labels ready. Scan each code and compare the readings before use.')
  }finally{preparing=false}
 }
 const choices=()=>Array.from(document.querySelectorAll('#registered266 input[name="sheetChoice"]:checked'),el=>el.value);
 const handlers={
  ...library.handlers,
  sheetLabels:(_,el)=>labels(el,'pdf',choices()),
  measuredLabel:(code,el)=>labels(el,'png',[code]),
  labelTest:(_,el)=>labels(el,'png',null),
  sheetTest:(_,el)=>labels(el,'pdf',null),
  cancelInspection(){show();tell('Unapplied inputs discarded.')},
  discardPending(){show();tell('Unapplied inputs discarded.')},
  batchReset(d){if(!dirty||confirm('Reset this private plan? Unsaved estimates will be lost.'))open(fresh(d.type,today()))},
  batchUse(d){
   const row=board().scenarios.find(s=>s.id===d.scenario);if(!row)return;
   update(n=>{
    for(const k of ['price','delivery','fixed','hourly','pack','postage','overhead'])n[k]=row[k];
    Object.assign(n,{fee:row.bps,qty:row.volume,setup:0,prep:0,assembly:row.minutes,test:0,finish:0,done:0,spent:0})
   },'batch')
  },
  batchSet(d){update(n=>{
   for(const k of [...Object.keys(bills),'fee'])n[k]=pennies(d[k]);
   n.targetDate=d.targetDate;
   for(const k of [...Object.keys(tasks),'qty','capacity','done','spent'])n[k]=+d[k]
  },'run-results')},
  batchPick(id){selected=id==='new'?'':id;edit='';show()},
  batchLine(d){update((n,m)=>{
   const line=m||item(d.part.trim(),+d.per);
   Object.assign(line,{name:d.part.trim(),per:+d.per,held:+d.held,carried:pennies(d.carried),spares:+d.spares});
   if(!m)n.items.push(line);return line.id
  })},
  batchRemove(id){if(confirm('Remove the material and its quotes?'))update(n=>{n.items=n.items.filter(m=>m.id!==id);return n.items[0]?.id??''})},
  batchVendor(d){
   const v=board().suppliers.find(s=>s.id===d.supplier);if(!v)return;
   const f=$('form[data-do=batchOffer]');
   f.elements.vendor.value=v.name;f.elements.lead.value=v.lead
  },
  batchOffer(d){
   update((n,m)=>{
    const offer={id:edit||uid(),vendor:d.vendor.trim(),currency:d.currency,rate:Math.round(+d.exchange*1e6),unit:Math.round(+d.unit*1e4),moq:+d.moq,pack:+d.packSize,freight:pennies(d.freight),extra:pennies(d.extra),lead:+d.lead};
    if(edit)m.quotes=m.quotes.map(q=>q.id===edit?offer:q);
    else m.quotes.push(offer)
   })
  },
  batchSelect(d){update((n,m)=>{m.preferred=d.preferred})},
  batchEdit(id){edit=id;show();$('form[data-do=batchOffer] input')?.focus()},
  batchDrop(id){if(confirm('Remove this quote?'))update((n,m)=>{m.quotes=m.quotes.filter(q=>q.id!==id);if(m.preferred===id)m.preferred=''})},
  async batchDownload(){
   const r=revision;await authorise();if(!available()||revision!==r)return;
   download('Apparition-plan-private.json',JSON.stringify(p,null,2));if(!library.linked)dirty=false;show()
  },
  async tierCSV(){
   const r=revision;await authorise();if(!available()||revision!==r)return;
   download('Apparition-batch-comparison.csv',tierCSV(p,today()),'text/csv')
  },
  async batchCSV(){
   const r=revision;await authorise();if(!available()||revision!==r)return;
   download('Apparition-planning-private.csv',sheet(p,simulate(p,today())),'text/csv')
  },
  async batchLoad(d,form){
   const file=d.upload;if(!file||file.size>450000)throw Error('Choose a private plan file up to 450 kB.');
   const rev=revision;let next;
   try{next=validate(JSON.parse(await file.text()))}catch{throw Error('Invalid planning file. The existing plan is unchanged.')}
   await authorise();if(!available()||rev!==revision||!form.isConnected)return;
   if(!dirty||confirm('Replace the private plan with this file?')){open(next);tell('Private plan loaded for this session.')}
  }
 };
 return {view,acknowledge,inputChanged:edited,handlers:Object.fromEntries(Object.entries(handlers).map(([k,fn])=>[k,(...args)=>{if(p&&available()&&acknowledge(k))return fn(...args)}])),clear(){pending.clear();library.clear();p=null;dirty=false;edit=selected='';revision++},get dirty(){return dirty||pending.size>0}}
}
