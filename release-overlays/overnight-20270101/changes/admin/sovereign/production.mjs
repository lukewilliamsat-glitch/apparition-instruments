
// Private what-if estimates only. Amounts in pence, supplier unit quotes in
// 1/10,000 of their native unit and FX in millionths of a pound per unit.
export const templates={
 lp:['Les Paul harness',[['Volume pot',2],['Tone pot',2],['Tone capacitor',2],['Jack',1],['Selector',1],['Wire & consumables',1]]],
 st:['Strat harness',[['Volume pot',1],['Tone pot',2],['Tone capacitor',1],['Blade switch',1],['Jack',1],['Wire & consumables',1]]],
 te:['Tele harness',[['Volume pot',1],['Tone pot',1],['Tone capacitor',1],['Blade switch',1],['Jack',1],['Wire & consumables',1]]],
 bleed:['Treble bleed',[['Capacitor',1],['Resistor',1]]],
 custom:['Custom assembly',[]]
};
export const currencies={GBP:'GBP',USD:'USD',EUR:'EUR',CNY:'CNY',CAD:'CAD',AUD:'AUD',JPY:'JPY'};
const check=(ok,msg='Check plan values and limits.')=>{if(!ok)throw Error(msg)};
const text=(s,n=100)=>typeof s==='string'&&s.trim().length>0&&s.length<=n&&!/[\u0000-\u001f]/.test(s);
const id=s=>typeof s==='string'&&/^[a-f0-9-]{36}$/.test(s);
const day=s=>typeof s==='string'&&/^20\d{2}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s);
const int=(n,lo=0,hi=10000000)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
const exact=(p,s)=>p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===s.split(' ').length&&s.split(' ').every(k=>Object.hasOwn(p,k));
const unique=a=>new Set(a).size===a.length;
const half=(value,divisor)=>{
 const d=BigInt(divisor);
 const result=Number((BigInt(value)+d/2n)/d);
 check(int(result,0,5000000000000),'Cost exceeds the supported planning range.');
 return result
};
export const shift=(date,days)=>new Date(Date.parse(date)+days*86400000).toISOString().slice(0,10);
export const item=(name,per)=>({id:crypto.randomUUID(),name,per,held:0,carried:0,spares:0,preferred:'',quotes:[]});
export function fresh(type,today){
 check(Object.hasOwn(templates,type)&&day(today));
 return {v:1,type,targetDate:shift(today,28),qty:10,price:0,delivery:0,fee:0,fixed:0,postage:0,pack:0,overhead:0,target:0,
  setup:0,prep:0,assembly:0,test:0,finish:0,hourly:0,capacity:360,done:0,spent:0,items:templates[type][1].map(args=>item(...args))}
}
export function validate(p){
 check(exact(p,'v type targetDate qty price delivery fee fixed postage pack overhead target setup prep assembly test finish hourly capacity done spent items')&&p.v===1);
 check(text(p.type,12)&&Object.hasOwn(templates,p.type)&&day(p.targetDate)&&int(p.qty,1,10000),'Use a quantity of 1–10,000 and a valid target date.');
 check(['price','delivery','fixed','postage','pack','overhead','target','hourly'].every(k=>int(p[k]))&&int(p.fee,0,10000),'Check prices, hourly cost and fees.');
 check(['setup','prep','assembly','test','finish'].every(k=>int(p[k],0,1440))&&int(p.capacity,1,1440)&&int(p.done,0,p.qty)&&int(p.spent,0,1000000),'Check time inputs and observed quantity.');
 check((p.spent>0)===(p.done>0),'Enter observed minutes and completed units together, or leave both at zero.');
 check(Array.isArray(p.items)&&p.items.length<=32,'Use up to 32 materials.');
 const ids=[],names=[];
 for(const m of p.items){
  check(exact(m,'id name per held carried spares preferred quotes')&&id(m.id)&&text(m.name,100)&&int(m.per,1,100)&&int(m.held,0,2000000)&&int(m.carried,0,100000000)&&int(m.spares,0,2000000),'Check material, pieces per unit and costs.');
  check(Array.isArray(m.quotes)&&m.quotes.length<=12,'Use up to 12 quotes per material.');
  ids.push(m.id);names.push(m.name.trim().toLowerCase());
  for(const q of m.quotes){
   check(exact(q,'id vendor currency rate unit moq pack freight extra lead')&&id(q.id)&&text(q.vendor,130)&&text(q.currency,3)&&Object.hasOwn(currencies,q.currency),'Check quote reference and currency.');
   check(int(q.rate,1,100000000)&&int(q.unit,1,100000000)&&int(q.moq,1,3000000)&&int(q.pack,1,100000)&&int(q.freight,0,100000000)&&int(q.extra,0,10000)&&int(q.lead,0,730),'Check quote quantities, rates, lead time and costs.');
   check(q.currency!=='GBP'||q.rate===1000000,'Use a GBP exchange rate of 1.');
   ids.push(q.id)
  }
  check(m.preferred===''||m.quotes.some(q=>q.id===m.preferred),'Select an existing quote.')
 }
 check(unique(names)&&unique(ids),'Use unique material names and record IDs.');
 return p
}
export function offer(q,shortage,ready,today){
 const buy=shortage?Math.ceil(Math.max(shortage,q.moq)/q.pack)*q.pack:0;
 const goods=half(BigInt(buy)*BigInt(q.unit)*BigInt(q.rate),100000000);
 const base=goods+(buy?q.freight:0),extra=half(BigInt(base)*BigInt(q.extra),10000),cash=base+extra;
 const used=buy?half(BigInt(cash)*BigInt(shortage),buy):0;
 const orderBy=shift(ready,-q.lead);
 return {q,buy,goods,extra,cash,used,orderBy,late:buy>0&&orderBy<today,surplus:buy-shortage,unit:buy?cash/buy:0}
}
export function simulate(p,today){
 validate(p);check(day(today));
 const each=p.prep+p.assembly+p.test+p.finish;
 const observed=p.done?p.spent/p.done:null,planned=each*p.qty+p.setup;
 const workPlans=[
  ['Prep',p.prep],['Assembly',p.assembly],['Test & QC',p.test],['Finish',p.finish]
 ].map(([step,minutes])=>({step,minutes,total:minutes*p.qty}));
 const days=Math.ceil(planned/p.capacity);
 check(days<3650,'This run exceeds ten years at the entered capacity.');
 const start=shift(p.targetDate,-Math.max(0,days-1));
 const materials=p.items.map(m=>{
  const needed=m.per*p.qty+m.spares,usedHeld=Math.min(m.held,needed),shortage=needed-usedHeld;
  const quotes=m.quotes.map(q=>offer(q,shortage,start,today)).sort((a,b)=>Number(a.late)-Number(b.late)||a.cash-b.cash||a.used-b.used||a.q.lead-b.q.lead);
  const best=shortage?(m.preferred?quotes.find(o=>o.q.id===m.preferred):quotes[0]):null;
  const cash=best?.cash||0;
  return {m,needed,usedHeld,shortage,quotes,best,cash,covered:!shortage||!!best,assigned:usedHeld*m.carried+(best?.used||0)}
 });
 const sum=k=>materials.reduce((n,m)=>n+m[k],0);
 const parts=sum('assigned'),cash=sum('cash');
 check(int(parts,0,5000000000000)&&int(cash,0,5000000000000),'Split this run into smaller batches.');
 const gaps=materials.filter(m=>!m.covered).length;
 const complete=!!materials.length&&!gaps;
 const project=(price=p.price,totalMinutes=planned,materialsCost=parts)=>{
  const income=(price+p.delivery)*p.qty;
  const fees=(half((price+p.delivery)*p.fee,10000)+p.fixed)*p.qty;
  const fulfil=(p.postage+p.pack)*p.qty;
  const labour=half(BigInt(p.hourly)*BigInt(totalMinutes),60);
  const before=income-fees-fulfil-materialsCost-p.overhead;
  const after=before-labour;
  return {income,fees,fulfil,labour,before,after,margin:income>0?100*after/income:null,perUnit:after/p.qty}
 };
 const floor=()=>{
  let lo=0,hi=10000000;if(project(hi).after<p.target)return null;
  while(lo<hi){const price=Math.floor((lo+hi)/2);if(project(price).after>=p.target)hi=price;else lo=price+1}
  return lo
 };
 const observedMinutes=p.done?Math.round(p.spent*p.qty/p.done)+p.setup:null;
 const time={planned,observed,observedMinutes,efficiency:observed&&each?each*100/observed:null,days,start,each,workPlans};
 return {materials,parts,cash,gaps,complete,time,late:materials.some(m=>m.best?.late)||start<today,
  forecast:complete?project():null,floor:complete?floor():null,actual:complete&&p.done?project(p.price,observedMinutes):null,
  stressed:complete?project(p.price,Math.round(planned*1.2),Math.round(parts*1.1)):null}
}
