import assert from 'node:assert/strict';
import {resolveProduct,forecast,aggregate,defaults,compare,parseTiers,basket,merchandise} from '../../../static/admin/ironclad/planning-model.mjs';
import {loadPlan,readDemand} from '../../../static/admin/ironclad/planning-data.mjs';
const today='2026-04-05',day=n=>new Date(Date.parse(today)-n*86400000).toISOString().slice(0,10);
const stock={component_id:'cap',sku:'CAP-S01',available:4,incoming:7,physical:5,
 revision:2,known_units:5,covered:5,reconciliation:false,pool:{units:5,available:4,
 onHand:5,costedUnits:5,knownValueMinor:170,balanceDelta:0,reservationIntegrity:'consistent'}};
const renamed=[stock,{...stock,component_id:'new-owner',sku:'former-sku'}];
assert.equal(resolveProduct(renamed,'cap','former-sku').row,stock);
assert.equal(resolveProduct(renamed,'cap','former-sku').query,'CAP-S01');
assert.match(resolveProduct(renamed,'cap','former-sku').notice,/recorded SKU differs/);
assert.equal(resolveProduct(renamed,'unknown','former-sku').row,null);
assert.equal(resolveProduct(renamed,'cap').row,stock);
assert.equal(resolveProduct(renamed,'','CAP-S01').row,stock);
assert.equal(resolveProduct([stock,stock],'','CAP-S01').row,null);
const sales={orders:[
 {day:day(7),items:[{type:'component',quantity:2,productId:'cap',sku:'former-sku',snapshot:{componentId:'cap'}}]},
 {day:day(30),items:[{type:'kit',quantity:2,snapshot:{stockRequirements:[{componentId:'cap',quantity:2}]}}]},
 {day:day(90),items:[{type:'component',productId:'pair',sku:'CAP-M02',quantity:3,snapshot:{stockRequirements:[{componentId:'cap',quantity:2}]}}]},
 {day:day(1),items:[{type:'component',productId:'pair',sku:'CAP-M02',quantity:1}]}]};
const context={inventory:[stock],sales,today};
const data=aggregate(context);
assert.equal(data.complete,false);assert.equal(data.aliases.size,1);
const accepted=aggregate(context,new Set(data.aliases.keys()));
assert.equal(accepted.complete,true);
assert.deepEqual(accepted.pools.get('cap'),{7:4,30:8,90:14,direct:2,kit:4,pack:6,manual:2,last:day(1)});
const units=accepted.pools.get('cap');
const result=forecast(stock,units,today);
assert.equal(result.trigger,6);assert.equal(result.target,14);assert.equal(result.suggested,10);
assert.equal(result.cover,15);assert.equal(result.runout,'2026-04-20');
assert.equal(forecast(stock,units,today,{...defaults,credit:true}).suggested,0);
assert.equal(forecast(stock,units,today,defaults,{inactive:true}).suggested,null);
assert.equal(forecast({...stock,reconciliation:true},units,today).suggested,null);
assert.equal(forecast({...stock,pool:{...stock.pool,balanceDelta:1}},units,today).known,null);
const none={7:0,30:0,90:0};
assert.equal(forecast(stock,none,today).slowValue,136);
assert.equal(forecast(stock,none,today,defaults,{complete:false}).idle,false);
assert.equal(forecast(stock,none,today,defaults,{complete:false}).status,'Partial evidence');
assert.equal(forecast(stock,none,today).runout,null);
assert.throws(()=>forecast(stock,none,today,{...defaults,cycle:0}));
assert.equal(aggregate({...context,sales:{orders:[{day:day(1),items:[{type:'kit',quantity:1,snapshot:{stockRequirements:[{componentId:'wrong',quantity:1},{componentId:'cap',quantity:2}]}}]}]}}).pools.get('cap')[90],0);
const cap={id:'cap',wanted:51,minimum:60,pack:10,tiers:parseTiers('1 @ 0.65001, 100 @ .50, 250 @ 0.480')};
const terms={freight:1000,free:5000};
const quote=compare(cap,[],terms);
assert.deepEqual(quote.results.map(r=>r.quantity),[60,80,100,250]);
assert.equal(quote.least.quantity,60);assert.equal(quote.best.quantity,250);
assert.equal(compare(cap,[],{...terms,freight:1500}).least.quantity,100);
assert.equal(merchandise({...cap,pack:1,minimum:1,tiers:parseTiers('1 @ .005')},1),1);
assert.throws(()=>merchandise(cap,61));
assert.throws(()=>parseTiers('10@0.60,10@0.45'));
assert.throws(()=>parseTiers('0@0.45'));
assert.throws(()=>parseTiers('25 @ -0.02'));
const others=[{...cap,id:'pot',quantity:60}];
const summary=basket([...others,{...cap,quantity:100}],{freight:311,free:null});
assert.equal(summary.total,9211);assert.equal(summary.rows.reduce((v,r)=>v+r.landed,0),9211);
assert.equal(compare(cap,others,terms).least.freight,0);
assert.throws(()=>basket([...others,...others],terms));
// Compare least-outlay optimisation against every feasible pack quantity.
for(let i=1;i<=30;i++){
 const line={...cap,pack:i,minimum:2,wanted:5+i};
 const contract={free:137*i,freight:50*i};
 const lowest=compare(line,[],contract).least.total;
 const totals=[];
 for(let q=i;q<=310;q+=i)if(q>=line.wanted)totals.push(basket([{...line,quantity:q}],contract).total);
 assert.equal(lowest,Math.min(...totals));
}
const signal=new AbortController().signal;
const config={url:'https://acdxpxvksvdwfajntzfx.supabase.co',publishableKey:'fixture'},auth={accessToken:async()=> 'fixture'};
const ids=Array.from({length:24},(_,i)=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0'));
const periods=[];
const finance={period:async range=>{
 periods.push(range);
 return {complete:true,rows:range.to===day(1)?ids.map((id,i)=>({id,day:day(7),channel:'EBAY',total:100,refund:0,currentEvidence:{excluded:i===23}})):[]};
}};
let calls=0;
const request=async(url,opts)=>{
 assert.equal(opts.method,'GET');assert(!/customer|email|address/.test(url));
 const batch=ids.filter(id=>url.includes(id));assert(batch.length<=20);calls++;
 return Response.json(batch.map(id=>({id,order_date:day(7),sales_channel:'EBAY',payment_status:id===ids[0]?'unpaid':'paid',refunded_pence:0,total_pence:100,status:'pending',items:sales.orders[0].items})));
};
const args={auth,config,today,finance,request,signal};
const demand=await readDemand(args);
assert.equal(demand.orders.length,22);assert.equal(demand.excluded,2);assert.equal(calls,2);
assert.deepEqual(periods.map(p=>p.from),[day(30),day(60),day(90)]);
await assert.rejects(readDemand({...args,request:async()=>Response.json([])}));
const plan=await loadPlan({read:async name=>name==='inventory'?[stock]:[],checks:async()=>({inactive:[]}),demand:async()=>{throw Error('offline');}},signal,today);
assert.equal(plan.sales,null);
console.log('PASS IRONCLAD VII • date boundaries, authenticated read fixture, holds, shared use, unresolved sets, stock review, supplier quotes and basket rounding.');
