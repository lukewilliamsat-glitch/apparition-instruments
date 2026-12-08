import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {matchSets} from './ui/matching.mjs';
export const batch='aaaaaaaa-aaaa-4aaa-8aaa-000000000001';
export async function database(){
 const db=new PGlite();
 for(const path of ['fixture.sql','fixture-functions.sql','artificer.sql'])await db.exec(await readFile(new URL(path,import.meta.url),'utf8'));
 return db;
}
export const call=async(db,action,data={})=>(await db.query('select public.artificer120_admin($1,$2) result',[action,data])).rows[0].result;
export const write=(db,action,data)=>call(db,action,{...data,request:randomUUID()});
async function test(){
 const db=await database();
 try{
  const start=(component,batch,nominal,symbol,expected='5')=>write(db,'start',{component,batch,nominal,symbol,expected,tolerance:'5',criteria:'4'});
  const cap=(await start('cap',batch,'0.047','µF')).id;
  await assert.rejects(write(db,'measure',{session:cap,value:'47',symbol:'kΩ'}),/Invalid unit/);
  const measures=[];
  for(const [value,symbol] of [['47','nF'],['47200','pF'],['0.0474','µF'],['47.6','nF'],['49.35','nF']]){
   measures.push(await write(db,'measure',{session:cap,value,symbol}));
  }
  assert.deepEqual(measures.map(x=>x.quality),['pass','pass','pass','pass','outside']);
  await write(db,'finish',{session:cap});
  let {units}=await call(db,'register',{component:'cap',batch});
  assert.deepEqual(new Set(units.map(x=>x.canonical.split('.')[0])),new Set(['47000','47200','47400','47600','49350']));
  assert.equal(matchSets(units,2,100).sets.length,2);
  assert.equal(matchSets(units,4,200).sets.length,1);
  assert.equal(matchSets(units,4,100).sets.length,0);
  const entry={request:randomUUID(),component:'cap',units:measures.slice(0,4).map(x=>x.unit),bp:200};
  const set=await call(db,'set',entry);
  assert.deepEqual(await call(db,'set',entry),set);
  await assert.rejects(write(db,'set',{...entry,request:randomUUID()}),/incompatible/);
  await assert.rejects(write(db,'qc',{unit:measures[0].unit,expectedReading:measures[0].reading,decision:'rejected',reason:'Fixture reason'}),/Release the set/);
  await write(db,'release',{set:set.id});
  const retest=await write(db,'retest',{unit:measures[4].unit,expectedReading:measures[4].reading,value:'47',symbol:'nF',reason:'Fixture retest'});
  assert.equal(retest.quality,'pass');
  assert.equal((await call(db,'history',{unit:retest.unit})).length,2);
  await assert.rejects(write(db,'qc',{unit:retest.unit,expectedReading:measures[4].reading,decision:'retest',reason:'Fixture reason'}),/reading changed/);
  await write(db,'qc',{unit:retest.unit,expectedReading:retest.reading,decision:'rejected',reason:'Fixture rejection'});
  const pot=(await start('pot',null,'500','kΩ','2')).id;
  const potB=(await start('pot-b',null,'0.5','MΩ','1')).id;
  const p=await write(db,'measure',{session:pot,value:'500000',symbol:'Ω'});
  const p2=await write(db,'measure',{session:pot,value:'0.501',symbol:'MΩ'});
  const b=await write(db,'measure',{session:potB,value:'501',symbol:'kΩ'});
  await assert.rejects(write(db,'set',{component:'pot',units:[p.unit,b.unit],bp:200}),/incompatible/);
  await write(db,'set',{component:'pot',units:[p.unit,p2.unit],bp:50});
  const capStock=(await db.query("select quantity from public.inventory where component_id='cap'")).rows[0].quantity;
  assert.equal(capStock,12);
  await db.exec('set role anon');
  await assert.rejects(call(db,'catalogue'),/permission denied/);
  await db.exec("reset role;select set_config('fixture.actor','33333333-3333-4333-8333-333333333333',false);set role authenticated");
  await assert.rejects(call(db,'catalogue'),/Admin membership required/);
  console.log('ARTIFICER SQL passed: unit conversion, tolerance, stock, batch identity, retest, QC, pair/quartet disjoint matching, set replay, release, compatibility and authorisation.');
 }finally{await db.close();}
}
if(process.argv[1]?.endsWith('/database.mjs'))await test();
