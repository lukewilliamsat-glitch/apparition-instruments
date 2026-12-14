import assert from 'node:assert/strict';
import {copyFileSync,readFileSync,readdirSync,statSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const directory=process.argv[2];
const overlay=fileURLToPath(new URL('./ui/',import.meta.url));
function copyFiles(path=''){
 for(const file of readdirSync(join(overlay,path))){
  const relative=join(path,file),src=join(overlay,relative);
  if(statSync(src).isDirectory())copyFiles(relative);
  else copyFileSync(src,join(directory,relative));
 }
}
copyFiles();
function replace(file,old,next){
 const path=join(directory,file),content=readFileSync(path,'utf8');
 assert.equal(content.split(old).length,2,file+' release source changed.');
 writeFileSync(path,content.replace(old,next));
}
replace('checkout/index.html','/storefront/entry.mjs?v=overseer68','/storefront/entry.mjs?build=coronation122b');
replace('basket/index.html','/storefront/entry.mjs?build=afbac1358e782b588d222960eebb03f170a026bb','/storefront/entry.mjs?build=coronation122b');
replace('admin/site-operations/index.html','../../commercial/offers-admin.mjs?build=sentinel77a-c1','../../commercial/offers-admin.mjs?build=coronation122b');
replace('admin/orders/index.html','./app.mjs?build=eclipse122-legacy-cost','./app.mjs?build=coronation122b');
