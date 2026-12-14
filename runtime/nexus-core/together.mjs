import {exec,value,read,order,id,end} from './db.mjs';
import assert from 'node:assert/strict';
for(const p of ['forge','chain']) await exec(read(p+'/fixture.sql'));
const initial=await order();
for(const [a,b] of [['forge','chain'],['chain','forge']]){
 await exec(read(a+'/candidate.sql'));
 const single=await order();
 await exec(read(b+'/candidate.sql'));
 let r=await order();
 assert.equal(r.acquisition[0].provenance,'estimated_landed');
 assert.equal(r.fulfilment.orderId,id);
 assert.equal(r.calculation.contributionMinor,145);
 await exec("begin;set local role authenticated;select set_config('request.jwt.claim.sub',gen_random_uuid()::text,true)");
 await assert.rejects(order(),e=>e.code==='42501');await exec("rollback");
 await exec("begin;set local role anon");
 await assert.rejects(order(),e=>e.code==='42501');await exec('rollback');
 await exec(read(b+'/rollback.sql'));
 assert.deepEqual(await order(),single);
 await exec(read(a+'/rollback.sql'));
 assert.deepEqual(await order(),initial);
}
console.log('Independent installation and reversal in both orders, unchanged baseline and unprivileged denials passed');
await end();
