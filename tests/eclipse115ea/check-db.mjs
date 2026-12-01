import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(),source=process.argv[2];
async function run(name){await db.exec(await fs.readFile(source+'/'+name,'utf8'));}
async function query(sql,params=[]){return (await db.query(sql,params)).rows[0];}
const sku='fixture-cap',ord='11111111-1111-4111-8111-111111111144';
const items=[{type:'component',productId:sku,quantity:1},{type:'kit',productId:'fixture-kit',quantity:2,snapshot:{stockRequirements:[{componentId:sku,quantity:4}]}},{type:'assembly',productId:'pair',quantity:1,snapshot:{stockRequirements:[{componentId:sku,quantity:2}]}}];
try{
 for(const name of ['fixture.sql','baseline-functions.sql','migration.sql'])await db.exec(await fs.readFile(source+'/../eclipse115e/'+name,'utf8'));
 await db.exec(`
 alter table public.orders add column fulfillment_applied_at timestamptz;
 create table ironclad69.purchase_orders(id uuid primary key,state text);
 create table ironclad69.receipts(id uuid primary key,po_id uuid);
 create table ironclad69.batches(id uuid primary key default gen_random_uuid(),component_id text,remaining int,quantity int,cost_minor bigint,origin text,receipt_id uuid);
 insert into ironclad69.purchase_orders values ('10000000-0000-4000-8000-000000000001','received'),('20000000-0000-4000-8000-000000000001','cancelled');
 insert into ironclad69.receipts values ('10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001'),('20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001');
 insert into ironclad69.batches(component_id,remaining,quantity,cost_minor,origin,receipt_id) values
 ('fixture-cap',10,20,200,'receipt','10000000-0000-4000-8000-000000000001'),
 ('fixture-cap',30,30,900,'receipt','10000000-0000-4000-8000-000000000001'),
 ('fixture-cap',0,40,null,'opening',null),
 ('uncosted',10,10,null,'opening',null),('uncosted',10,10,100,'receipt','10000000-0000-4000-8000-000000000001'),
 ('uncosted',2,2,999,'receipt','20000000-0000-4000-8000-000000000001');
 create function ironclad69.actor() returns uuid language sql as $$ select public.command63_finance_actor() $$;
 `);
 await run('migration.sql');
 assert.deepEqual((await query('select ironclad69.weighted_pool($1) p',[sku])).p,{units:40,costedUnits:40,unitMicro:250000});
 assert.deepEqual((await query("select ironclad69.weighted_pool('uncosted') p")).p,{units:22,costedUnits:10,unitMicro:100000});
 await db.transaction(async tx=>{
   await tx.query("update ironclad69.batches set remaining=remaining-10 where component_id=$1 and quantity=20",[sku]);
   await tx.query("insert into public.orders(id,items,currency,sales_channel,payment_status,subtotal_pence,delivery_pence,total_pence,refunded_pence,fulfillment_applied_at) values($1,$2,'GBP','EBAY','paid',900,100,1000,0,now())",[ord,JSON.stringify(items)]);
 });
 await db.query("insert into quartermaster79.packing values($1,'packed','22222222-2222-4222-8222-222222222222',10)",[ord]);
 await db.exec("set request.jwt.claim.sub='11111111-1111-4111-8111-111111111111'");
 const evidence=async()=> (await query('select public.command63_financial_evidence($1) p',[ord])).p;
 let result=await evidence();
 assert.equal(result.packaging.minor,10);assert.equal(result.shipping,null);
 assert.deepEqual(result.weighted.map(r=>r.unit_micro),[250000,1000000,500000]);
 assert.deepEqual(result.estimate.map(r=>r.unit_micro),[300000,1200000,600000]);
 await db.exec("update ironclad69.batches set cost_minor=1200 where component_id='fixture-cap' and quantity=30");
 result=await evidence();assert.equal(result.weighted[0].unit_micro,250000);assert.equal(result.estimate[0].unit_micro,400000);
 await db.exec("create or replace function public.ironclad69_cost_read(p_order uuid) returns jsonb language plpgsql as $$begin raise exception 'Fixture acquisition service failure';end$$");
 result=await evidence();assert.equal(result.packaging.minor,10);assert.deepEqual(result.acquisition,[]);
 await db.exec('set role anon');
 await assert.rejects(()=>evidence(),error=>error.code==='42501');
 console.log('PASS landed weighted averages, uncosted/cancelled exclusion, quantity changes, cost correction, immutable order BOM snapshots, independent packaging read and anonymous denial');
} catch(error){console.error(error.message,error.code,error.where);process.exitCode=1;}
finally{await db.close();}
