// Wizard regression cases with native constituent projection instead of samples.
import {db,exec,id} from '../db.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
await exec('begin');
const batch='11000000-1111-4111-8111-000000000999';
const query=(s,p)=>db.query(s,p);
const read=async()=> (await query('select command63_financial_nexus(array[$1::uuid]) v',[id])).rows[0].v.records[0];
const saveDoc=d=>query('update order_financial_records set document=$1 where order_id=$2',[JSON.stringify(d),id]);
const outcomes=[];
const note=(test,r,expected,pass)=>{const result={test,expected,observed:{kind:r.kind,contribution:r.calculation?.contributionMinor,partial:r.calculation?.partialMinor,costState:r.document?.lines[0]?.costState,unknown:r.calculation?.unknown,conflicts:r.calculation?.conflicts,reason:r.reason},pass};outcomes.push(result);console.log('WIZARD_REVIEW '+JSON.stringify(result));};
{
 
 const d=JSON.parse(readFileSync('example.json'));
 Object.assign(d,{marketplaceTaxMinor:0,marketplaceTaxState:'confirmed',marketplaceTaxSource:'Fixture invoice',tax:{state:'not_applicable',minor:null,source:''}});
 Object.assign(d.lines[0],{costState:'confirmed',costSource:'Verified landed invoice'});
 d.costs.packaging={minor:10,state:'confirmed',source:'Verified packing invoice'};
 await saveDoc(d);
 let r=await read();assert.equal(r.kind,'complete');assert.equal(r.calculation.contributionMinor,145);
 const missing=structuredClone(d);missing.fees=missing.fees.filter(f=>f.category!=='marketplace');
 await saveDoc(missing);r=await read();
 note('Missing marketplace transaction fee with legacy feesComplete=true',r,'No complete contribution without transaction fee evidence or supported combined coverage',r.calculation?.contributionMinor==null);
 const zero=structuredClone(d);zero.fees[1].actualMinor=0;zero.fees[1].source='Admin recorded this separated fee for the order.';zero.fees[1].chargeReference='';
 await saveDoc(zero);r=await read();
 note('Generic manual zero with no charge/evidence reference',r,'Review or explicit evidence required by NEXUS authorisation',r.calculation?.contributionMinor==null);
 const material=structuredClone(d);material.lines[0].costSource='Approved raw material only';
 await saveDoc(material);r=await read();
 note('Explicit material-only cost treated as full acquisition',r,'No complete estimated contribution unless landed cost is evidenced or independently estimated',r.calculation?.contributionMinor==null);
 await query('delete from order_financial_records where order_id=$1',[id]);
 const item={name:'Assembly fixture',type:'assembly',currency:'GBP',sku:'AI-ASSEMBLY',productId:'assembly-fixture',quantity:1,unitPrice:399,lineTotal:399,snapshot:{assemblyId:'assembly-fixture',sku:'AI-ASSEMBLY',stockRequirements:[{componentId:'cde-022',quantity:1}]}};
 await query('update orders set items=$1 where id=$2',[JSON.stringify([item]),id]);
 await query('insert into ironclad69.batches values($1,$2)',[batch,'cde-022']);
 await query('insert into ironclad69.opening_evidence values($1)',[batch]);
 await query("insert into ironclad69.constituent_snapshots(order_id,line_index,component_id,batch_id,quantity,batch_total_minor,batch_quantity,basis,items_hash) select id,0,'cde-022',$1,1,40,1,'verified_physical_trace',sha256(convert_to(items::text,'UTF8')) from orders where id=$2",[batch,id]);
 r=await read();note('Aggregate constituent trace with untyped opening evidence',r,'Do not promote uncertain opening material cost to confirmed landed acquisition',r.document.lines[0].costState==='unknown' && r.calculation.cogsMinor===null && r.acquisition[0].batch.startsWith('constituents:'));
 console.log('WIZARD_TOTAL '+JSON.stringify({cases:outcomes.length,passed:outcomes.filter(x=>x.pass).length}));
 if(outcomes.some(x=>!x.pass))process.exitCode=1;

 await query('delete from ironclad69.opening_evidence where batch_id=$1',[batch]);
 assert.equal((await read()).calculation.cogsMinor,40);
}
await exec('rollback');
