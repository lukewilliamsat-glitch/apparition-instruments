import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const root=process.argv[2];assert(root);
function replace(path,prior,next){const file=join(root,path),original=readFileSync(file,'utf8');assert.equal(original.split(prior).length,2,path+' expected exactly one match');writeFileSync(file,original.replace(prior,next));}
const path='admin/orders/evidence.mjs';
replace(path,'const ordinaryTrebleBleeds=new Map([','const ordinaryLegacyIds=new Set(["bleed-cap","bleed-duncan","bleed-premium","bleed-prs","cde-022","cde-047","cde-715p-600"]);\nconst ordinaryTrebleBleeds=new Map([');
replace(path,'ordinaryTrebleBleeds.get(item.sku)===item.productId)','ordinaryTrebleBleeds.get(item.sku)===item.productId||(ordinaryLegacyIds.has(item.productId)&&item.sku===item.productId))');
replace(path,"for(const line of result.lines)if(line.costState==='unknown')\n  missing.push('Missing order-specific acquisition evidence for '+line.label+'.');","for(const [index,line] of result.lines.entries())if(line.costState==='unknown'){\n  const ordinary=isOrdinaryCostCandidate(line,order?.items?.[index]);\n  missing.push(ordinary?'No eligible IRONCLAD acquisition cost for '+line.label+'. Record received purchase or opening-stock cost evidence; stock quantity alone is not cost evidence.':'Missing order-specific acquisition evidence for '+line.label+'.');\n }");
for(const f of ['admin/orders/profitability.mjs','admin/orders/summary-acquisition.mjs'])replace(f,'./evidence.mjs?build=eclipse122-cost-eligibility','./evidence.mjs?build=eclipse122-legacy-cost');
replace('admin/orders/financial-order.mjs','./profitability.mjs?build=eclipse122-cost-eligibility','./profitability.mjs?build=eclipse122-legacy-cost');
replace('admin/orders/app.mjs','./summary-acquisition.mjs?build=eclipse122-cost-eligibility','./summary-acquisition.mjs?build=eclipse122-legacy-cost');
replace('admin/orders/app.mjs','./financial-order.mjs?build=eclipse122-cost-eligibility','./financial-order.mjs?build=eclipse122-legacy-cost');
replace('admin/orders/index.html','./app.mjs?build=eclipse122-cost-eligibility','./app.mjs?build=eclipse122-legacy-cost');
