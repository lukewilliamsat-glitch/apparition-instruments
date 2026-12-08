import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {buildSyncChange} from './functions/manual-sync.mjs';

const root=process.argv[2], files=[];
const version='marketplace116b-sync-eclipse';
async function patch(file, transform){
 const path=resolve(root,'admin/orders',file),old=await readFile(path,'utf8'), updated=transform(old);
 assert.notEqual(updated,old,file+' did not match the published entry point');
 await writeFile(path,updated);
 files.push('admin/orders/'+file);
}
function link(module){
 return text=>text.replace(new RegExp('('+module+'\\.mjs\\?build=)[\\w-]+','g'),'$1'+version);
}
await patch('index.html',link('app'));
await patch('app.mjs',link('financial-order'));
await patch('financial-order.mjs',link('profitability'));
await patch('profitability.mjs',text=>link('financial-inputs')(text)
 .replace("import {mountFinancialInputs}","import {mountFinancialInputs, signedFee}")
 .replace("f.source!=='Admin recorded this separated fee for the order.'","f.source!=='Admin recorded this separated fee for the order.'&&!signedFee(f)"));
await patch('financial-inputs.mjs',text=>text
 .replace("const manualPostage=","export const signedFee=row=>row?.source?.startsWith('Signed eBay Finances evidence · ')&&row?.chargeReference?.startsWith('ebay116:');\nconst manualPostage=")
 .replace("   const combined=draft.fees.some","   if(rows.length===1&&signedFee(row)){\n    sections.append(element(d,'p',title+' · £'+decimalText(row.actualMinor)+' · Signed eBay Finance'));continue;\n   }\n   const combined=draft.fees.some")
 .replace("f.source!==manualFee&&!f.includes?.length","f.source!==manualFee&&!signedFee(f)&&!f.includes?.length"));
const read=file=>readFile(resolve(root,'admin/orders',file),'utf8');
assert((await read('profitability.mjs')).includes("&&!signedFee(f)"));
assert((await read('financial-inputs.mjs')).includes('Signed eBay Finance\'));continue;'));
for(const file of files.filter(x=>x.endsWith('.mjs'))){
 const {spawnSync}=await import('node:child_process');
 assert.equal(spawnSync(process.execPath,['--check',resolve(root,file)],{stdio:'inherit'}).status,0);
}
const {calculateEconomicsV2}=await import(pathToFileURL(resolve(root,'admin/orders/economics-v2.mjs')));
const ref='fixture-001', local={currency:'GBP',total:1000,postage:100,refund:200,status:'completed',payment:'partially_refunded',items:[{name:'Part',productId:'part',quantity:1,unitPrice:900}]};
const provider={ref,buyerTotal:1000,customerPostage:100,marketplaceTax:0,discount:100,cancellation:'NONE_REQUESTED',fulfilment:'FULFILLED',
 payment:'PARTIALLY_REFUNDED',refunds:[{id:'refund-1',minor:200,status:'REFUNDED'}]};
const evidence=[['Transaction fees',80],['Ad fee',20],['Postage',75]].map(([type,amount],i)=>({ref,id:'tx-'+i,type,amount,direction:'DEBIT'}));
const packaging={minor:10,state:'confirmed',source:'QUARTERMASTER packing fixture'};
const recorded={packaging,weighted:[{line_index:0,component_id:'part',quantity:1,unit_micro:1000000}]};
const book={revision:0,orderBasisHash:'fixture'};
const result=buildSyncChange({local,provider,complete:true,book,recorded,evidence});
assert.equal(result.document.adjustments[0].minor,200);
assert.equal(result.document.feesComplete,true);
assert.equal(result.document.marketplaceTaxMinor,0);
// A genuine explicit zero for exceptional costs isolates the contribution calculation.
result.document.costs.other={minor:0,state:'confirmed',source:'Fixture accounting evidence'};
const computed=calculateEconomicsV2(result.document);
assert.equal(computed.netRevenueMinor,800);
assert.equal(computed.refundMinor,200);
assert.equal(computed.directCostsMinor,285);
assert.equal(computed.contributionMinor,515);
assert.equal(computed.marginPercent,'64.38');
await writeFile(process.argv[3],JSON.stringify({changed:['admin/marketplace/index.html','admin/marketplace/workspace.mjs',...files]}));
console.log('Exact staged ECLIPSE calculation passed for signed fees, included discounts, order refunds and contribution');
