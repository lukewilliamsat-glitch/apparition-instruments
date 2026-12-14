import pg from 'pg';import assert from 'node:assert/strict';import {readFileSync,readdirSync} from 'node:fs';
assert.equal(process.env.PGDATABASE,'nexus_fixture');assert.equal(process.env.PGHOST,'127.0.0.1');
const db=new pg.Client();await db.connect();const q=s=>db.query(s);
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const e='../e1/',b='../../nexus-b1/';
try{
 await q(read(e+'fixture.sql'));
 // Retain the staged base tables and exact acquisition functions; add only the unrelated B1 fixture dependencies.
 const omit=/^(create role |create schema (auth|ironclad69|quartermaster79|marketplace116|marketplace116a|watchtower_b);|create function auth.uid|create table (public.orders|watchtower_b.test_orders|marketplace116.link|marketplace116a.buyer_links|marketplace116a.order_archive|quartermaster79.historical_packaging|ironclad69.batches|ironclad69.order_average_cost|ironclad69.pool_before_change|ironclad69.samples)\(|create function ironclad69.weighted_pool)/;
 const base=read(b+'fixture.sql').split('-- Scalar fixture shim')[0];
 const audit=base.split('\n').find(l=>l.startsWith('create table watchtower_b.test_order_audit'));
 let skip=false;const kept=[];
 for(const l of base.split('\n')){
  if(skip){if(l.includes('end$$;'))skip=false;continue;}
  if(l.startsWith('create function public.ironclad69_cost_read')){skip=true;continue;}
  if(omit.test(l)||l===audit||l.startsWith('alter table quartermaster79.historical_packaging'))continue;
  kept.push(l);
 }
 await q(kept.join('\n'));
 await q(`create or replace function auth.uid() returns uuid language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub',nullif(current_setting('request.jwt.claim.sub',true),''))::uuid $$;`);

 for(const file of readdirSync(new URL(b+'fixture/',import.meta.url)).sort()){
  if(['average_order_lines.sql','constituent_projection.sql','check_recorded_costs.sql','ial_evidence.sql','ial_save.sql','z_permissions.sql'].includes(file))continue;
  await q(read(b+'fixture/'+file).trim()+';');
 }
 await q(read('./staging-save-original.sql'));
 await q("revoke all on function public.command63_financial_save(uuid,bigint,text,uuid,jsonb) from public,anon,authenticated,service_role;grant execute on function public.command63_financial_save(uuid,bigint,text,uuid,jsonb) to authenticated;");
 await q("set request.jwt.claim.sub='11000000-1111-4111-8111-111111111111'");
 const seed=read(b+'seed.sql').split('insert into quartermaster79.historical_packaging')[0].replace('insert into public.orders\n','insert into public.orders(id,reference,items,currency,subtotal_pence,delivery_pence,total_pence,sales_channel,payment_status,refunded_pence,latest_refund_at,paid_at,stripe_payment_intent_id,order_date,created_at,updated_at)\n').replace('generate_series(1,260)','generate_series(1,22)').replace('EXAMPLE',read(b+'example.json'));
 await q(seed);await q("delete from public.order_financial_records where order_id not in(select id from public.orders order by id limit 3)");
 const fingerprint=async()=> (await q("select (select md5(string_agg(to_jsonb(o)::text,',' order by id)) from public.orders o) orders,(select md5(string_agg(to_jsonb(f)::text,',' order by order_id)) from public.order_financial_records f) finance,md5(pg_get_functiondef('public.command63_financial_save(uuid,bigint,text,uuid,jsonb)'::regprocedure)) save,md5(pg_get_functiondef('public.ironclad69_cost_read(uuid)'::regprocedure)) cost,(select count(*)::int from public.orders) n,(select count(*)::int from public.order_financial_records) f")).rows[0];
 const baseline=await fingerprint();assert.equal(baseline.n,22);assert.equal(baseline.f,3);assert.equal(baseline.save,'e7226e9772be861465e0cd7f9b377f59');
 const unwrap=s=>{const a=s.trim();const i=a.search(/^begin;\s*$/mi);if(i<0||!/^commit;$/mi.test(a)||!a.endsWith('commit;'))throw Error('transaction boundary mismatch');return a.slice(i+6,-7)};
 const parts=[unwrap(read(e+'compatibility-review.sql')),read('./additional-dependencies.sql'),unwrap(read(b+'eligibility.sql')),unwrap(read(b+'candidate.sql')),unwrap(read('../conflicts.sql'))];
 await q('begin;set local lock_timeout=\'2s\';set local statement_timeout=\'20s\';');
 try{
  for(const part of parts)await q(part);
  const inside=await fingerprint();assert.equal(inside.orders,baseline.orders);assert.equal(inside.finance,baseline.finance);assert.notEqual(inside.save,baseline.save);
  const result=await q("select public.command63_financial_nexus(array[(select id from orders order by id limit 1)]) as result");
  assert.equal(result.rows[0].result.records[0].kind,'partial'); // Unknown packing remains unknown on original synthetic staging record.
  assert.equal(result.rows[0].result.records[0].calculation.partialMinor,155);
  assert.equal((await q("select public.watchtower_b_test_orders('list') v")).rows[0].v.length,0);
  assert.equal((await q("select has_function_privilege('anon','public.command63_financial_nexus(uuid[],date,date,text,date,uuid)','execute') v")).rows[0].v,false);
  assert.equal((await q("select has_function_privilege('authenticated','public.command63_financial_nexus(uuid[],date,date,text,date,uuid)','execute') v")).rows[0].v,true);
  assert.ok((await q("select pg_get_functiondef('public.command63_financial_save(uuid,bigint,text,uuid,jsonb)'::regprocedure) def")).rows[0].def.includes("PT409"));
  console.log('E3 full candidate transaction: exact prior save replacement, new evidence dependencies, financial read, unknown cost preserved, permissions and unchanged row hashes passed');
 }finally{await q('rollback');}
 assert.deepEqual(await fingerprint(),baseline);
 const absent=await q("select to_regclass('watchtower_b.test_order_audit') a,to_regclass('ironclad69.order_average_cost') b,to_regprocedure('public.command63_financial_nexus(uuid[],date,date,text,date,uuid)') c,to_regprocedure('public.command63_financial_evidence(uuid)') d,to_regprocedure('eclipse_finance.check_recorded_costs(uuid,jsonb)') e");
 assert.deepEqual(absent.rows[0],{a:null,b:null,c:null,d:null,e:null});
 console.log('E3 rollback: all introduced objects absent, exact original cost/save definitions and 22 order/3 finance row fingerprints restored');
}finally{await db.end();}
