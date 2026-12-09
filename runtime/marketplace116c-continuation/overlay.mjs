import {copyFile,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(process.argv[2]);
for(const [from,to] of [['workspace.mjs','admin/marketplace/workspace.mjs'],
 ['orders-app.mjs','admin/orders/app.mjs'],['order-retention.mjs','admin/orders/order-retention.mjs']]){
 await copyFile(new URL(from,import.meta.url),resolve(root,to));
}
for(const [path,match] of [['admin/marketplace/index.html',/workspace\.mjs\?build=[\w-]+/g],
 ['admin/orders/index.html',/app\.mjs\?build=[\w-]+/g]]){
 const file=resolve(root,path),original=await readFile(file,'utf8');
 const updated=original.replace(match,name=>name.split('?')[0]+'?build=marketplace116c-continuation');
 if(updated===original)throw Error('No existing versioned entry point in '+path);
 await writeFile(file,updated);
}
