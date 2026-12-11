import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const root=process.argv[2];
assert(root);
const replace=(path,prior,next)=>{
 const target=join(root,path);
 const original=readFileSync(target,'utf8');
 assert.equal(original.split(prior).length,2,path+' expected exactly one match');
 writeFileSync(target,original.replace(prior,next));
};
const path='admin/orders/evidence.mjs';
replace(path,'// The marketplace canonical S01 SKU represents an ordinary single component.','// Ordinary canonical component SKUs include S01 and specifically mapped treble bleeds.\nconst ordinaryTrebleBleeds=new Map([\n ["AI-TB-CLASSIC-1NF","bleed-cap"],\n ["AI-TB-DUNCAN-1NF-150K","bleed-duncan"],\n ["AI-TB-PREMIUM-225P-1NF-150K","bleed-premium"],\n ["AI-TB-PRS-180PF","bleed-prs"]\n]);');
replace(path,'/^AI-[A-Z0-9-]+-S01$/.test(item.sku)&&','(/^AI-[A-Z0-9-]+-S01$/.test(item.sku)||ordinaryTrebleBleeds.get(item.sku)===item.productId)&&');
for(const file of ['admin/orders/profitability.mjs','admin/orders/summary-acquisition.mjs']){
 replace(file,'./evidence.mjs?build=coronation122','./evidence.mjs?build=eclipse122-cost-eligibility');
}
replace('admin/orders/financial-order.mjs','./profitability.mjs?build=coronation122','./profitability.mjs?build=eclipse122-cost-eligibility');
replace('admin/orders/app.mjs','./summary-acquisition.mjs?build=coronation122','./summary-acquisition.mjs?build=eclipse122-cost-eligibility');
replace('admin/orders/app.mjs','./financial-order.mjs?build=coronation122','./financial-order.mjs?build=eclipse122-cost-eligibility');
replace('admin/orders/index.html','./app.mjs?build=coronation122','./app.mjs?build=eclipse122-cost-eligibility');
