import {report as ledgerReport} from '../../../static/admin/omniscience/model.mjs';
// Synthetic, same-origin test only. No real account or payment data.
export function periodFixture(range,revision='b'.repeat(32)){
 const orders=[
  ['TEST','WEBSITE',999,111,777,true],
  ['AI-225P-OLD','EBAY',319,245,-31,false],
  ['AI-225P-S01','EBAY',399,86,195,false]
 ];
 const records=orders.map(([sku,channel,total,acquisition,contribution,classifiedTest],i)=>({
  orderId:'fixture-'+i,reference:'SAMPLE-'+i,currency:'GBP',channel,total,acquisition,contribution,
  classifiedTest,archived:false,refund:0,day:range.from,kind:'complete',estimatedCost:false,
  items:[{productId:'cap-1',sku,quantity:1,lineTotal:total}]
 }));
 const rows=records.map(r=>({...r,id:r.orderId}));
 // Reuse the ledger's own currency and channel key schema.
 const {totals,channels,products}=ledgerReport(rows);
 const report={orderCount:rows.length,totals,channels,products,trend:[]};
 return {
  summary:{version:1,revision:'b'.repeat(32),range,orderCount:3,outlayCount:0,complete:true,report,spend:{business:0,director:0,overhead:0}},
  orderData:{version:1,ledgerRevision:revision,scopeRevision:'a'.repeat(64),page:{rows,next:null},
   groups:[{currency:'GBP',orders:2,complete:2,estimated:0,acquisitionKnown:2,acquisitionEstimated:0,acquisitionMinor:331,
    estimatedMinor:0,completeMinor:164,review:0,partial:0,unknown:0,unavailable:0}],records}
 };
}
