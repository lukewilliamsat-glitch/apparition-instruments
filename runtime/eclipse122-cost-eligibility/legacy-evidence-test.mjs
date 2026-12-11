import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const file=name=>pathToFileURL(resolve(process.argv[2],'admin/orders',name));
const {financeDraft}=await import(file('finance-ui.mjs'));
const {applyRecordedEvidence,isOrdinaryCostCandidate}=await import(file('evidence.mjs'));
const {financeSummary}=await import(file('eclipse-model.mjs'));
const {enrichFinancialRows}=await import(file('summary-acquisition.mjs'));
const sku='AI-TB-PREMIUM-225P-1NF-150K',componentId='bleed-premium';
const item={name:'Sprague Duncan Style',type:'component',currency:'GBP',productId:componentId,sku,quantity:1,unitPrice:749,snapshot:{componentId,sku}};
const order={id:'fixture',channel:'EBAY',items:[item],pricing:{delivery:0,total:749},paymentStatus:'paid'};
const draft=financeDraft(order);
const evidence={version:1,acquisition:[],estimate:[{line_index:0,component_id:componentId,quantity:1,unit_micro:2549000}]};
const result=applyRecordedEvidence(draft,evidence,order).document;
assert.equal(result.lines[0].costState,'estimated');
assert.equal(financeSummary(result).calculation.cogsMinor,255);
assert.equal(draft.lines[0].costState,'unknown');
const projection=await enrichFinancialRows(['fixture'],{records:[],complete:true},{evidence:async()=>evidence},[order],()=>true);
assert.equal(financeSummary(projection.records[0].document).calculation.cogsMinor,255);
for(const [sku,productId] of [['AI-TB-CLASSIC-1NF','bleed-cap'],['AI-TB-DUNCAN-1NF-150K','bleed-duncan'],['AI-TB-PRS-180PF','bleed-prs']]){
 const row={...item,sku,productId,snapshot:{sku,componentId:productId}};
 assert.equal(isOrdinaryCostCandidate({...draft.lines[0],productId},row),true);
}
for(const change of [{sku:'AI-TB-PREMIUM-225P-1NF-150K-M02',snapshot:{...item.snapshot,sku:'AI-TB-PREMIUM-225P-1NF-150K-M02'}},{snapshot:{...item.snapshot,matchedSetId:'set'}},{snapshot:{...item.snapshot,exactUnitIds:['unit']}},{snapshot:{...item.snapshot,stockRequirements:[]}},{type:'assembly'},{sku:'AI-TB-DUNCAN-1NF-150K',snapshot:{...item.snapshot,sku:'AI-TB-DUNCAN-1NF-150K'}}]){
 assert.equal(isOrdinaryCostCandidate(draft.lines[0],{...item,...change}),false);
}
const confirmed=structuredClone(draft);
Object.assign(confirmed.lines[0],{costState:'confirmed',unitCostMicro:2000000,costSource:'Verified prior evidence'});
assert.deepEqual(applyRecordedEvidence(confirmed,evidence,order).document.lines,confirmed.lines);
assert.equal(applyRecordedEvidence(draft,{...evidence,estimate:[]},order).document.lines[0].costState,'unknown');
console.log('Sprague Duncan Style estimate, Orders summary, canonical treble bleed mapping, matched restrictions and verified-cost precedence passed.');

for(const productId of ['bleed-cap','bleed-duncan','bleed-premium','bleed-prs','cde-022','cde-047','cde-715p-600']){
 const oldItem={...item,sku:productId,productId,snapshot:{componentId:productId,sku:productId}};
 const oldOrder={...order,items:[oldItem]};
 const oldDraft=financeDraft(oldOrder);
 const oldEvidence={...evidence,estimate:[{line_index:0,component_id:productId,quantity:1,unit_micro:2549000}]};
 assert.equal(isOrdinaryCostCandidate(oldDraft.lines[0],oldItem),true);
 assert.equal(financeSummary(applyRecordedEvidence(oldDraft,oldEvidence,oldOrder).document).calculation.cogsMinor,255);
 const projected=await enrichFinancialRows(['fixture'],{records:[],complete:true},{evidence:async()=>oldEvidence},[oldOrder],()=>true);
 assert.equal(financeSummary(projected.records[0].document).calculation.cogsMinor,255);
 const missing=applyRecordedEvidence(oldDraft,{...oldEvidence,estimate:[]},oldOrder);
 assert.equal(missing.document.lines[0].costState,'unknown');
 assert(missing.missing.some(message=>/No eligible IRONCLAD acquisition cost/.test(message)));
 for(const snapshot of [{...oldItem.snapshot,matchedSetId:'set'},{...oldItem.snapshot,exactUnitIds:['unit']},{...oldItem.snapshot,stockRequirements:[]},{...oldItem.snapshot,componentId:'different'}]){
  assert.equal(isOrdinaryCostCandidate(oldDraft.lines[0],{...oldItem,snapshot}),false);
 }
}
console.log('Legacy SKU coverage, missing evidence explanations, summary projection and exact unit restrictions passed.');
