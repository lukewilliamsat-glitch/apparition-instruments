import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite(),a='00000000-0000-4000-8000-000000001161',po='00000000-0000-4000-8000-000000001162',
  line='00000000-0000-4000-8000-000000001163',supplier='00000000-0000-4000-8000-000000001164';
const rows=async(sql,args=[])=>(await db.query(sql,args)).rows;
const val=async(sql,args=[])=>(await rows(sql,args))[0]?.v;
try {
 await db.exec(`
  create role anon;create role authenticated;create role service_role;
  create schema auth;create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  create table public.admin_members(user_id uuid primary key);
  insert into public.admin_members values('${a}');
  create table public.orders(id uuid primary key);
  create table public.components(id text primary key,name text,sku text);
  create table public.inventory(component_id text primary key,quantity bigint,stock_unit text);
 `);
 const root=new URL('../../',import.meta.url);
 for(const file of ['supabase/migrations/20261117111659_ironclad_armoury_v1.sql','supabase/migrations/20261117115654_ironclad69a_procurement_v2.sql']){
  // Install the native schema and validators. Production functions unrelated
  // to this fixture keep their usual defer-until-invoked validation.
  const seed=await readFile(new URL(file,root),'utf8');
  await db.exec('set check_function_bodies=off;'+seed);
 }
 await db.exec(`
  set check_function_bodies=on;
  create table ironclad69.payment116(request_id uuid primary key,purchase_id uuid,actor uuid,
   invoice bigint,paid bigint,treatment text,evidence text,invoice_lines jsonb,invoice_charges jsonb,at timestamptz default now());
  alter table ironclad69.purchase_lines alter column supplier_unit_minor drop not null;
  insert into public.components values('fixture-cap','Synthetic 47nF','FIX-CAP'),('fixture-other','Other fixture','FIX-OTHER');
  insert into public.inventory values('fixture-cap',0,'item'),('fixture-other',0,'item');
  insert into ironclad69.tracking(component_id) values('fixture-cap'),('fixture-other');
  insert into ironclad69.suppliers(id,name,currency) values('${supplier}','Fixture supplier','GBP');
  insert into ironclad69.purchase_orders(id,supplier_id,reference,currency,state,method,charges,evidence,actor,purchase_date)
   values('${po}','${supplier}','FIX-PO','GBP','ordered','quantity','{"freight":315,"duty":334}','Fixture original invoice','${a}',current_date);
  insert into ironclad69.purchase_lines(id,po_id,seq,component_id,part_no,quantity,supplier_unit_minor,merchandise_minor,allocation_minor)
   values('${line}','${po}',1,'fixture-cap','',50,28,1408,649);
  create table ironclad69.order_average_cost(id uuid primary key,costs jsonb);
  insert into ironclad69.order_average_cost values(gen_random_uuid(),'{"costed":398457}');
  set request.jwt.claim.sub='${a}';
 `);
 await db.exec(await readFile(new URL('./procurement.sql',import.meta.url),'utf8'));
 let base={id:po,supplierId:supplier,reference:'FIX-PO',currency:'GBP',notes:'Reconciled invoice',date:new Date().toISOString().slice(0,10),evidence:'Fixture original',
   charges:{freight:315,duty:334,extra:0,credit:0,nonRecoverableTax:0},method:'quantity',reason:'Corrected supplier invoice',
   lines:[{lineId:line,componentId:'fixture-cap',quantity:50,gbpMinor:1408,unitMinor:28}]};
 const read=()=>val('select public.ironclad116a_purchase_read($1) v',[po]);
 const calls=(b,id=null,token=null)=>val('select public.ironclad116a_purchase_edit($1,$2,$3,$4) v',[po,id,JSON.stringify(b),token]);
 base.revision=(await read()).header.revision;
 const firstInput={...base,reference:'FIX-UPDATED',lines:[{...base.lines[0],componentId:'fixture-other',quantity:40}]};
 const key=randomUUID();const saved=await calls(firstInput,key);
 assert.equal((await read()).lines[0].component_id,'fixture-other');
 assert.equal((await read()).lines[0].id,line);
 assert.equal((await calls(firstInput,key)).replayed,true);
 assert.equal(await val('select count(*)::int v from ironclad69.movements'),0);
 await assert.rejects(calls({...firstInput,notes:'retry with different body'},key),/Request already used/);
 await assert.rejects(calls(base,randomUUID()),/Purchase changed/);
 await db.exec(`
  update ironclad69.purchase_orders set state='partial',revision=revision+1 where id='${po}';
  update ironclad69.purchase_lines set received=20 where id='${line}';
  insert into ironclad69.receipts(id,po_id,actor,reference,notes) values('00000000-0000-4000-8000-000000001165','${po}','${a}','TRANCHE-A','Fixture');
  insert into ironclad69.batches(component_id,origin,receipt_id,line_id,quantity,remaining,cost_minor,evidence)
   values('fixture-other','receipt','00000000-0000-4000-8000-000000001165','${line}',20,15,1028,'Fixture original invoice');
 `);
 base={...firstInput,revision:(await read()).header.revision,lines:[{...firstInput.lines[0],gbpMinor:1751}],
   payment:{paidMinor:2300,treatment:'credit',evidence:'Synthetic receipt credit'}};
 const badItem={...base,lines:[{...base.lines[0],componentId:'fixture-cap'}]};
 await assert.rejects(calls(badItem),/audited physical/);
 await assert.rejects(calls({...base,lines:[{...base.lines[0],quantity:19}]}),/audited physical/);
 let preview=await calls(base);
 assert.deepEqual([preview.previousTotalMinor,preview.invoiceMinor,preview.totalMinor,preview.receivedUnits,preview.remainingDeltaMinor,preview.consumedDeltaMinor],[2057,2400,2300,20,92,31]);
 await assert.rejects(calls(base,randomUUID()),/Review the financial impact again/);
 await db.exec('update ironclad69.batches set remaining=14;');
 await assert.rejects(calls(base,randomUUID(),preview.preview),/Review the financial impact again/);
 preview=await calls(base);
 const receipt=await calls(base,randomUUID(),preview.preview);
 assert.equal(receipt.requiresReconciliation,true);
 assert.equal(await val('select cost_minor v from ironclad69.batches'),1150);
 assert.equal(await val('select remaining v from ironclad69.batches'),14);
 assert.equal((await read()).lines[0].received,20);
 assert.equal((await read()).payment.paidMinor,2300);
 assert.equal((await read()).history[0].previous_header.reference,'FIX-UPDATED');
 assert.equal(await val('select count(*)::int v from ironclad69.movements'),0);
 assert.deepEqual(await val('select costs v from ironclad69.order_average_cost'),{costed:398457});
 await val("select public.ironclad116a_reconcile($1,'recorded','Internal accounting evidence') v",[receipt.correctionId]);
 await assert.rejects(val("select public.ironclad116a_reconcile($1,'reviewed','Different accounting evidence') v",[receipt.correctionId]),/already has/);
 await db.exec('set role anon');
 await assert.rejects(read(),/permission denied/);
 await db.exec("reset role;set request.jwt.claim.sub='00000000-0000-4000-8000-000000000999'");
 await assert.rejects(read(),/Admin membership/);
 console.log('IRONCLAD correction fixtures passed: unchanged receipt/stock/sale evidence, stable identity, stale preview rejection, payment evidence and reconciliation.');
} finally {await db.close();}
