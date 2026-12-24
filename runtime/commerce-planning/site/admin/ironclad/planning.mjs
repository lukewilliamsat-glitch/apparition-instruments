import {loadPlan} from './planning-data.mjs?v=ironclad-vii';
import {resolveProduct,aggregate,forecast,defaults,windows,parseTiers,compare,basket} from './planning-model.mjs?v=ironclad-vii';
import {money,pence} from './model.mjs?build=nocturne89-nexus';

function el(tag,text,cls){
 const n=document.createElement(tag);
 if(cls)n.className=cls;
 if(text!=null)n.textContent=String(text);
 return n;
}
function block(cls,...children){const n=el('div',null,cls);n.append(...children);return n;}
function button(label,click,primary=false){
 const b=el('button',label,primary?'primary':'');
 b.type='button';b.addEventListener('click',click);return b;
}
function input(title,value='',type='text',choices=null){
 const label=el('label',title);
 const n=el(choices?'select':type==='textarea'?'textarea':'input');
 if(choices)for(const [id,text] of choices)n.append(new Option(text,id));
 else{
  if(type==='integer'||type==='decimal'){n.type='text';n.inputMode=type==='integer'?'numeric':'decimal';}
  else if(type!=='textarea')n.type=type;
  n.autocomplete='off';n.maxLength=type==='textarea'?1500:120;
 }
 n.setAttribute('aria-label',title);
 if(type==='checkbox'){label.className='ip-check';n.checked=value;}else n.value=value;
 label.append(n);
 return {n,label};
}
function select(title,options,initial=''){return input(title,initial,'select',options);}
function integer(field,min=0,max=100000){
 const raw=field.n.value.trim();
 if(!/^\d+$/.test(raw)||Number(raw)<min||Number(raw)>max){
  field.n.focus();throw Error(field.n.getAttribute('aria-label')+' must be a whole number from '+min+' to '+max+'.');
 }
 return Number(raw);
}
const grid=(...fields)=>block('ip-fields',...fields.map(f=>f.label));
const actions=(...children)=>block('actions',...children);
const metric=(label,value,detail)=>block('ip-metric',el('small',label),el('b',value),el('small',detail));
const unitMoney=minor=>'£'+(minor/100).toFixed(4);
const counted=(n,label)=>digits(n)+' '+label+(n===1?'':'s');
const digits=value=>value?.toLocaleString('en-GB')??'—';
const titleDay=day=>day?new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):'—';
const note=(label,detail)=>block('ip-stack',el('strong',label),el('small',detail));
const nameOf=s=>s.name||s.sku||s.component_id;

function table(title,heads,rows,cls=''){
 const t=el('table');t.setAttribute('aria-label',title);
 const header=el('thead'),head=el('tr'),body=el('tbody');
 for(const h of heads){const cell=el('th',h);cell.scope='col';head.append(cell);}
 header.append(head);t.append(header,body);
 for(const values of rows){
  const row=el('tr');
  for(const [index,value] of values.entries()){
   const td=el('td');td.dataset.label=heads[index];
   td.append(value??'—');row.append(td);
  }
  body.append(row);
 }
 return block('ip-table '+cls,t);
}
const link=(path,text)=>{
 const a=el('a',text);a.href=path;a.target='_blank';a.rel='noopener noreferrer';return a;
};
function reveal(node){node.hidden=false;node.scrollIntoView({block:'start',behavior:'instant'});node.focus({preventScroll:true});}

export async function planner({repository,signal,go,sku,productId}){
 const data=await loadPlan(repository,signal);
 signal.throwIfAborted();
 const {inventory,today,sales}=data;
 const panel=el('section',null,'ip');
 panel.setAttribute('aria-label','Purchase planner');
 const top=block('ip-top',block('',el('p','IRONCLAD VII','kicker'),el('h2','Purchase planner')),
   button('Refresh evidence',()=>{
    if(!drafts.size||confirm('Clear the working baskets and load current sales and stock?'))go('planning');
   }));
 const metrics=block('ip-metrics'),evidence=el('details'),scope=el('p'),status=el('p'),listing=block('ip-list'),review=block('ip-review'),basketArea=block('ip-baskets');
 status.setAttribute('role','status');review.tabIndex=basketArea.tabIndex=-1;review.hidden=basketArea.hidden=true;
 const filters=el('details'),lead=input('Lead time · days',defaults.lead,'integer'),safety=input('Safety · days',defaults.safety,'integer'),
  cycle=input('Order cycle · days',defaults.cycle,'integer'),slow=input('Slow above · days',defaults.slow,'integer'),
  credit=input('Count all open receipts as arriving in time',false,'checkbox');
 const settingsError=el('p',null,'error');settingsError.setAttribute('role','alert');
 const span=select('Sales window',windows.map(x=>[x,x+' days']),defaults.span);
 const choice=resolveProduct(inventory,productId,sku),notice=el('p',choice.notice,'ip-hint');
 notice.hidden=!choice.notice;
 const search=input('Search component or SKU',choice.query,'search'),filter=select('Show',[['','All stock'],['due','Reorder'],['risk','Before next delivery'],['idle','Slow stock'],['blocked','Review / inactive'],['missing','Cost gaps']]);
 filters.append(el('summary','Forecast assumptions'),grid(lead,safety,cycle,slow),credit.label,
  el('p','Use your supplier’s lead time. Reorder when stock is at or below lead time plus safety cover. Top up by a further order cycle. Cover excludes incoming stock. Only count open receipts when all will arrive in time.'),
  actions(button('Update forecast',()=>{try{
   config={...config,lead:integer(lead,0,730),safety:integer(safety,0,730),cycle:integer(cycle,1,730),slow:integer(slow,1,3650),credit:credit.n.checked};
   settingsError.textContent='';filters.open=false;refresh();
  }catch(e){settingsError.textContent=e.message;}},true)),settingsError);
 const jump=button('View baskets',()=>reveal(basketArea));jump.hidden=true;
 const toolbar=block('ip-toolbar',search.label,filter.label,span.label,jump);
 panel.append(top,scope,metrics,filters,evidence,notice,toolbar,status,listing,review,basketArea);
 let config={...defaults},summary,rows=[],offset=0,selected=null,active='',comparison=null;
 const overrides=new Set(),drafts=new Map(),termsBySupplier=new Map(),quotes=new Map();
 const inactive=s=>data.inactive?data.inactive.has(s.component_id):null;
 const forecastFor=(s,days=config.lead)=>forecast(s,summary.pools.get(s.component_id),today,{...config,lead:days},
  {inactive:inactive(s),complete:summary.complete});
 function refresh(){
  summary=aggregate(data,overrides);
  rows=inventory.map(s=>forecastFor(s)).sort((a,b)=>Number(b.due)-Number(a.due)||Number(b.risk)-Number(a.risk)||
   (a.cover??Infinity)-(b.cover??Infinity)||nameOf(a.stock).localeCompare(nameOf(b.stock),'en-GB'));
  const idle=rows.filter(r=>r.idle&&!r.blocked),total=idle.reduce((n,r)=>n+(r.slowValue??0),0),unknown=idle.filter(r=>r.slowValue==null).length;
  const missing=rows.filter(r=>r.stock.physical&&(!r.valid||r.known==null||r.stock.known_units!==r.stock.physical)).length;
  const incomplete=!summary.complete;
  scope.textContent='Through '+titleDay(new Date(Date.parse(today)-86400000).toISOString().slice(0,10))+' · '+(sales?sales.orders.length+(sales.orders.length===1?' paid order':' paid orders')+' in 90 complete UK days':'Sales unavailable')+' · '+config.lead+' days lead + '+config.safety+' safety + '+config.cycle+' cycle'+(config.credit?' · Incoming included':'');
  metrics.replaceChildren(metric('Reorder',sales?rows.filter(r=>r.due).length:'—',incomplete?'Mapped demand only':'Components due now'),
   metric('At risk',sales?rows.filter(r=>r.risk&&!r.blocked).length:'—','May run out before delivery'),
   metric('Slow stock',incomplete?'—':money(total),incomplete?'Coverage incomplete':counted(idle.length,'item')+' · '+unknown+' unpriced'),
   metric('Cost gaps',missing,'Items with missing or disputed costs'));
  evidence.replaceChildren(el('summary',!sales?'Sales could not be verified':incomplete?'Partial demand · '+summary.unresolved+' unresolved lines or groups':'How these forecasts work'));
  evidence.classList.toggle('ip-warning',incomplete||!data.inactive);
  if(!sales)evidence.append(el('p','Refresh to retry. Sales rates, reorder quantities and slow stock are unavailable. Stock counts are shown separately.'));
  if(sales){
   evidence.append(el('p',counted(summary.lines,'order line')+' · '+counted(sales.excluded,'record')+' excluded · '+counted(summary.partial,'partially refunded order')+' included at original quantities. Test, archived, cancelled and fully refunded orders are excluded.'),
    el('p','Each physical unit is counted once from the saved order, including kit parts and saved set requirements. No deduction is inferred for loose manufacturing inputs. Historical sales are not adjusted for out-of-stock days.'),
    el('p','Slow stock has no mapped demand in 90 days or at least '+config.slow+' days of cover at that rate. Value uses available units at average recorded cost. Unpriced or disputed stock is excluded.'));
   if(incomplete)evidence.append(el('p','Unresolved lines are excluded. The rates below are lower bounds and may understate demand. Check the order history before buying.'));
   if(summary.gaps.length){
    const unique=new Set(summary.gaps);
    for(const reason of [...unique].slice(0,10))evidence.append(el('p',reason+' × '+summary.gaps.filter(x=>x===reason).length));
   }
   if(summary.aliases.size){
    evidence.append(el('p','Sets without a saved parts list require confirmation. Only select a rule if every affected sale recorded a count of sets, not a count already converted to singles. These assumptions apply to this scenario only.'));
    for(const [key,a] of summary.aliases){
     const choice=input('Use '+a.units+' × '+a.single+' per '+a.sku,overrides.has(key),'checkbox');
     choice.n.onchange=()=>{if(choice.n.checked)overrides.add(key);else overrides.delete(key);refresh();};
     evidence.append(choice.label);
    }
   }
  }
  if(!data.inactive)evidence.append(el('p','Active inventory status unavailable. Suggestions and draft purchases are disabled.'));
  if(incomplete||!data.inactive)evidence.open=true;
  offset=0;paint();
  if(selected)inspect(selected,false);
 }
 function paint(){
  const q=search.n.value.trim().toLowerCase(),kind=filter.n.value;
  const hits=rows.filter(r=>[r.stock.name,r.stock.sku,r.stock.component_id].some(t=>String(t??'').toLowerCase().includes(q))&&
   (!kind||(kind==='missing'?r.stock.physical&&(!r.valid||r.known==null||r.stock.known_units!==r.stock.physical):r[kind])));
  const slice=hits.slice(offset,offset+20);
  status.textContent=hits.length?'Showing '+(offset+1)+'–'+(offset+slice.length)+' of '+hits.length+' · Sales show units and daily rate.':'No matching components.';
  listing.replaceChildren();
  if(!slice.length)return;
  const cells=slice.map(r=>{
   const s=r.stock,parts=note(nameOf(s),s.sku||s.component_id);
   const badge=el('span',r.blocked?r.status:!sales?'No sales data':r.status,'ip-flag');
   if(r.due||r.risk||r.blocked)badge.classList.add('ip-hot');
   parts.append(badge);
   const rates=windows.map(w=>sales?note(digits(r.units[w]),(r.units[w]/w).toFixed(2)+'/day'):'—');
   const onHand=note(r.valid?digits(s.available):'Review',digits(s.incoming)+' incoming');
   const cover=r.cover==null?'—':note(r.cover.toFixed(1)+' d',r.runout?titleDay(r.runout):'Over 100 years');
   const buy=actions(button('Plan',()=>inspect(s.component_id,true)));buy.firstChild.setAttribute('aria-label','Plan '+(s.sku||nameOf(s)));
   return [parts,onHand,...rates,cover,note(r.suggested==null?'—':digits(r.suggested),r.idle?'Slow · '+money(r.slowValue):'units'),buy];
  });
  listing.append(table('Sales velocity and stock cover',['Component','Available','7 days','30 days','90 days','Est. cover','Order now','Review'],cells,'ip-velocity'));
  const pager=actions();
  if(offset>0)pager.append(button('Previous',()=>{offset-=20;paint();listing.scrollIntoView({block:'start'});}));
  if(offset+20<hits.length)pager.append(button('Next',()=>{offset+=20;paint();listing.scrollIntoView({block:'start'});}));
  listing.append(pager);
 }
 search.n.oninput=filter.n.onchange=()=>{notice.hidden=true;offset=0;paint();};
 span.n.onchange=()=>{config.span=Number(span.n.value);refresh();};

 function inspect(id,scroll){
  const row=rows.find(r=>r.stock.component_id===id);if(!row)return;
  selected=id;
  const s=row.stock,u=row.units;
  review.replaceChildren(block('ip-top',block('',el('p',s.sku||id,'kicker'),el('h3',nameOf(s))),button('Close',()=>{selected=null;review.hidden=true;review.replaceChildren();})));
  review.append(block('ip-metrics',
   metric('Physical',digits(s.physical),digits(s.available)+' available'),
   metric('Trigger',sales?digits(row.trigger):'—',config.span+' day rate'),
   metric('Target',sales?digits(row.target):'—','Includes order cycle'),
   metric('Costed value',money(row.known),counted(s.known_units,'costed unit'))));
  if(sales)review.append(el('p','90-day use · '+u.direct+' loose units · '+u.pack+' in packs · '+u.kit+' in builds'+(u.manual?' · '+u.manual+' assumed from sets':'')+' · Last sale '+titleDay(u.last)));
  if(s.sku)review.append(link('/admin/omniscience/?sku='+encodeURIComponent(s.sku)+'&productId='+encodeURIComponent(id),'Compare selling prices ↗'));
  if(row.blocked)review.append(el('p','Confirm active status, holds and physical balances in Stock health before planning this item.','error'));
  else quoteEditor(row);
  if(scroll)reveal(review);else review.hidden=false;
 }

 function quoteEditor(row){
  const s=row.stock,id=s.component_id;
  const choices=[['','Compare without a supplier'],...data.suppliers.map(r=>[r.id,r.name])];
  if(!data.supplierRead)review.append(el('p','The supplier list could not be loaded. You can compare a standalone quote.','error'));
  const supplier=select('Supplier',choices,active),terms=block('ip-terms'),editor=block('ip-editor');
  review.append(el('h3','Supplier quote'),el('p','Use GBP prices including VAT, duty and fees. Enter delivery once per supplier. All quotes and baskets stay in this view only.'),supplier.label,terms,editor);
  const edit=()=>{
   active=supplier.n.value;
   const supplierId=active,lines=drafts.get(active)??[],prior=lines.find(l=>l.id===id);
   const ref=JSON.stringify([active,id]),memo=quotes.get(ref);
   const proposal=termsBySupplier.get(active)??{lead:config.lead,freight:0,free:null};
   const format=n=>(n/100).toFixed(2);
   const delay=input('Supplier lead · days',proposal.lead,'integer'),freight=input('Basket delivery £',format(proposal.freight),'decimal'),free=input('Free from £ (optional)',proposal.free==null?'':format(proposal.free),'decimal');
   const suggestion=el('p',null,'ip-hint');
   const settings=forecastFor(s,proposal.lead);
   const wanted=input('Units to price',memo?.wanted||prior?.quantity||settings.suggested||'','integer'),
    minimum=input('Minimum order',memo?.minimum||1,'integer'),pack=input('Pack size',memo?.pack||1,'integer'),tiers=input('Price breaks · quantity @ £ each',memo?.text||'','textarea');
   tiers.n.placeholder='1 @ 0.74\n100 @ 0.62\n250 @ 0.54';
   tiers.n.rows=4;
   const error=el('p',null,'error');error.setAttribute('role','alert');
   const display=block('ip-summary');
   const clear=()=>{display.replaceChildren();error.textContent='';};
   const advise=(choose=false)=>{
    clear();try{
     const current=forecastFor(s,integer(delay,0,730));
     suggestion.textContent=(current.suggested==null?'No forecast quantity. Enter a quantity to compare.':
      'Suggested purchase · '+counted(current.suggested,'unit')+(current.risk?' · Check arrivals before the lead time elapses.':''))+
       (s.incoming?' · '+s.incoming+' already on order.':'')+(!summary.complete?' · Incomplete demand.':'');
     if(choose)wanted.n.value=current.suggested||'';
    }catch(e){suggestion.textContent=e.message;}
   };
   advise();delay.n.onchange=()=>advise(true);
   const apply=()=>{
    clear();
    try{
     if(!freight.n.value.trim())throw Error('Confirm the delivery amount or enter 0 for free delivery.');
     const terms={freight:pence(freight.n.value),free:free.n.value.trim()?pence(free.n.value):null,lead:integer(delay,0,730)};
     const line={id,sku:s.sku,name:nameOf(s),minimum:integer(minimum,1),pack:integer(pack,1),wanted:integer(wanted,1),tiers:parseTiers(tiers.n.value),text:tiers.n.value};
     const rest=lines.filter(l=>l.id!==id);
     const {results,least,best}=compare(line,rest,terms);
     quotes.set(ref,line);
     const base=results[0],rate=row.units[config.span]/config.span;
     display.append(block('ip-callout',note('Lowest basket total · '+counted(least.quantity,'unit'),money(least.total)+' including delivery'),
       note('Lowest landed unit · '+counted(best.quantity,'unit'),unitMoney(best.unit)+' each · '+money(best.total-base.total)+' extra cash vs minimum')));
     display.append(table('Supplier price break comparison',['Units','Goods','Landed each','Cover added','Basket total','Choice'],
      results.map(option=>{
       const stage=button(prior?'Replace line':'Add to basket',()=>{
        if(signal.aborted||!display.isConnected)return;
        drafts.set(supplierId,[...rest,{...line,quantity:option.quantity}]);
        termsBySupplier.set(supplierId,terms);
        edit();paintBaskets();reveal(basketArea);
       },option===least);
       return [note(digits(option.quantity),option===least?'Lowest outlay':option===best?'Best unit':''),
        money(option.goods),unitMoney(option.unit),rate?(option.quantity/rate).toFixed(1)+' d':'—',money(option.total),stage];
      })));
     display.append(el('p','Rounded to full packs. Basket total includes other lines for this supplier. Adding or replacing a line applies these delivery terms to the whole basket.'));
    }catch(e){error.textContent=e.message;}
   };
   terms.replaceChildren(grid(delay,freight,free),suggestion);
   editor.replaceChildren(grid(wanted,minimum,pack),tiers.label,actions(button('Compare quantities',apply,true),button('Use suggestion',()=>advise(true))),error,display);
   terms.oninput=editor.oninput=clear;
  };
  supplier.n.onchange=edit;edit();
 }

 function paintBaskets(){
  basketArea.replaceChildren();basketArea.hidden=jump.hidden=!drafts.size;
  if(!drafts.size)return;
  basketArea.append(block('ip-top',el('h3','Working baskets'),button('Back to stock',()=>listing.scrollIntoView({block:'start'}))),
   el('p','Separate supplier scenarios. Check for duplicate components across baskets before ordering. Delivery is split by unit count. Leaving the planner clears these drafts.'));
  for(const [supplierId,lines] of drafts){
   const terms=termsBySupplier.get(supplierId),result=basket(lines,terms);
   const supplier=data.suppliers.find(s=>s.id===supplierId);
   const box=block('ip-basket',block('ip-top',el('h3',supplier?.name||'Standalone estimate'),el('strong',money(result.total))));
   box.append(el('p',money(result.goods)+' parts + '+money(result.freight)+' delivery · '+terms.lead+' days lead'));
   box.append(table('Draft order',['Component','Units','Goods','Landed each','Actions'],result.rows.map(line=>[
    note(line.name,line.sku),digits(line.quantity),money(line.goods),unitMoney(line.unit),
    actions(button('Edit',()=>{active=supplierId;inspect(line.id,true);}),
     button('Remove',()=>{
      const left=lines.filter(r=>r.id!==line.id);
      if(left.length)drafts.set(supplierId,left);else drafts.delete(supplierId);
      if(selected)inspect(selected,false);
      paintBaskets();
     }))])));
   if(supplier){
    const prepare=button('Review in Procurement',()=>{
     if(signal.aborted||!box.isConnected)return;
     const raw=result.rows.map(l=>({component_id:l.id,name:l.name,sku:l.sku,quantity:l.quantity,merchandise_minor:l.goods}));
     go('purchases',{editor:'new',raw,plan:{supplierId,freight:result.freight},intent:'Planning estimate in GBP. Verify quantities, supplier prices and delivery before saving.'});
    },true);
    box.append(actions(prepare),el('small','Opens an unsaved GBP purchase and clears all working baskets. No stock or documents change.'));
   }
   basketArea.append(box);
  }
 }
 refresh();
 if(choice.row)inspect(choice.row.component_id,false);
 return panel;
}
