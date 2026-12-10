import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]);
const load=path=>import(pathToFileURL(resolve(root,path)));
const {financeDraft}=await load('admin/orders/finance-ui.mjs');
const {financeSummary,withTrustedFacts}=await load('admin/orders/eclipse-model.mjs');
const record={channel:'WEBSITE',paidAt:'2026-12-10T11:00:00Z',providerBacked:true,pricing:{delivery:399,total:1369},items:[
 {name:'Fixture resistor',productId:'fixture',quantity:2,unitPrice:242,
 snapshot:{pricing:{originalUnitPrice:303,unitDiscount:61}}},
 {name:'Fixture resistor',productId:'fixture',quantity:2,unitPrice:243,
 snapshot:{pricing:{originalUnitPrice:303,unitDiscount:60}}}]};
const draft=withTrustedFacts(financeDraft(record),record);
assert.equal(draft.lines.reduce((n,l)=>n+l.discountMinor,0),242);
assert.equal(draft.lines.reduce((n,l)=>n+l.unitPriceMinor*l.quantity,0),970);
const c=financeSummary(draft).calculation;
assert.equal(c.productRevenueMinor,970);
assert.equal(c.expectedSellerGrossMinor,1369);
assert.equal(financeDraft({...record,channel:'EBAY'}).lines[0].discountMinor,0);
console.log('PASS ECLIPSE evidence retains recorded discount and reconciles the already-net payment without double subtraction.');
