import fs from 'node:fs';
function replace(path,old,next){const value=fs.readFileSync(path,'utf8');if(value.split(old).length!==2)throw Error('Unexpected production baseline: '+path);fs.writeFileSync(path,value.replace(old,()=>next));}
const app='static/admin/ironclad/app.mjs';
replace(app,"import {adjustmentPayload", "import {categories} from '../data.mjs?build=sentinel77a-c1';\nconst categoryOptions=empty=>[['',empty],...Object.entries(categories)];\nimport {adjustmentPayload");
replace(app,"cat=field('Category',{value:p.category})","cat=field('Category',{value:p.category,options:categoryOptions('All categories')})");
replace(app,"category=field('Or category')","category=field('Or category',{value:p.category,options:categoryOptions('Choose a category')})");
replace('static/admin/ironclad/entry.mjs','./app.mjs?build=gigapass-1','./app.mjs?build=reconciliation-1');
replace('static/admin/ironclad/index.html','./entry.mjs?build=unlock-receipts-1','./entry.mjs?build=reconciliation-1');
