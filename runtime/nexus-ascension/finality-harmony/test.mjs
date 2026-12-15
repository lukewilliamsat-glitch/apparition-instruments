import assert from 'node:assert/strict';import pg from 'pg';import {readFileSync} from 'node:fs';
assert.equal(process.env.PGDATABASE,'nexus_fixture');assert.equal(process.env.PGHOST,'127.0.0.1');
const db=new pg.Client();await db.connect();const q=(s,p=[])=>db.query(s,p);
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
try{
 await q(read('./fixture.sql'));
 await q(read('../finality-import/dependencies.sql'));await q(read('../unification-exact/candidate.sql'));
 await q(read('../unification-operations/import/candidate.sql'));await q(read('./candidate.sql'));
 await q(read('../d4b/storage.sql'));await q(read('../d4c/preview.sql'));await q(read('../d4c/b1-overlay.sql'));
 await q(read('../finality-credits/candidate.sql'));
 await q(`create trigger harmony_capture before update on public.inventory for each row execute function ironclad69.capture_pool_before_change();
 create trigger harmony_track after update of quantity on public.inventory for each row execute function ironclad69.track_inventory();
 create constraint trigger harmony_freeze after insert or update on public.orders deferrable initially deferred for each row execute function ironclad69.freeze_order_average();
 set request.jwt.claim.sub='11000000-1111-4111-8111-111111111111';`);
 const id='11000000-1111-4111-8111-000000000799',actor='11000000-1111-4111-8111-111111111111',ref='55-55555-55555';
 const order={requestId:'11000000-1111-4111-8111-000000000899',channel:'EBAY',externalReference:ref,orderDate:'2026-12-10',customerName:'Fixture',postagePence:0,items:[{type:'component',productId:'harmony-cap',quantity:2,unitPricePence:200,lineTotal:399}]};
 const doc=JSON.parse(read('../../nexus-b1/example.json'));doc.lines=[{id:'line-0',label:'Fixture cap',productId:'harmony-cap',quantity:2,unitPriceMinor:200,priceBasis:'before_discount',discountMinor:1,unitCostMicro:null,costState:'unknown',costSource:''}];doc.feesComplete=false;doc.fees=doc.fees.map((f,i)=>({...f,source:i===1?'Signed eBay Finances evidence · harmony-ad':'Admin recorded fixture transaction fee'}));doc.costs.shipping={minor:null,state:'unknown',source:''};doc.actualPaidMinor=399;
 const proof={mode:'new',total:399,refund:0,delivery:{},keys:['b'.repeat(64)],lines:[],order,document:doc};
 await q('insert into marketplace116a.commercial_tickets(id,actor,subject,provider_ref,proof) values($1,$2,$3,$4,$5)',[id,actor,'seller-harmony',ref,JSON.stringify(proof)]);
 const baseline=await q("select md5(string_agg(document::text,',' order by order_id)) hash from order_financial_records");
 const importOrder=()=>q("select public.marketplace116b_commit_commercial($1,'deduct') v",[id]);
 // Force actual Financial Core to return a structured revision conflict (not a thrown validation error).
 await q(`create function public.harmony_fixture_conflict() returns trigger language plpgsql as $$
 begin if new.external_reference='55-55555-55555' then
 insert into public.order_financial_records(order_id,revision,document,order_basis_hash,updated_by) values(new.id,1,'{}',public.command63_finance_basis(new),'11000000-1111-4111-8111-111111111111');end if;return new;end $$;
 create trigger harmony_fixture_conflict after insert on public.orders for each row execute function public.harmony_fixture_conflict();`);
 await assert.rejects(importOrder(),e=>e.code==='PT409');
 const count=async(s,p=[])=>Number((await q(s,p)).rows[0].n);
 assert.equal(await count("select quantity n from inventory where component_id='harmony-cap'"),10);
 assert.equal(await count("select remaining n from ironclad69.batches where component_id='harmony-cap'"),10);
 assert.equal(await count("select count(*) n from public.orders where external_reference=$1",[ref]),0);
 assert.equal(await count("select count(*) n from marketplace116.link where ref=$1",[ref]),0);
 assert.equal(await count("select count(*) n from ironclad69.movements where component_id='harmony-cap'"),0);
 assert.equal((await q('select receipt from marketplace116a.commercial_tickets where id=$1',[id])).rows[0].receipt,null);
 assert.equal((await q("select md5(string_agg(document::text,',' order by order_id)) hash from order_financial_records")).rows[0].hash,baseline.rows[0].hash);
 await q('drop trigger harmony_fixture_conflict on public.orders;drop function public.harmony_fixture_conflict()');
 const result=(await importOrder()).rows[0].v;const oid=result.id;
 assert.equal(result.duplicate,false);
 assert.equal(await count("select quantity n from inventory where component_id='harmony-cap'"),8);
 assert.equal(await count("select remaining n from ironclad69.batches where component_id='harmony-cap'"),8);
 const saved=(await q('select revision,document from order_financial_records where order_id=$1',[oid])).rows[0];assert.equal(saved.revision,1);assert.equal(saved.document.lines[0].unitCostMicro,400000);
 assert.equal(await count('select count(*) n from order_financial_revisions where order_id=$1',[oid]),1);
 assert.equal(await count('select count(*) n from ironclad69.order_average_cost where order_id=$1',[oid]),1);
 assert.deepEqual((await importOrder()).rows[0].v,result);
 const row=async()=> (await q('select public.command63_financial_nexus(array[$1::uuid])->\'records\'->0 v',[oid])).rows[0].v;
 let v=await row();assert.equal(v.kind,'review',JSON.stringify(v));assert.equal(v.advertisingEvidence.status,'review');
 const ev={id:'harmony-ad',ref,amount:24,kind:'NON_SALE_CHARGE',type:'Ad fee',feeType:'AD_FEE',direction:'DEBIT',d4Proof:{state:'typed-order',refs:[ref]}};
 await q("select marketplace116.d4_stage('production','seller-harmony',$1::jsonb)",[JSON.stringify(ev)]);
 v=await row();assert.equal(v.advertisingEvidence.status,'linked-amount');assert.equal(v.calculation.contributionMinor,null);
 await q("select marketplace116.d4_stage('production','seller-harmony',$1::jsonb)",[JSON.stringify({...ev,id:'harmony-credit',direction:'CREDIT',amount:10})]);
 v=await row();assert.equal(v.kind,'review');assert.equal(v.advertisingEvidence.creditEvidence.observedCreditMinor,10);assert.equal(v.advertisingEvidence.creditEvidence.netFeeMinor,null);
 assert.deepEqual((await q('select revision,document from order_financial_records where order_id=$1',[oid])).rows[0],saved);
 assert.equal((await q("select md5(string_agg(document::text,',' order by order_id)) hash from order_financial_records where order_id<>$1",[oid])).rows[0].hash,baseline.rows[0].hash);
 console.log('FINALITY D: actual import + tracked stock + weighted acquisition + actual financial save/audit + B1 advertising/credit read; structured conflict atomic rollback, receipt replay and 260 existing records preserved');
}finally{await db.end();}
