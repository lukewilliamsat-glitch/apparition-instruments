// The approved VIII artwork and renderer must never reuse a VII browser cache key.
import {readFileSync as read,writeFileSync as write,mkdirSync,renameSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const dir=fileURLToPath(new URL('.',import.meta.url));
const base='visual/mastercraft/',kit='wiring-kits/index.html';
const sha=b=>createHash('sha256').update(b).digest('hex');
const html=read('static/'+kit,'utf8');
assert.equal(sha(html),'ec48d926821cd71cc5b253b9cf78c756adb82da8835e35831ea13b8d34ca8497');

// Keep the relative import of showroom.mjs in the same version as its loader.
// The model and wood atlas were introduced in VIII and have no earlier variants.
const names=['collection.css','collection.mjs','showroom.mjs','lp.webp','rear.webp'];
const assets=names.map(name=>[name,sha(read('static/'+base+name))]);
const rev='sv-017-'+sha(JSON.stringify(assets)).slice(0,16)+'/';
assert(read('static/'+base+'collection.mjs','utf8').includes("import('./showroom.mjs')"));
let landing=html;
const digests={};
for(const [name,hash] of assets){
 const path=base+rev+name;
 digests[path]=hash;
 if(name==='showroom.mjs')continue;
 const old='/'+base+name;
 assert.equal(html.split(old).length,2);
 landing=landing.replace(old,'/'+path);
}
assert.equal(landing.replaceAll('/'+base+rev,'/'+base),html);
digests[kit]=sha(landing);
if(process.argv.includes('--record'))write(dir+'paths.json',JSON.stringify(digests,null,2)+'\n');
else assert.deepEqual(digests,JSON.parse(read(dir+'paths.json','utf8')));
mkdirSync('static/'+base+rev);
for(const name of names)renameSync('static/'+base+name,'static/'+base+rev+name);
write('static/'+kit,landing);
console.log('Only the four collection URLs changed in HTML. Five assets moved intact to',rev);
