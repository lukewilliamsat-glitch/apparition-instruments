import {classifyStock,whole} from './stock-read.mjs?build=grand1';
import {allocateShared} from './model.mjs?build=nocturne89-nexus';

const need=(ok,message)=>{if(!ok)throw Error(message);};
const count=(q,max=100000)=>whole(q)&&q>0&&q<=max;
const shift=(today,n)=>n>36500?null:new Date(Date.parse(today)+n*86400000).toISOString().slice(0,10);
export const windows=[7,30,90];
export const defaults={span:30,lead:14,safety:7,cycle:30,slow:180,credit:false};
const empty=()=>({7:0,30:0,90:0,direct:0,kit:0,pack:0,manual:0,last:null});

// A historical SKU may have changed hands. Never substitute another item
// when the linked product ID is missing, even if its old SKU is in use.
export function resolveProduct(inventory,productId='',sku=''){
 if(!productId&&!sku)return {query:'',row:null,notice:''};
 const matches=inventory.filter(s=>productId?s.component_id===productId:s.sku===sku);
 if(matches.length!==1)return {query:'',row:null,notice:matches.length?
  'This link matches several records. No component was selected. Choose one from the list.':
  'This product is unavailable in current inventory. No component was selected. Showing all stock.'};
 const row=matches[0],renamed=sku&&row.sku!==sku;
 return {row,query:row.sku||row.component_id,notice:renamed?
  'The recorded SKU differs from the current one. The product ID matches. Check the selling unit before ordering.':''};
}

// Trust frozen per-unit requirements over current catalogue definitions. A
// component quantity already recorded in singles must never be doubled again.
export function aggregate({inventory,sales,today},overrides=new Map()){
 const inventoryIds=new Set(inventory.map(r=>r.component_id)),pools=new Map(inventory.map(r=>[r.component_id,empty()]));
 const gaps=[],missing=new Map(),aliases=new Map(),skus=new Map();
 for(const r of inventory){
  if(r.sku)skus.set(r.sku,skus.has(r.sku)?null:r.component_id);
 }
 let partial=0,lines=0;
 for(const order of sales?.orders??[]){
  const age=(Date.parse(today)-Date.parse(order.day))/86400000;
  need(count(age,90),'Unexpected commercial date.');
  if(order.partial)partial++;
  if(!Array.isArray(order.items)||!order.items.length){gaps.push('Order without saved items');continue;}
  for(const item of order.items){
   const snap=item?.snapshot??{},q=item?.quantity,sku=item?.sku||snap.sku||'',id=item?.productId||snap.componentId;
   lines++;
   if(!count(q)){gaps.push('Missing unit count');continue;}
   let parts=snap.stockRequirements,kind='kit';
   if(item?.type==='component'){
    kind='pack';
    if(parts==null){
     if(!id||(snap.componentId&&id!==snap.componentId)){gaps.push('Component identity mismatch');continue;}
     const pack=typeof sku==='string'&&sku.match(/^(.+)-M(02|04)$/);
     if(pack){
      const single=pack[1]+'-S01',target=skus.get(single),key=JSON.stringify([id,sku]);
      if(!target||target===id){gaps.push('Unverified set • '+sku);continue;}
      aliases.set(key,{sku,single,target,units:Number(pack[2])});
      if(!overrides.has(key)){missing.set(key,(missing.get(key)||0)+q);continue;}
      parts=[{componentId:target,quantity:Number(pack[2])}];kind='manual';
     }else{
      if(snap.matchedSetId||snap.exactUnitIds||/-M\d+$/i.test(sku)){gaps.push('Set without unit evidence');continue;}
      parts=[{componentId:id,quantity:1}];kind='direct';
     }
    }
   }else if(!['assembly','kit','bundle','addon'].includes(item?.type)){gaps.push('Unknown product type');continue;}
   if(!Array.isArray(parts)||!parts.length||parts.length>100||
    parts.some(p=>!inventoryIds.has(p?.componentId)||!count(p.quantity,10000))||
    new Set(parts.map(p=>p.componentId)).size!==parts.length){gaps.push('Missing or ambiguous parts list');continue;}
   for(const p of parts){
    const n=p.quantity*q,pool=pools.get(p.componentId);
    for(const d of windows)if(age<=d)pool[d]+=n;
    pool[kind]+=n;
    pool.last=pool.last>order.day?pool.last:order.day;
   }
  }
 }
 const unresolved=gaps.length+missing.size;
 return {pools,aliases,missing,gaps,unresolved,partial,lines,complete:!!sales&&!unresolved};
}

export function forecast(stock,units,today,settings=defaults,{inactive=false,complete=true}={}){
 const {span,lead,safety,cycle,slow,credit}=settings;
 need(windows.includes(span)&&whole(lead)&&lead<=730&&whole(safety)&&safety<=730&&count(cycle,730)&&count(slow,3650),'Check your forecast settings.');
 const state=classifyStock(stock),available=stock.available,physical=stock.physical,incoming=stock.incoming;
 const valid=['complete','gap','empty'].includes(state.state)&&whole(available)&&available<=physical&&whole(incoming);
 const known=valid&&whole(stock.pool?.knownValueMinor)&&stock.known_units>0?stock.pool.knownValueMinor:null;
 const n=units[span];
 need(whole(n)&&n<1e11,'Check the sales quantities.');
 const cover=valid&&n?available*span/n:null;
 const runout=cover==null?null:shift(today,Math.floor(cover));
 const position=valid?available+(credit?incoming:0):null;
 const trigger=Math.ceil(n*(lead+safety)/span),target=Math.ceil(n*(lead+safety+cycle)/span);
 const blocked=!valid||inactive!==false;
 const due=n>0&&!blocked&&position<=trigger;
 const suggested=blocked||!n||!complete&&!due?null:due?Math.max(0,target-position):0;
 const idle=complete&&valid&&available>0&&(!units[90]||available*90>=slow*units[90]);
 const risk=cover!=null&&cover<lead;
 const slowValue=idle&&state.state==='complete'&&known!=null&&physical?Math.round(known*available/physical):null;
 return {stock,units,valid,known,cover,runout,position,trigger,target,blocked,due,suggested,idle,risk,slowValue,
   status:inactive===true?'Inactive':blocked?'Review stock':!complete?(due?'Reorder · partial':'Partial evidence'):due?'Reorder':risk?'Check arrivals':idle?'Slow stock':!n?'No recent sales':'Covered'};
}

export function unitMicro(text){
 const raw=String(text).trim().replace(/^\./,'0.');
 need(/^\d{1,5}(?:\.\d{1,6})?$/.test(raw),'Use a GBP unit price with up to six decimals.');
 const [x,y='']=raw.split('.');
 const n=Number(x)*1000000+Number(y.padEnd(6,'0'));
 need(n>0,'Each price must be positive.');
 return n;
}

export function parseTiers(text){
 const rows=text.trim().split(/[\n,]+/);
 need(rows.length<=30,'Use up to 30 price breaks.');
 const steps=rows.map(row=>{
  const parts=row.trim().split(/\s*(?:@|:|=)\s*|\s+/);
  need(parts.length===2&&/^\d+$/.test(parts[0])&&count(Number(parts[0])),'Use one break per line, such as 100 @ 0.58.');
  return {min:Number(parts[0]),micro:unitMicro(parts[1])};
 }).sort((a,b)=>a.min-b.min);
 need(new Set(steps.map(s=>s.min)).size===steps.length,'Each price break must start at a different quantity.');
 return steps;
}

export function merchandise(line,quantity){
 need(count(quantity)&&quantity>=line.minimum&&quantity%line.pack===0,'Quantity must meet the minimum and whole pack size.');
 const tier=line.tiers.filter(t=>t.min<=quantity).at(-1);
 need(tier,'Quantity falls below the first price break.');
 const goods=Number((BigInt(tier.micro)*BigInt(quantity)+5000n)/10000n);
 need(goods>0,'The line rounds below one penny.');
 return goods;
}

// One currency, one supplier, one shipment. Keep line totals in integer pence,
// including freight splits, aligned with the purchase editor's quantity option.
export function basket(lines,terms){
 need(whole(terms.freight)&&terms.freight<=1e9&&(terms.free==null||whole(terms.free)&&terms.free<=1e9),'Check your delivery terms.');
 need(lines.length<=30&&new Set(lines.map(l=>l.id)).size===lines.length,'Use one line per component and up to 30 lines.');
 const amounts=lines.map(l=>merchandise(l,l.quantity));
 const goods=amounts.reduce((a,b)=>a+b,0);
 const freight=!lines.length||terms.free!=null&&goods>=terms.free?0:terms.freight;
 const shares=lines.length?allocateShared(freight,lines.map(l=>l.quantity)):[];
 return {goods,freight,total:goods+freight,rows:lines.map((l,i)=>({...l,goods:amounts[i],landed:amounts[i]+shares[i],unit:(amounts[i]+shares[i])/l.quantity}))};
}

export function compare(line,rest,terms){
 const {minimum,pack,wanted,tiers}=line;
 need([minimum,pack,wanted].every(x=>count(x))&&tiers.length,'Check target, minimum and pack size.');
 const up=q=>Math.ceil(Math.max(q,minimum,wanted,tiers[0].min)/pack)*pack;
 const candidates=new Set(tiers.map(t=>up(t.min)));
 const other=basket(rest,terms).goods;
 if(terms.free!=null&&terms.freight>0&&terms.free>other){
  for(const t of tiers){
   const threshold=up(Math.ceil(((terms.free-other)*10000-5000)/t.micro));
   if(threshold>=t.min&&tiers.filter(tier=>tier.min<=threshold).at(-1)===t)candidates.add(threshold);
  }
 }
 const results=[...candidates].filter(q=>q<=100000).sort((a,b)=>a-b).map(quantity=>{
  const b=basket([...rest,{...line,quantity}],terms);
  return {...b.rows.at(-1),freight:b.freight,total:b.total};
 });
 need(results.length,'Rounded quantity exceeds 100,000 units.');
 return {results,least:results.reduce((a,b)=>b.total<a.total?b:a),best:results.reduce((a,b)=>b.landed*a.quantity<a.landed*b.quantity?b:a)};
}
