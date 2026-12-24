import assert from 'node:assert/strict';
import {scenario, pennies,summariseSales,underTarget} from '../../../static/admin/omniscience/planning.mjs';
const base={quantity:1,volume:47,overhead:2000,cost:80,packaging:20,other:0,price:399,postage:90,
 buyerPostage:100,threshold:null,fixed:20,fee:150,ad:0,discount:1000,target:100,margin:0};
assert.equal(pennies('.09'),9);
assert.equal(pennies('3.9'),390);
for(const s of ['','-1','2.222','+1','0x11','1e3','Infinity','1000000.01'])assert.throws(()=>pennies(s));
for(const opt of [{cost:null},{cost:1.3},{ad:-1},{discount:10000},{quantity:0},{volume:9999999},{fee:9000,ad:1000},{price:0}])
 assert.throws(()=>scenario({...base,...opt}));
const result=scenario(base);
assert.equal(result.now.subtotal,359);
assert.equal(result.now.gross,459);
assert.equal(result.now.contribution,242);
assert.equal(result.now.fees,27);
assert.deepEqual(result.volume[1],{orders:47,contribution:11374,after:9374});
assert.equal(result.now.maxAd,Math.floor((459-210-100)*10000/459)-150);
assert.equal(result.overheadOrders,9);
assert.equal(scenario({...base,price:1,discount:9999,quantity:3}).now.subtotal,3);
assert.equal(scenario({...base,price:15}).now.subtotal,13);
const step=scenario({...base,threshold:360});
assert.equal(step.now.free,false);
assert.equal(step.withoutPromo.free,true);
assert.equal(step.withWelcome.gross,459);
assert.equal(step.withoutPromo.gross,399);
assert.equal(step.minimum.paid,result.minimum.price);
const edge=scenario({...base,threshold:359,margin:9900});
assert.equal(edge.now.free,true);
assert.equal(edge.minimum.price,null);
assert.equal(edge.now.maxAd,null);
assert.equal(scenario({...base,cost:0,fixed:0,postage:0,packaging:0,fee:5000,ad:0,margin:5000,discount:0,buyerPostage:0,target:1}).minimum.price,2);
const obs={currency:'GBP',channel:'EBAY',classifiedTest:false,archived:false,refund:0,kind:'complete',acquisition:18,contribution:-27,items:[{sku:'A',productId:'1',quantity:2,lineTotal:600}]};
const records=[{}, {channel:'WEBSITE',contribution:100,refund:12}, {kind:'estimated'}, {estimatedCost:true}, {advertisingEvidence:{calculationPolicy:'hold'}}, {items:[...obs.items,...obs.items]}, {archived:true}, {classifiedTest:true}, {currency:'USD'}, {channel:'OTHER'}, {items:[]}, {items:[{...obs.items[0],productId:'2'}]}].map((r,i)=>({...obs,orderId:'order'+i,...r}));
const summary=summariseSales(records),product=summary.products[0];
assert.equal(summary.products.length,2);
assert.equal(product.averageCost,9);
assert.equal(product.WEBSITE.average,null);
assert.equal(product.EBAY.average,300);
assert.equal(product.EBAY.covered,1);
assert.equal(product.EBAY.estimated,2);
assert.equal(product.EBAY.mixed,1);
assert.equal(product.EBAY.review,1);
assert.equal(product.EBAY.orders,5);
assert.equal(product.EBAY.contribution,-27);
assert.equal(product.WEBSITE.contribution,100);
assert.equal(summary.excluded,2);
assert.equal(summary.outside,2);
assert.equal(summary.unidentified,1);
assert.equal(underTarget(summary,0).length,2);
assert.equal(underTarget(summary,101).length,3);
assert.equal(summariseSales([...records,records[0]]),null);

// Independent bounded enumeration, including a discontinuous postage cliff.
function oracle(s,p,n=s.quantity,forcedFree=false,ad=s.ad){
 const subtotal=Math.max(n,p*n-Math.round((p*n*s.discount)/10000));
 const delivery=forcedFree||s.threshold!==null&&subtotal>=s.threshold?0:s.buyerPostage;
 const gross=subtotal+delivery;
 const net=gross-s.cost*n-s.postage-s.packaging-s.other-s.fixed-Math.ceil(gross*(s.fee+ad)/10000);
 return {subtotal,net,ok:net>=s.target&&net*10000>=s.margin*gross};
}
let seed=5212541;
function rnd(n){seed=(1664525*seed+1013904223)>>>0;return seed%n;}
for(let j=0;j<400;j++){
 const s={...base,quantity:rnd(10)+1,price:rnd(1100)+1,threshold:[null,0,rnd(1200)][rnd(3)],fee:rnd(3100),ad:rnd(2200),cost:rnd(250),postage:rnd(260),
  buyerPostage:rnd(420),discount:rnd(9800),target:rnd(230),margin:rnd(8000)};
 const x=scenario(s),expected=oracle(s,s.price);
 assert.equal(x.now.contribution,expected.net);
 assert.equal(x.now.met,expected.ok);
 let min=null;
 for(let p=1;p<=15000;p++)if(oracle(s,p).ok){min=p;break;}
 if(min!==null)assert.equal(x.minimum.price,min,JSON.stringify(s));
 else assert(x.minimum.price===null||x.minimum.price>15000);
 if(x.minimum.price!==null)assert(oracle(s,x.minimum.price).ok);
 if(x.now.maxAd===null)assert(!oracle(s,s.price,s.quantity,false,0).ok);
 else {
  assert(oracle(s,s.price,s.quantity,false,x.now.maxAd).ok);
  if(s.fee+x.now.maxAd<9999)assert(!oracle(s,s.price,s.quantity,false,x.now.maxAd+1).ok);
 }
 const orders=Array.from({length:99},(_,i)=>oracle(s,s.price,i+1,true));
 const first=orders.find(o=>orders.filter(n=>n.subtotal>=o.subtotal).every(n=>n.ok));
 assert.equal(x.threshold?.spend,first?.subtotal);
}
console.log('PASS OMNISCIENCE II, evidence coverage, attribution, prices, promotion rounding, free delivery, ad ceilings and 400 independent comparisons');

import {financeRepository} from '../../../static/admin/omniscience/watchtower-repository.mjs';
import {periodFixture} from './omni-fixture.mjs';
const range={from:'2026-11-01',to:'2026-12-20'};
const events=[];
const {summary:aggregate,orderData}=periodFixture(range);
const repo=financeRepository({pricing:true,config:{url:'https://fixture.test',publishableKey:'unused'},auth:{accessToken:async()=>'test'},
 request:async(url,opts)=>{
  const path=new URL(url).pathname;
  assert(['POST'].includes(opts.method));
  events.push(path);
  if(path==='/functions/v1/omniscience92-report')return Response.json(aggregate);
  if(path==='/rest/v1/rpc/command63_financial_nexus')return Response.json(orderData);
  throw Error('Unexpected request');
 }});
const first=new AbortController();
const [summary1,page1]=await Promise.all([repo.aggregate(range,first.signal),repo.orders(range,null,first.signal)]);
assert.equal(page1.rows.length,4);
assert.equal(events.length,2);
assert.equal(summary1.currentEvidence.pricing.products.length,3);
assert.equal(summary1.currentEvidence.pricing.products[0].WEBSITE.orders,0);
assert.deepEqual(new Set(summary1.currentEvidence.pricing.products.map(p=>p.averageCost)),new Set([245,86,125]));
assert.equal(underTarget(summary1.currentEvidence.pricing,0)[0].title,'AI-225P-OLD');
orderData.ledgerRevision='d'.repeat(32);
await assert.rejects(()=>repo.aggregate(range,new AbortController().signal),/Ledger changed/);
console.log('PASS projected eBay-only period, same ID with different SKUs, test exclusion, read sharing and stale evidence rejection');
