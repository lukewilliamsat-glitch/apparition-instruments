import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {writeFile} from 'node:fs/promises';
const root=process.argv[2];
const load=name=>import(pathToFileURL(root+'/admin/orders/'+name).href);
const {financeDraft}=await load('finance-ui.mjs');
const {applyRecordedEvidence,updateDiscount}=await load('evidence.mjs');
const {calculateEconomicsV2}=await load('economics-v2.mjs');
export const order={id:'11111111-1111-4111-8111-111111111144',reference:'FIXTURE-144',channel:'EBAY',paymentStatus:'paid',
 pricing:{total:1000,delivery:100},items:[{productId:'fixture-cap',name:'Fixture capacitor',type:'component',quantity:1,unitPrice:900}]};
const draft=financeDraft(order);
const evidence={version:1,orderId:order.id,orderBasisHash:'a'.repeat(64),acquisition:[{line_index:0,component_id:'fixture-cap',quantity:1,batch_total_minor:100,batch_quantity:2,batch_id:'fixture-batch',basis:'verified_physical_trace',evidence:'Original batch receipt'}],
 packaging:{minor:10,state:'confirmed',source:'QUARTERMASTER packing '+order.id+' batch 22222222-2222-4222-8222-222222222222'},
 shipping:{minor:91,state:'confirmed',source:'QUARTERMASTER postage 33333333-3333-4333-8333-333333333333'}};
let result=applyRecordedEvidence(draft,evidence);
assert.equal(result.document.costs.packaging.minor,10);assert.equal(result.document.costs.shipping.minor,91);
assert.equal(result.document.lines[0].unitCostMicro,500000);assert.equal(result.document.lines[0].costState,'confirmed');
assert.equal(draft.lines[0].unitCostMicro,null);assert.equal(result.missing.length,0);
const duplicate=applyRecordedEvidence(draft,{...evidence,acquisition:[evidence.acquisition[0],evidence.acquisition[0]]});
assert.equal(duplicate.document.lines[0].unitCostMicro,null);assert.equal(duplicate.missing.length,1);
const historical=structuredClone(result.document);historical.costs.packaging.minor=99;historical.lines[0].unitCostMicro=1230000;
const kept=applyRecordedEvidence(historical,evidence);assert.equal(kept.document.costs.packaging.minor,99);assert.equal(kept.document.lines[0].unitCostMicro,1230000);assert.equal(kept.conflicts.length,1);
const doc=result.document;
doc.marketplaceTaxMinor=0;doc.marketplaceTaxState='confirmed';doc.marketplaceTaxSource='Fixture statement';
doc.costs.other={minor:0,state:'confirmed',source:'Fixture confirms no other costs'};doc.tax={state:'not_applicable',minor:null,source:'Fixture review'};
doc.fees=[['marketplace',30],['advertising',20]].map(([category,minor])=>({id:category,category,direction:'charge',method:'fixed',actualMinor:minor,amountMinor:null,state:'confirmed',source:'Fixture statement',includes:[]}));doc.feesComplete=true;
let c=calculateEconomicsV2(doc);assert.equal(c.directCostsMinor,201);assert.equal(c.netRevenueMinor,1000);assert.equal(c.contributionMinor,799);
c=calculateEconomicsV2(updateDiscount(doc,100,'included'));assert.equal(c.netRevenueMinor,1000);assert.equal(c.contributionMinor,799);
const discounted=updateDiscount(doc,100,'additional');c=calculateEconomicsV2(discounted);assert.equal(c.netRevenueMinor,900);assert.equal(c.directCostsMinor,201);assert.equal(c.contributionMinor,699);
assert.equal(calculateEconomicsV2(updateDiscount(discounted,100,'additional')).netRevenueMinor,900);
assert.equal(calculateEconomicsV2(updateDiscount(discounted,100,'included')).netRevenueMinor,1000);
const refund=structuredClone(doc);refund.adjustments.push({id:'refund',kind:'refund',minor:50,state:'confirmed',source:'Original refund'});
assert.equal(calculateEconomicsV2(refund).netRevenueMinor,950);
const combined=structuredClone(doc);combined.fees[0].includes=['advertising'];assert.throws(()=>calculateEconomicsV2(combined),/combined fee/i);
const unknown=applyRecordedEvidence(draft,{...evidence,acquisition:[],shipping:null});assert.equal(unknown.document.costs.shipping.minor,null);assert.equal(unknown.document.lines[0].unitCostMicro,null);
await writeFile(root+'/eclipse115e-fixture.json',JSON.stringify({order,evidence,document:doc}));
console.log('PASS historical and missing acquisition, immutable snapshots, postage, separated fees, discounts, refunds and duplicate expense prevention');
