import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.argv[2],changed=['admin/marketplace/index.html','admin/marketplace/workspace.mjs'];
async function modify(file,fn){
 const path=resolve(root,file),old=await readFile(path,'utf8'),updated=fn(old);
 assert.notEqual(old,updated,file);await writeFile(path,updated);changed.push(file);
}
function version(module){return text=>text.replace(new RegExp('('+module+'\\.mjs\\?build=)[\\w-]+','g'),'$1marketplace116b-commercial');}
const source=`
function partialContribution(draft,c){
 const grossEstimate=c?.netRevenueMinor==null;
 const gross=draft.actualPaidMinor;
 const missing=[];
 const reliableGross=draft.paymentBreakdownBasis==='customer_gross'&&Number.isSafeInteger(gross);
 const net=grossEstimate&&reliableGross?gross-c.refundMinor+c.revenueAdjustmentMinor-(draft.tax.state==='confirmed'?draft.tax.minor:0):c?.netRevenueMinor;
 if(!c||!Number.isSafeInteger(net))return null;
 if(grossEstimate)missing.push('marketplace-collected tax');
 if(!draft.feesComplete)missing.push('unverified eBay charges');
 if(c.lines.some(x=>x.cogsMinor==null))missing.push('unavailable acquisition costs');
 for(const [key,label] of [['shipping','actual postage'],['packaging','packaging'],['other','other charges']])
  if(c.fulfilmentCosts[key]==null)missing.push(label);
 if(!missing.length)return null;
 const knownCost=(c.cogsMinor??c.lines.reduce((n,x)=>n+(x.cogsMinor??0),0))+c.knownFeesMinor+
  Object.values(c.fulfilmentCosts).filter(Number.isSafeInteger).reduce((n,x)=>n+x,0);
 return {amount:net-knownCost,missing};
}
`;
await modify('admin/orders/index.html',version('app'));
await modify('admin/orders/app.mjs',version('financial-order'));
await modify('admin/orders/financial-order.mjs',version('profitability'));
await modify('admin/orders/profitability.mjs',s=>s.replace('export function mountProfitability',source+'\nexport function mountProfitability')
 .replace("  cards.replaceChildren(metrics(d,'Profitability summary',[","  const partial=result.contribution===null?partialContribution(draft,c):null;\n  cards.replaceChildren(metrics(d,'Profitability summary',[")
 .replace("   ['Contribution margin',result.margin==null?'Unknown':result.margin+'%']","   ['Contribution margin',result.margin==null?'Unavailable':result.margin+'%'],\n   ...(partial?[['Partial contribution',amount(partial.amount),'Excludes '+partial.missing.join(', ')]]:[])"));
await writeFile(process.argv[3],JSON.stringify({changed}));
const {calculateEconomicsV2}=await import(pathToFileURL(resolve(root,'admin/orders/economics-v2.mjs')));
const {buildSyncChange}=await import('./functions/manual-sync.mjs');
const local={total:499,postage:0,status:'completed',payment:'paid',refund:0,currency:'GBP',items:[{name:'Part',productId:'part',quantity:1,unitPrice:499}]};
const provider={ref:'ref-1',buyerTotal:499,customerPostage:0,marketplaceTax:null,cancellation:'NONE_REQUESTED',payment:'PAID',fulfilment:'FULFILLED'};
const evidence=[{id:'sale',ref:'ref-1',type:'Transaction fees',amount:103},{id:'label',ref:'ref-1',type:'Postage',amount:91,direction:'DEBIT'}];
const record={estimate:[{line_index:0,component_id:'part',quantity:1,unit_micro:1000000}]};
const {document}=buildSyncChange({local,provider,recorded:record,book:{revision:0},complete:true,evidence});
assert.equal(document.lines[0].costState,'estimated');
const calculation=calculateEconomicsV2(document);
assert.equal(calculation.contributionMinor,null);
const partial=Function(source+';return partialContribution;')()(document,calculation);
assert.equal(partial.amount,205);
assert(partial.missing.includes('packaging'));
console.log('Sealed production ECLIPSE model calculated £2.05 partial contribution with listed exclusions');
