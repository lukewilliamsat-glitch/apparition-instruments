import assert from 'node:assert/strict';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const root=process.argv[2];
function update(file,replacements){
 const target=join(root,file);
 let html=readFileSync(target,'utf-8');
 for(const [prior,next] of replacements){
  assert.equal(html.split(prior).length,2,file+' expected a single cache key');
  html=html.replace(prior,next);
 }
 writeFileSync(target,html);
}
update('admin/orders/index.html',[
 ['./app.mjs?build=marketplace116c-continuation','./app.mjs?build=coronation122']
]);
const products=join(root,'products');
const productPages=['products/index.html',...readdirSync(products,{withFileTypes:true})
 .filter(entry=>entry.isDirectory()).map(entry=>'products/'+entry.name+'/index.html')];
for(const page of productPages)update(page,[
 ['/storefront/entry.mjs?build=afbac1358e782b588d222960eebb03f170a026bb','/storefront/entry.mjs?build=coronation122'],
 ['/products/product.css?v=p11ef&build=afbac1358e782b588d222960eebb03f170a026bb','/products/product.css?build=coronation122']
]);
