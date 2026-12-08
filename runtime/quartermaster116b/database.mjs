import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

export const id=n=>'aaaaaaaa-aaaa-4aaa-8aaa-'+String(n).padStart(12,'0');
export const batch='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
export const labelBatch='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
export async function database(){
 const db=new PGlite();
 for(const file of ['fixture.sql','fixture-workflows.sql','history.sql','eclipse.sql']){
  await db.exec(await readFile(new URL(file,import.meta.url),'utf8'));
 }
 return db;
}
export const history=async(db,action,data={})=>(await db.query('select public.quartermaster116b_history($1,$2) value',[action,data])).rows[0].value;
export const finance=async(db,order)=>(await db.query('select public.command63_financial_evidence($1) value',[order])).rows[0].value;

async function check(){
 const db=await database();
 try{
  const route=n=>history(db,'route',{order:id(n)}).then(r=>r.route);
  assert.deepEqual(await Promise.all([1,2,3,4,5,6,7,8,9,10,11].map(route)),
   ['historical','historical','historical','historical','active','active','active','active','historical','unavailable','recorded']);
  const selection=await history(db,'list',{search:'CAP',channel:'EBAY',page:0});
  assert.deepEqual(new Set(selection.map(x=>x.id)),new Set([1,2,9,12].map(id)));
  assert.equal((await finance(db,id(1))).packaging,null);
  const input={orders:[id(1),id(2),id(9)],materials:[{sku:'ENVELOPE',quantity:1},{sku:'LABEL',quantity:2}],
   stock:'accounted',evidence:'Historical order notes and established packaging configuration'};
  const preview=await history(db,'preview',input);
  assert.equal(preview.orders.length,2);
  assert.equal(preview.skipped[0].id,id(9));
  assert.equal(preview.packagingMinor,16);
  const request=randomUUID();
  assert.equal((await history(db,'apply',{...input,preview,request})).applied,2);
  assert.equal((await history(db,'apply',{...input,preview,request})).applied,2);
  assert.equal((await history(db,'preview',input)).orders.length,0);
  assert.equal((await finance(db,id(1))).packaging.state,'estimated');
  assert.equal((await finance(db,id(1))).packaging.minor,16);
  const protectedPostage={orders:[id(2)],materials:[],stock:'review',evidence:'Postage invoice',postageMinor:191};
  assert.equal((await history(db,'preview',protectedPostage)).orders.length,0);
  assert.equal((await db.query('select count(*)::int n from quartermaster79.movement')).rows[0].n,0);
  const adjust={orders:[id(3),id(4)],materials:[{sku:'ENVELOPE',quantity:2,batch}],
   stock:'adjust',evidence:'Validated receipt and physical count reconciliation'};
  const adjustmentPreview=await history(db,'preview',adjust);
  assert.equal(adjustmentPreview.materials[0].adjustment,-4);
  await assert.rejects(history(db,'apply',{...adjust,preview:{...adjustmentPreview,packagingMinor:0},request:randomUUID()}),/preview has changed/);
  const body={...adjust,preview:adjustmentPreview,request:randomUUID()};
  await history(db,'apply',body);await history(db,'apply',body);
  assert.deepEqual((await db.query("select quantity, (select remaining from quartermaster79.purchase where sku='ENVELOPE') remaining, (select count(*)::int from quartermaster79.movement where kind='historical_adjustment') movements from quartermaster79.material where sku='ENVELOPE'")).rows,
    [{quantity:6,remaining:6,movements:2}]);
  const verify={orders:[id(12)],materials:[],stock:'review',evidence:'Archived receipt',verifiedMinor:18,postageMinor:91};
  const verifiedPreview=await history(db,'preview',verify);
  await history(db,'apply',{...verify,preview:verifiedPreview,request:randomUUID()});
  const evidence=await finance(db,id(12));
  assert.equal(evidence.packaging.state,'confirmed');
  assert.equal(evidence.packaging.minor,18);
  assert.equal(evidence.shipping.minor,91);
  await db.query('select eclipse_finance.check_recorded_costs($1,$2)',[id(12),{costs:{packaging:evidence.packaging,shipping:evidence.shipping}}]);
  await assert.rejects(db.query('select eclipse_finance.check_recorded_costs($1,$2)',[id(12),{costs:{packaging:{...evidence.packaging,minor:999}}}]),/evidence changed/);
  assert.equal((await finance(db,id(8))).packaging.minor,8);
  for(const n of [5,6,7]){
   let revision={generation:0,revision:0};
   const command=async action=>{
    const payload=[id(n),randomUUID(),revision.generation,revision.revision,action];
    revision=(await db.query('select public.quartermaster84w_pack($1,$2,$3,$4,$5) value',payload)).rows[0].value;
    assert.deepEqual((await db.query('select public.quartermaster84w_pack($1,$2,$3,$4,$5) value',payload)).rows[0].value,revision);
   };
   await command({kind:'reserve',sku:'ENVELOPE'});
   await command({kind:'pick',component:'CAP',quantity:1});
   await command({kind:'complete',purchase:batch,mm:[200,120,12],grams:25,format:'large-letter'});
   assert.equal(revision.state,'packed');
   assert.equal((await finance(db,id(n))).packaging.minor,10);
  }
  assert.equal((await db.query("select count(*)::int n from public.orders where status='completed'")).rows[0].n,8);
  assert.equal((await db.query("select count(*)::int n from quartermaster79.movement where kind='packed'")).rows[0].n,3);
  await db.exec('set role anon');
  await assert.rejects(history(db,'list'),/permission denied/);
  await db.exec("reset role; select set_config('fixture.actor','33333333-3333-4333-8333-333333333333',false);set role authenticated");
  await assert.rejects(history(db,'list'),/Workshop access required/);
  await db.exec('reset role');
  console.log('SQL fixtures passed: channel routing, material estimates, protected costs, replay, stock adjustments, active packing, ECLIPSE evidence and access.');
 }finally{await db.close();}
}
if(process.argv[1]?.endsWith('/database.mjs'))await check();
