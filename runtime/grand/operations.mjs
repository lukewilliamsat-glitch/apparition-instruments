import {costSnapshot,classifyStock} from './ironclad/stock-read.mjs?build=grand1';
const whole=x=>Number.isSafeInteger(x)&&x>=0;
const ok=condition=>{if(!condition)throw Error('Refresh the workshop checks.');};
const text=x=>typeof x==='string'&&x.trim().length>0;
const unique=(rows,key)=>Array.isArray(rows)&&rows.every(x=>text(x?.[key]))&&new Set(rows.map(x=>x[key])).size===rows.length;
const names=['Order retrieval','Order import','Financial retrieval','Financial reconciliation','Listing stock','Dispatch'];
export function supervision(data){
 ok(unique(data?.jobs,'operation')&&data.jobs.length===names.length&&data.jobs.every(x=>names.includes(x.operation)&&text(x.state)&&whole(x.pending)));
 return data.jobs.filter(x=>x.state!=='current'||x.pending>0);
}
export function health(r){
 ok([r?.movementErrors,r?.receiptErrors,r?.reviewCount,r?.orderCount,r?.market].every(whole));
 ok(Array.isArray(r.reviews)&&r.reviews.length===Math.min(30,r.reviewCount)&&r.reviews.every(x=>text(x.ref)&&Number.isSafeInteger(x.amount)));
 ok(unique(r.orders,'id')&&r.orders.length===Math.min(30,r.orderCount)&&r.orders.every(x=>text(x.ref)&&text(x.issue)));
 return r;
}
export function coverage(rows,checks){
 ok(unique(rows,'component_id')&&Array.isArray(checks?.inactive)&&checks.inactive.length<1000&&checks.inactive.every(text));
 const inactive=new Set(checks.inactive);
 const active=costSnapshot(rows.filter(r=>!inactive.has(r.component_id)));
 const untracked=active.items.filter(i=>i.state==='untracked').map(i=>i.row.component_id);
 const gaps=active.items.filter(i=>i.state==='gap');
 return {...active,untrackedIds:untracked,gaps};
}
export function recipes(rows,foundry,inactive=[]){
 ok(Array.isArray(inactive)&&inactive.length<1000);
 ok(unique(rows,'component_id')&&unique(foundry?.components,'id')&&unique(foundry?.recipes,'output'));
 const catalogue=new Map(foundry.components.map(c=>[c.id,c]));
 const inventory=new Map(rows.map(c=>[c.component_id,c]));
 return foundry.recipes.map(r=>{
  const ids=[r.output,r.capacitor,...(r.resistor==null?[]:[r.resistor])];
  const name=catalogue.get(r.output)?.name||'Saved recipe';
  const link='/admin/ironclad/?view=manufacturing&output='+encodeURIComponent(r.output);
  const types=['treble-bleeds','capacitors','resistors'];
  const group=ids.map(id=>inventory.get(id));
  if(ids.some((id,i)=>{
   const a=catalogue.get(id),b=group[i];
   return inactive.includes(id)||!a||!b||a.category!==types[i]||a.category!==b.category||!whole(a.available)||
    a.available!==b.available||!whole(b.physical)||b.available>b.physical||['check','untracked'].includes(classifyStock(b).state);
  }))return {name,link,capacity:null};
  const [out,...parts]=group;
  return {name,link,finished:out.available,capacity:Math.min(...parts.map(x=>x.available)),
   shared:parts.filter(x=>foundry.recipes.some(other=>other.output!==r.output&&[other.capacitor,other.resistor].includes(x.component_id))).map(x=>x.category),
   gap:classifyStock(out).gap||0,unpriced:parts.some(x=>classifyStock(x).state==='gap')};
 });
}
const stages={awaiting:'Awaiting packing',packing:'Packing in progress',packed:'Packed'};
export function packingRows(v,totals){
 ok(v?.schema===1&&unique(v.rows,'id')&&typeof v.has_more==='boolean'&&v.rows.length<=50);
 const byStage={awaiting:0,packing:0,packed:0};
 for(const r of v.rows){
  ok(text(r.reference)&&Object.hasOwn(stages,r.stage)&&typeof r.postage_recorded==='boolean');
  byStage[r.stage]++;
 }
 if(totals)ok(Object.keys(byStage).every(k=>whole(totals[k])&&(v.has_more?byStage[k]<=totals[k]:byStage[k]===totals[k])));
 return v.rows.map(r=>({label:r.reference+' · '+stages[r.stage]+(r.stage==='packed'&&!r.postage_recorded?' · check postage':''),
  href:'/admin/quartermaster/?order='+encodeURIComponent(r.id)}));
}
