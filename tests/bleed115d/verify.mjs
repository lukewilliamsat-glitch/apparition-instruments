import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import fs from 'node:fs/promises';
import path from 'node:path';
const site=path.resolve(process.argv[2]);
const load=file=>import(pathToFileURL(path.join(site,file)));
const {resolveBleeds}=await load('architect113/bleed-network.mjs');
const {makeCircuit}=await load('wiring-generator/model.fixture.mjs');
for(const wiring of ['modern','60s','50s']){
  for(const [product,bleed,parallel] of [['bleed-cap','cap',false],['bleed-prs','prs',false],['bleed-duncan','duncan',true],['bleed-premium','duncan',true]]){
    const graph=makeCircuit({guitar:'les-paul',wiring,bleed});
    const result=resolveBleeds(graph,product);
    assert.equal(result.length,wiring==='50s'?0:2);
    for(const assembly of result)assert.equal(assembly.parallel,parallel);
    assert.equal(resolveBleeds(graph,'unknown').length,0);
    const withoutLead={...graph,connections:graph.connections.filter(edge=>edge.id!=='neckBleedIn')};
    assert.equal(resolveBleeds(withoutLead,product).length,wiring==='50s'?0:1);
  }
}
const {createAdminComponentRepository}=await load('backend/component-data.mjs');
const record={id:'fixture',sku:'fixture',category:'resistors',name:'Fixture resistor',specs:{Resistance:'1100 Ω'}};
const calls=[];
const repository=createAdminComponentRepository({send:async(table,options)=>{
  calls.push([table,options]);
  const rows=table==='components'?(options.query.includes('select=image')?[{image:{kind:'embedded'}}]:[record]):table==='inventory'?[{component_id:'fixture',quantity:1}]:[];
  return Response.json(rows);
}});
assert.equal((await repository.list())[0].stock,1);
assert(!calls[0][1].query.includes('*'));
assert(!calls[0][1].query.includes('image'));
assert.deepEqual(await repository.imageFor('fixture'),{kind:'embedded'});
assert(calls.at(-1)[1].query.endsWith('id=eq.fixture'));
const {normaliseComponentInput}=await load('admin/data.mjs');
assert.equal(normaliseComponentInput({...record,stock:1,specs:{Resistance:'1.1 kΩ'}},[]).specs.Resistance,'1100 Ω');
for(const n of ['003','004','005','006']){
  const b=await fs.readFile(path.join(site,'assets/bleed115d/sv-'+n+'.glb'));
  assert.equal(b.readUInt32LE(0),0x46546c67);
  assert.equal(b.readUInt32LE(8),b.length);
}
console.log('PASS: all four catalogue bleed graphs, exact lead gating, no 50s bleed, bounded Admin read and canonical resistor units.');
