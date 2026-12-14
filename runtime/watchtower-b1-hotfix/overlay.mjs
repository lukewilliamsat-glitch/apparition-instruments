import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=process.argv[2];
assert(root);
const resources=['rpc/marketplace116c_order_retention','rpc/watchtower_b_test_orders','rpc/watchtower_b_archive_tests'];
const provider=join(root,'backend/providers.mjs');
let s=readFileSync(provider,'utf8');
const pattern=/if\(!\[([^\n]*?)\]\.includes\(table\)\)throw new Error\('Unsupported Admin repository resource\.'\);/g;
const matches=[...s.matchAll(pattern)];
assert.equal(matches.length,1,'Authenticated transport allowlist changed');
const absent=resources.filter(r=>!matches[0][1].includes("'"+r+"'"));
assert(absent.length>0,'Expected at least one missing RPC; investigate alternative cause instead');
console.log('Missing authenticated transport resources: '+absent.join(', '));
s=s.replace(pattern,(_,list)=>"if(!["+list+","+absent.map(r=>"'"+r+"'").join(',')+"].includes(table))throw new Error('Unsupported Admin repository resource.');");
writeFileSync(provider,s);
function replace(file,old,next){
 const path=join(root,file),text=readFileSync(path,'utf8');assert.equal(text.split(old).length,2,file+' source anchor changed');writeFileSync(path,text.replace(old,next));
}
for(const file of ['admin/orders/order-retention.mjs','admin/orders/watchtower-b-test-orders.mjs'])
 replace(file,'../../backend/providers.mjs?build=eclipse115ea','../../backend/providers.mjs?build=watchtower-b1-hotfix');
replace('admin/orders/app.mjs','./order-retention.mjs?build=watchtower-b','./order-retention.mjs?build=watchtower-b1-hotfix');
replace('admin/orders/app.mjs','./watchtower-b-test-orders.mjs?build=watchtower-b','./watchtower-b-test-orders.mjs?build=watchtower-b1-hotfix');
replace('admin/orders/index.html','./app.mjs?build=watchtower-b','./app.mjs?build=watchtower-b1-hotfix');
