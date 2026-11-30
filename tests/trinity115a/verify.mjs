import fs from 'node:fs/promises';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';
const [root,work]=process.argv.slice(2),repo=p=>root+'/'+p;
const old=await fs.readFile(repo('tests/refinement114c/architect/contract.mjs'),'utf8'),current=await fs.readFile(repo('tests/trinity115a/architect/contract.mjs'),'utf8');assert.equal(current.slice(current.indexOf('const pots=')),old.slice(old.indexOf('const pots=')),'authoritative electrical derivation unchanged');
const reg=JSON.parse(await fs.readFile(repo('tests/trinity115a/register.json')));const {assetForProduct}=await import(pathToFileURL(repo('tests/trinity115a/architect/contract.mjs')));
for(const [id,s]of Object.entries(reg.specimens)){
 const data=await fs.readFile(repo('tests/trinity115a/assets/'+id.toLowerCase()+'.glb'));assert.equal(data.length,s.glbBytes);assert.equal(createHash('sha256').update(data).digest('hex'),s.glbSHA256);assert.equal(data.readUInt32LE(0),0x46546c67);
 const json=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));assert(json.extensionsUsed.includes('EXT_meshopt_compression'));assert(json.extensionsUsed.includes('KHR_mesh_quantization'));assert(json.nodes.some(n=>n.name?.includes(id)));assert(json.meshes.every(m=>m.primitives.every(p=>p.attributes.NORMAL!==undefined)));assert(json.materials.some(m=>m.name.includes('phenolic')),'insulating board is separate');
 assert.equal(Object.keys(s.anchorsMM).filter(k=>/^lug/.test(k)).length,3);assert.equal(s.axis.join(','),'0,1,0');assert(s.inventoryIds.length>0);assert(!s.partNumber);assert(data.length<1700000);
 for(const p of Object.values(s.anchorsMM)){assert(p.every(Number.isFinite));assert(p.every((v,i)=>v>=s.minMM[i]-.5&&v<=s.maxMM[i]+.5),'anchor within geometry bounds');}
}
for(const id of reg.specimens['SV-007'].inventoryIds){const a=assetForProduct({id,category:'potentiometers',manufacturer:'Alpha',specs:{Type:'Standard'}});assert.equal(a.assetId,'SV-007');assert.equal(a.productId,id);assert(a.illustrative);}
for(const type of ['Mini','Push/Pull'])assert.equal(assetForProduct({id:'pot-short-alpha-a',category:'potentiometers',manufacturer:'Alpha',specs:{Type:type}}),null);
assert.equal(assetForProduct({id:'unknown',category:'potentiometers',manufacturer:'Alpha',specs:{}}),null);
const manifest=JSON.parse(await fs.readFile(work+'/trinity115a-inventory.json'));assert.deepEqual(manifest.changed,['architect113/contract.mjs','architect113/entry.mjs','architect113/viewer.bundle.mjs','les-paul-kits/index.html']);
assert(reg.specimens['SV-008'].shaftNodes);assert.equal(Object.keys(reg.specimens['SV-008'].anchorsMM).filter(k=>k.startsWith('switch')).length,6);
assert(reg.reserved.every(id=>!reg.specimens[id]));console.log('PASS CAD seals/materials/normals/dimensions, nine independent push/pull terminals, stable inventory identities, original electrical contract, explicit unsupported variants and exact public preservation delta');
