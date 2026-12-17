import fs from 'node:fs';
function replace(path,old,next){const value=fs.readFileSync(path,'utf8');if(value.split(old).length!==2)throw Error('Unexpected production baseline: '+path);fs.writeFileSync(path,value.replace(old,next));}
const path='static/admin/marketplace/workspace.mjs';
replace(path,'return mountMarketplace({document,root,client});','return mountMarketplace({document,root,client,auth});');
replace(path,'export function mountMarketplace({document,root,client})','export function mountMarketplace({document,root,client,auth})');
replace('static/admin/marketplace/index.html','./workspace.mjs?build=finality-1','./workspace.mjs?build=marketplace-sync-auth-1');
