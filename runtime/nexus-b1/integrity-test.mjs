import assert from 'node:assert/strict';
import pg from 'pg';
assert.equal(process.env.PGDATABASE,'nexus_fixture');
assert.equal(process.env.PGHOST,'127.0.0.1');
const db=new pg.Client();await db.connect();
const id='11000000-1111-4111-8111-000000000002';
const batch='11000000-1111-4111-8111-000000000999';
const other='11000000-1111-4111-8111-000000000998';
const actor='11000000-1111-4111-8111-111111111111';
const query=(s,p)=>db.query(s,p);
const read=async()=> (await query('select command63_financial_nexus(array[$1::uuid]) v',[id])).rows[0].v.records[0];
const saveDoc=d=>query('update order_financial_records set document=$1 where order_id=$2',[JSON.stringify(d),id]);
try{
 await query("select set_config('request.jwt.claim.sub',$1,false)",[actor]);
 const original=(await read()).savedDocument;
 const d=structuredClone(original);
 const changeChannel=async channel=>{
  await query("update orders set sales_channel=$1,paid_at=now(),stripe_payment_intent_id='fixture' where id=$2",[channel,id]);
  await query('update order_financial_records f set order_basis_hash=command63_finance_basis(o) from orders o where f.order_id=o.id and o.id=$1',[id]);
 };
 const tx=d.fees[0], ad=d.fees[1];
 await saveDoc({...d,fees:[{...tx,direction:'credit'},ad]});
 let r=await read();assert.equal(r.calculation.contributionMinor,null);assert.equal(r.calculation.partialMinor,323);
 await saveDoc({...d,fees:[{...tx,includes:['advertising']}]});
 assert.equal((await read()).calculation.contributionMinor,169);
 await changeChannel('WEBSITE');await saveDoc(d);
 assert.equal((await read()).calculation.contributionMinor,null);
 await saveDoc({...d,fees:[{...tx,category:'payment'}]});
 assert.equal((await read()).calculation.contributionMinor,169);
 await changeChannel('DIRECT');await saveDoc({...d,fees:[]});
 assert.equal((await read()).calculation.contributionMinor,null);
 await saveDoc({...d,fees:[{...tx,category:'payment',actualMinor:0,source:'Admin verified zero fee against: Cash sale receipt #123'}]});
 assert.equal((await read()).calculation.contributionMinor,258);
 await changeChannel('EBAY');
 await saveDoc({...d,fees:[tx,{...ad,actualMinor:0,source:'Signed eBay Finances evidence · order',chargeReference:'ebay116:fixture'}]});
 assert.equal((await read()).calculation.contributionMinor,null);
 await saveDoc({...d,fees:[tx,{...ad,actualMinor:0,source:'Admin verified zero fee against: Statement DEC-051'}]});
 assert.equal((await read()).calculation.contributionMinor,169);
 const material=structuredClone(d);
 material.lines[0].costSource='Approved raw material only';
 await saveDoc(material);
 r=await read();assert.equal(r.calculation.materialOnlyMinor,40);assert.equal(r.calculation.cogsMinor,null);
 assert.equal(r.calculation.contributionMinor,null);assert.equal(r.calculation.partialMinor,185);
 assert.deepEqual(r.savedDocument,material);

 // Use the actual production constituent projection to generate the digest and
 // basis for a mixed opening/landed BOM, then run it through the NEXUS facade.
 const item={name:'Mixed assembly',type:'assembly',currency:'GBP',sku:'AI-ASSEMBLY',productId:'assembly-fixture',quantity:1,unitPrice:399,lineTotal:399,
  snapshot:{assemblyId:'assembly-fixture',sku:'AI-ASSEMBLY',stockRequirements:[{componentId:'cde-022',quantity:1},{componentId:'cde-047',quantity:1}]}};
 const trace=(component_id,batch_id,batch_total_minor)=>({line_index:0,component_id,batch_id,batch_total_minor,quantity:1,batch_quantity:1,basis:'verified_physical_trace'});
 await query('delete from order_financial_records where order_id=$1',[id]);
 await query('update orders set items=$1 where id=$2',[JSON.stringify([item]),id]);
 const projected=(await query('select ironclad69.constituent_projection($1,$2) v',[
  JSON.stringify([item]),JSON.stringify([trace('cde-022',batch,40),trace('cde-047',other,20)])])).rows[0].v;
 assert.match(projected[0].batch_id,/^constituents:[a-f0-9]{64}$/);
 assert.equal(projected[0].basis,'verified_physical_trace');
 assert.equal(projected[0].line_cost_minor,60);
 await query('insert into ironclad69.samples values($1,$2)',[id,JSON.stringify(projected)]);
 r=await read();assert.equal(r.calculation.cogsMinor,null);assert.equal(r.document.lines[0].costState,'unknown');
 await query('delete from ironclad69.opening_evidence where batch_id=$1',[batch]);
 r=await read();assert.equal(r.calculation.cogsMinor,60);assert.equal(r.document.lines[0].costState,'confirmed');
 console.log('W1–W4 extended: channel and combined coverage, credits, audited zero, material-only partial, native constituent mixed and landed controls passed.');
}finally{await db.end();}
