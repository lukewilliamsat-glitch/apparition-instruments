export const empty=()=>({version:1,suppliers:[],orders:[],lots:[],builds:[],tickets:[],scenarios:[]});
export const stages=['Planned','Assembled','Continuity checked','Function tested','Released to bench archive'];
export const priorities=['Routine','Urgent'];
export const ticketStages=['Open','Waiting','Resolved'];
export const statuses=['Draft','Ordered','Part received','Received'];
export const kinds=['Les Paul harness','Strat harness','Tele harness','Treble bleed','Custom assembly'];
const key=v=>typeof v==='string'&&/^[a-z0-9-]{1,64}$/i.test(v);
const line=(v,size=130)=>typeof v==='string'&&v.trim().length>0&&v.length<=size;
const amount=(n,min=0,max=100000000)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const day=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d);
function check(x,message='Check the record values.'){if(!x)throw Error(message)}
const unique=values=>new Set(values).size===values.length;
export const receipts=(b,id)=>b.lots.filter(l=>l.order===id).reduce((v,x)=>v+x.qty,0);
export const assigned=(b,id)=>b.builds.reduce((v,x)=>v+x.parts.filter(p=>p.lot===id).reduce((v,p)=>v+p.qty,0),0);
export const stage=(b,o)=>!o.ordered?0:!receipts(b,o.id)?1:receipts(b,o.id)<o.qty?2:3;
export const landed=o=>o.unit*o.qty+o.shipping;
export const buildCost=(b,build)=>Math.round(build.parts.reduce((v,l)=>{
 const o=b.orders.find(x=>x.id===b.lots.find(y=>y.id===l.lot).order);
 return v+l.qty*landed(o)/o.qty
},0));
export function forecast(s,change=0){
 const sales=s.price+s.delivery,fees=Math.round(sales*s.bps/10000)+s.fixed;
 const labour=Math.round(s.minutes*s.hourly/60),parts=Math.round(s.parts*(1+change/100));
 const cash=sales-fees-parts-s.pack-s.postage;
 const net=cash-labour;
 return {sales,fees,labour,parts,cash,net,margin:sales?100*net/sales:0,period:net*s.volume-s.overhead,breakEven:net>0?Math.ceil(s.overhead/net):null};
}
export function validate(b){
 check(b?.version===1);
 const ids=[];
 for(const k of Object.keys(empty()).slice(1)){
  check(Array.isArray(b[k])&&b[k].length<=1500);
  for(const item of b[k]){check(key(item?.id));ids.push(item.id)}
 }
 check(unique(ids),'Duplicate record key.');
 for(const rows of [b.suppliers,b.orders,b.lots,b.builds,b.tickets,b.scenarios]){
  check(rows.every(x=>line(x.name))&&unique(rows.map(x=>x.name.trim().toLowerCase())),'Use a unique name or reference in this section.');
 }
 for(const s of b.suppliers)check(line(s.terms,300)&&amount(s.lead,0,730));
 for(const o of b.orders)check(b.suppliers.some(s=>s.id===o.supplier)&&line(o.sku)&&amount(o.qty,1,100000)&&amount(o.unit,0,1000000)&&amount(o.shipping)&&day(o.due)&&typeof o.ordered==='boolean'&&receipts(b,o.id)<=o.qty,'Check supplier, amounts and ordered quantity.');
 for(const l of b.lots)check(b.orders.some(o=>o.id===l.order&&o.ordered)&&amount(l.qty,1,100000)&&line(l.qc,400)&&day(l.date)&&['Hold','Pass','Reject'].includes(l.verdict)&&assigned(b,l.id)<=l.qty,'Lot not ordered or already assigned beyond the recorded quantity.');
 for(const x of b.builds){
  check(kinds.includes(x.type)&&Array.isArray(x.parts)&&x.parts.length>0&&unique(x.parts.map(p=>p.lot)));
  check(x.parts.every(p=>b.lots.some(l=>l.id===p.lot&&l.verdict==='Pass')&&amount(p.qty,1,10000)),'Use only passed lots with unassigned pieces.');
  check(Array.isArray(x.record)&&x.record.length<stages.length&&x.record.every(r=>day(r.date)&&line(r.note,400)));
 }
 for(const t of b.tickets)check(line(t.topic,300)&&day(t.due)&&priorities.includes(t.priority)&&(!t.build||b.builds.some(x=>x.id===t.build))&&ticketStages.includes(t.status)&&Array.isArray(t.notes)&&t.notes.every(n=>line(n.body,400)&&day(n.date)));
 for(const s of b.scenarios){
  check(['price','delivery','parts','pack','postage','fixed','hourly','overhead'].every(k=>amount(s[k],0,10000000))&&amount(s.bps,0,10000)&&amount(s.minutes,0,1440)&&amount(s.volume,1,50000),'Check forecast assumptions.');
 }
 return b
}
export function insight(b,date){
 const open=b.orders.filter(x=>stage(b,x)===1||stage(b,x)===2);
 const exposure=open.reduce((v,x)=>v+Math.round(landed(x)*(1-receipts(b,x.id)/x.qty)),0);
 const active=b.tickets.filter(x=>x.status!=='Resolved');
 return {exposure,open:open.length,late:open.filter(x=>x.due<date).length,
  builds:b.builds.filter(x=>x.record.length<stages.length-1).length,unresolved:active.length,overdue:active.filter(t=>t.due<date).length,
  rejected:b.lots.filter(l=>l.verdict==='Reject').length,held:b.lots.filter(l=>l.verdict==='Hold').length};
}
