import assert from 'node:assert/strict';
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const root=process.argv[2];
for(const file of ['les-paul-kits/kits.mjs','les-paul-kits/kits.css','les-paul-kits/compare.mjs',
 'wiring-kits/builder-entry.mjs','wiring-kits/family-repository.mjs']){
 copyFileSync(new URL('./site/'+file,import.meta.url),join(root,file));
}
const path=join(root,'les-paul-kits','index.html');
let html=readFileSync(path,'utf8');
for(const [prior,next] of [
 ['builder-entry.mjs?v=p10hi&build=sentinel77a-c1','builder-entry.mjs?build=coronation122a-links'],
 ['kits.css?v=p10hi-layout&build=afbac1358e782b588d222960eebb03f170a026bb','kits.css?build=coronation122a-links']
]){
 assert.equal(html.split(prior).length,2);html=html.replace(prior,next);
}
writeFileSync(path,html);
