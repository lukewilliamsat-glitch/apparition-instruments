import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {database,write,batch} from './artificer-fixture/database.mjs';

const db=await database();
try{
 await db.exec('create role service_role; create schema marketplace116a;');
 await db.exec(await readFile(new URL('./exact-pair-plan.sql',import.meta.url),'utf8'));
 const session=(await write(db,'start',{component:'cap',batch,nominal:'0.047',symbol:'µF',expected:'4',tolerance:'5',criteria:'4'})).id;
 const measurements=[];
 for(const value of ['47','47.2','47.4','47.6'])measurements.push(await write(db,'measure',{session,value,symbol:'nF'}));
 await write(db,'finish',{session});
 const pair=(await write(db,'set',{component:'cap',units:measurements.slice(0,2).map(x=>x.unit),bp:100})).id;
 await write(db,'set',{component:'cap',units:measurements.slice(2).map(x=>x.unit),bp:100});
 const get=async (pairs,loose)=>(await db.query("select marketplace116a.exact_pair_plan('cap',$1,$2) as plan",[pairs,loose])).rows[0].plan;
 const planned=await get(2,8);
 assert.equal(planned.units.length,4);
 assert.equal(new Set(planned.units.map(x=>x.unit)).size,4);
 assert(planned.units.every(x=>x.batch===batch&&x.batchCostMinor===1200&&x.batchQuantity===12));
 await assert.rejects(get(2,9),/Loose stock/);
 await assert.rejects(get(3,0),/Insufficient eligible/);
 await db.query('insert into dominion79.active_units values($1,gen_random_uuid())',[measurements[0].unit]);
 assert((await get(1,8)).sets.every(x=>x!==pair));
 await assert.rejects(get(2,0),/Insufficient eligible/);
 assert.equal((await db.query("select quantity::int from public.inventory where component_id='cap'")).rows[0].quantity,12);
 console.log('Exact pair planning used typed, current readings and distinct units, excluded held pairs, and protected shared loose stock');
}finally{await db.close();}
