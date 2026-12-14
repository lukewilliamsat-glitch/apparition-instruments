import assert from 'node:assert/strict';
import {db,exec,value,report,end} from '../db.mjs';
import {diagnostic} from './billing.mjs';
import {calculateEconomicsV2} from './legacy/economics-v2.mjs';
await exec(`update quartermaster79.historical_packaging set packaging_minor=5 where order_id=(select max(order_id::text)::uuid from quartermaster79.historical_packaging);
update orders set sales_channel='DIRECT' where reference='AI-010100';
update order_financial_records f set order_basis_hash=command63_finance_basis(o) from orders o where o.id=f.order_id;
insert into watchtower_b.test_orders select id,auth.uid() from orders where reference='AI-010100';
insert into marketplace116a.order_archive select id from orders where reference='AI-010101';`);
await exec('begin isolation level repeatable read read only');
const result=await report();
let cash=0,estimated=0,gaps=0,cost=0,tests=0,archived=0;
const comparison=[];
for(let offset=0;offset<result.records.length;offset+=50){
 const scope=result.records.slice(offset,offset+50);
 const selected=await value('command63_financial_nexus($1::uuid[])',scope.map(r=>r.orderId));
 for(const r of selected.records){
  const saved=await value('command63_financial_read($1)',r.orderId);
  const row=scope.find(x=>x.orderId===r.orderId);
  assert.equal(row.evidenceVersion,r.evidenceVersion);
  assert.equal(saved.orderBasisHash,r.orderBasisHash);
  assert.equal(saved.revision,r.savedFinanceRevision);
  assert.deepEqual(saved.document,r.savedDocument);
  const old=calculateEconomicsV2(saved.document);
  if(old.fulfilmentCosts.packaging===null){gaps++;cost+=r.calculation.fulfilmentCosts.packaging;}
  cash+=r.total-r.refund;
  if(r.archived)archived++;
  if(r.classifiedTest)tests++;else estimated+=r.calculation.contributionMinor;
  comparison.push({id:r.orderId,basis:r.orderBasisHash,revision:saved.revision,evidence:r.evidenceVersion,old:old.contributionMinor,current:row.contribution,status:r.kind,test:r.classifiedTest,archived:r.archived});
 }
}
assert.deepEqual([cash,gaps,cost,tests,archived,estimated],[260*399,38,375,1,1,259*145+5]);
assert.equal(result.groups[0].estimatedMinor,estimated);
assert.equal(result.groups[0].orders,259);
assert.equal((await report()).scopeRevision,result.scopeRevision);
await exec('commit');
if(process.env.NEXUS_REPORT)(await import('node:fs')).writeFileSync(process.env.NEXUS_REPORT,JSON.stringify(comparison));
console.log('Synthetic consistent comparison',comparison.length,{cash,gaps,cost,tests,archived,estimated});
const host={requireOwner:async role=>({id:'fixture',role}),verifiedSeller:async()=>({subject:'seller',name:'apparitioninstruments',environment:'production'}),
 verifiedOrder:async id=>({id,channel:'EBAY',verified:true,subject:'seller',ref:'11-11111-11111'}),
 signedGet:async(subject,path,q)=>{
  assert.equal(path,'/sell/finances/v1/billing_activity');assert.equal(q.filter,'orderId:{11-11111-11111}');
  return {offset:0,total:0,billingActivities:[]};
 }};
await assert.rejects(diagnostic(host)('staff','id'));
assert.deepEqual(await diagnostic(host)('owner','id'),{coverage:'unknown',entries:0,minor:null});
assert.equal((await diagnostic({...host,signedGet:async()=>{throw Error('failure')}})('owner','id')).coverage,'unavailable');
console.log('Diagnostic fixture owner, scope, missing charge and failure passed');
await end();
