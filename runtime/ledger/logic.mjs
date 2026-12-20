const whole=v=>Number.isSafeInteger(v)&&v>=0;
const keyOk=v=>typeof v==='string'&&v.trim().length>0;

export async function collectPages(fetchPage,identity,signal){
 const rows=[],seen=new Set();
 for(let offset=0;offset<=10000;offset+=50){
  signal?.throwIfAborted();
  const page=await fetchPage({offset,limit:50});
  signal?.throwIfAborted();
  if(!Array.isArray(page)||page.length>50)throw Error('Incomplete records. Refresh the review.');
  for(const row of page){
   const key=row?.[identity];
   if(!keyOk(key)||seen.has(key))throw Error('Records changed during review. Refresh before continuing.');
   seen.add(key);rows.push(row);
  }
  if(page.length<50)return rows;
 }
 throw Error('Too many records to confirm the full count.');
}

export function classifyStock(r){
 const n=r.physical,known=r.known_units;
 if(!whole(n))return {state:'check'};
 if(r.revision==null)return {state:n?'untracked':'empty',count:n};
 if(!whole(known)||!whole(r.covered)||known>n||r.covered!==n||r.reconciliation!==false||
  !whole(r.revision)||r.pool?.reservationIntegrity!=='consistent'||r.pool.balanceDelta!==0||
  r.pool.units!==n||r.pool.costedUnits!==known||r.pool.onHand!==n||!whole(r.available)||r.available>n||
  r.pool.available!==r.available)return {state:'check'};
 return {state:!n?'empty':n===known?'complete':'gap',count:n,known,gap:n-known,held:r.available!==n};
}

export function costSnapshot(rows){
 const items=rows.map(row=>({row,...classifyStock(row)}));
 const count=state=>items.filter(i=>i.state===state);
 const tracked=items.filter(i=>['gap','complete'].includes(i.state));
 const total=(a,k)=>a.reduce((v,i)=>v+i[k],0);
 return {items:items.filter(i=>['gap','untracked','check'].includes(i.state)).sort((a,b)=>
  ['check','gap','untracked'].indexOf(a.state)-['check','gap','untracked'].indexOf(b.state)||
  (b.gap??b.count??0)-(a.gap??a.count??0)),
  units:total(tracked,'count'),costed:total(tracked,'known'),missing:total(tracked,'gap'),
  untracked:total(count('untracked'),'count'),review:count('check').length,pools:tracked.length};
}

export function unusedSource(b,component){
 return keyOk(b.id)&&(!b.component_id||b.component_id===component)&&
  ['opening','adjustment'].includes(b.origin)&&b.cost_minor===null&&b.remaining===b.quantity&&
  whole(b.quantity)&&b.quantity>0&&b.measured===0&&!b.receipt_ref&&!b.purchase_ref;
}
export function estimateLink(stock,batches,line){
 const c=classifyStock(stock);
 if(c.state!=='gap'||c.held||!keyOk(line.id)||line.component_id!==stock.component_id||
  !whole(line.quantity)||!whole(line.received)||line.quantity<=line.received)return null;
 const sources=batches.filter(b=>b.component_id===stock.component_id&&unusedSource(b,stock.component_id));
 const max=Math.min(c.gap,line.quantity-line.received,Math.max(0,...sources.map(x=>x.remaining)));
 return max?{max,left:c.gap-max}:null;
}
export function dispatchEvidence(events,now=Date.now()){
 const data=Array.isArray(events)?events.filter(a=>a?.action==='nexus-outbound'&&a.data?.operation==='Dispatch'):[];
 return data.slice(0,8).map(({at,data:d})=>{
  const age=now-Date.parse(at);
  const valid=Number.isFinite(age)&&age>=-60000&&[d.examined,d.confirmed,d.held].every(whole)&&
   d.confirmed+d.held===d.examined&&d.examined<=3;
  const text=!valid?'Incomplete receipt':d.held?'Check before retrying':d.confirmed?'Tracking matched on eBay':'No shipment examined';
  return {at,valid,fresh:valid&&age<1200000,text,examined:d.examined,confirmed:d.confirmed,held:d.held};
 });
}

export function receiptCost(line,qty){
 const {quantity,received,merchandise_minor:goods,allocation_minor:extra}=line;
 if(!whole(quantity)||quantity===0||!whole(received)||!whole(qty)||qty===0||qty>quantity-received||
  !whole(goods)||!Number.isSafeInteger(extra)||!whole(goods+extra))return null;
 const allocated=n=>BigInt(goods+extra)*BigInt(n)/BigInt(quantity);
 return Number(allocated(received+qty)-allocated(received));
}
