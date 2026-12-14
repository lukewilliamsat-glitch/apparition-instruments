import assert from 'node:assert/strict';import {randomUUID as uuid} from 'node:crypto';import {readFileSync} from 'node:fs';
import {db,exec,value,read,order,report,id,end} from '../nexus-core/db.mjs';
const root=process.env.NEXUS_HEAVY;
const sql=p=>readFileSync(root+'/'+p,'utf8');
const q=(s,p=[])=>db.query(s,p);
const def=async(sig)=>(await q('select pg_get_functiondef($1::regprocedure) d',[sig])).rows[0].d;
try{
 await exec(read('forge/fixture.sql'));await exec(read('chain/fixture.sql'));
 await exec(sql('conflicts.sql'));
 await exec(`alter table public.orders add external_reference text;
 alter table marketplace116.link add env text,add subject text,add ref text,add evidence jsonb;
 create table marketplace116.connection(env text primary key,subject text,seller text,secret uuid,expires_at timestamptz);
 create table marketplace116.financial_evidence(env text,subject text,transaction_id text,source jsonb not null,observed_at timestamptz not null default now(),primary key(env,subject,transaction_id));
 alter table marketplace116.financial_evidence enable row level security;`);
 await exec(sql('d4b/storage.sql'));await exec(sql('d4c/preview.sql'));await exec(sql('d4c/b1-overlay.sql'));
 // Use manual fixtures for the earlier finance parity; signed evidence is exercised separately below.
 await exec("update order_financial_records set document=jsonb_set(document,'{fees,1,source}','\"Admin recorded fixture charge\"')");
 const initial=await order();
 assert.equal(initial.calculation.contributionMinor,145);
 const rowBaseline=await def('eclipse_finance.nexus_b1_row(public.orders)');
 const legacyBaseline=await def('public.command63_financial_evidence(uuid)');
 const hash=async()=>value("(select md5(string_agg(document::text,',' order by order_id)) from order_financial_records)");
 const before=await hash();
 // Two original sealed patches, no edits. Validate overlap with D4C and PT409.
 await exec(sql('forge-candidate.sql'));await exec(sql('chain-candidate.sql'));
 const stockBaseline=await def('ironclad69.nexus_stock(text)');
 await exec(sql('heavy/forge-integrity.sql'));await exec(sql('heavy/chain-reader.sql'));
 let r=await order();assert.equal(r.calculation.contributionMinor,145);assert.equal(r.acquisition[0].provenance,'estimated_landed');
 assert.equal(r.fulfilment.orderId,id);assert.equal(r.advertisingEvidence.status,'not-applicable');assert.equal(await hash(),before);
 const all=await report();assert.equal(all.records.length,260);assert.equal(all.records.find(x=>x.orderId===id).evidenceVersion,r.evidenceVersion);
 assert.equal(all.records.filter(x=>x.contribution===145).length,260);
 // Existing writer remains authority: true matched-set reservation and release.
 await exec("insert into inventory(component_id,quantity) values('matched-heavy',2)");
 await exec("select ironclad69.enrol('matched-heavy')");
 const set=uuid(),pair=uuid();
 await q("insert into ironclad69.sets values($1,'matched-heavy','allocated')",[set]);
 await q("insert into ironclad69.measurements select gen_random_uuid(),id,'accepted',i from ironclad69.batches,generate_series(1,2)i where component_id='matched-heavy'");
 await q("insert into ironclad69.set_members select m.id,$1,true from ironclad69.measurements m join ironclad69.batches b on b.id=m.batch_id where b.component_id='matched-heavy'",[set]);
 await q("insert into orders(id,reference,items,currency,total_pence,payment_status,sales_channel,stripe_checkout_session_id) values($1,'fixture',$2,'GBP',100,'unpaid','WEBSITE','cs_fixture')",[pair,JSON.stringify([{type:'component',productId:'matched-heavy',quantity:2,snapshot:{dominionSetId:set}}])]);
 await q("select dominion79.reserve($1::uuid,$1::uuid::text,$2)",[pair,new Date(Date.now()+600000).toISOString()]);
 const stock=()=>value("public.ironclad69_weighted(array['matched-heavy'])->'matched-heavy'");
 let s=await stock();assert.deepEqual([s.available,s.reserved,s.protected,s.exactPicked,s.reservationIntegrity],[0,2,0,2,'consistent']);
 await exec('begin');
 await q("delete from dominion79.active_units where order_id=$1",[pair]);
 s=await stock();assert.equal(s.available,null);assert.equal(s.reservationIntegrity,'review');assert.equal(s.reservationIssues.invalidPicks,2);
 await exec('rollback');
 assert.equal((await stock()).available,0);
 await q("select dominion79.release_verified($1,'cs_fixture','expired-unpaid')",[pair]);
 s=await stock();assert.equal(s.reserved,0);assert.equal(s.exactPicked,0);assert.equal(s.available,0);assert.equal(s.protected,2);
 console.log('Heavy Forge actual reserve/release: exact picked not double-deducted, invalid ownership withheld, protected stock retained');
 // Existing packing command and shared evidence read are consistent, including conflicting overlap.
 const legacy=()=>value('public.command63_financial_evidence($1)',id);
 assert.equal((await legacy()).packaging.minor,10);
 await q("delete from quartermaster79.historical_packaging where order_id=$1",[id]);
 await q("update orders set fulfillment_applied_at=now() where id=$1",[id]);
 await q("insert into quartermaster79.material values('heavy-pad',0,4,array[120,90,5])");
 await q("insert into quartermaster79.packing(order_id,request_id,sku,state) values($1,$1,'heavy-pad','reserved')",[id]);
 assert.equal((await legacy()).packaging,null);
 await q("select quartermaster79.receive($1,'heavy-pad',$1,'fixture',3,31)",[id]);
 const pack="quartermaster79.complete($1,$1,$1,array[130,100,10],24,'large-letter','TEST1',150)";
 await value(pack,id);await value(pack,id);
 r=await order();let l=await legacy();assert.deepEqual(l.packaging,r.fulfilment.packaging);assert.equal(l.fulfilmentRevision,r.fulfilment.revision);
 assert.equal(await value("(select count(*)::int from quartermaster79.movement where kind='packed')"),1);
 await q("insert into quartermaster79.historical_packaging values($1,11,'estimated',null)",[id]);
 r=await order();l=await legacy();assert.equal(r.kind,'review');assert.equal(l.packaging,null);assert.equal(l.shipping,null);assert.ok(l.fulfilmentIssues.length);
 await q("delete from quartermaster79.historical_packaging where order_id=$1",[id]);
 console.log('Heavy Chain actual receive/pack/replay: legacy evidence and B1 shared revision, conflicting source withheld, single consumption');
 // D4C integrated with both domains. A linked ad is not full coverage.
 await q("update orders set external_reference='11-11111-11111' where id=$1",[id]);
 await q("insert into marketplace116.connection values('production','seller-A','fixture',null,now()+interval '1 day')");
 await q("insert into marketplace116.link(order_id,env,subject,ref,evidence) values($1,'production','seller-A','11-11111-11111','{}')",[id]);
 await q("update order_financial_records set document=jsonb_set(document,'{fees,1,source}','\"Signed eBay Finances evidence · heavy-fee\"') where order_id=$1",[id]);
 const saved=await hash();
 r=await order();assert.equal(r.kind,'review');assert.equal(r.advertisingEvidence.status,'review');
 await q(`select marketplace116.d4_stage('production','seller-A','{"id":"heavy-fee","ref":"11-11111-11111","amount":24,"kind":"NON_SALE_CHARGE","type":"Ad fee","feeType":"AD_FEE","direction":"DEBIT","d4Proof":{"state":"typed-order","refs":["11-11111-11111"]}}')`);
 r=await order();assert.equal(r.kind,'partial');assert.equal(r.advertisingEvidence.linkedMinor,24);assert.equal(r.calculation.contributionMinor,null);assert.equal(await hash(),saved);
 await exec("begin;set local role authenticated;select set_config('request.jwt.claim.sub',gen_random_uuid()::text,true)");
 await assert.rejects(order(),e=>e.code==='42501');await exec('rollback');
 // Restore supplemental readers, then roll back original Chain/Forge in reverse order.
 await exec(legacyBaseline);await exec(stockBaseline);await exec(sql('chain-rollback.sql'));await exec(sql('forge-rollback.sql'));
 assert.equal(await def('eclipse_finance.nexus_b1_row(public.orders)'),rowBaseline);
 assert.equal(await def('public.command63_financial_evidence(uuid)'),legacyBaseline);
 assert.equal(await value("to_regprocedure('ironclad69.nexus_stock(text)') is null and to_regprocedure('quartermaster79.nexus_fulfilment(public.orders)') is null"),true);
 r=await order();assert.equal(r.advertisingEvidence.linkedMinor,24);assert.equal(await hash(),saved);
 console.log('Heavy combined B1/PT409/D4C/Forge/Chain: 260 parity, source/packing/stock protection, saved hashes, private ACL and reverse removal preserving D4C passed');
}finally{await end();}
