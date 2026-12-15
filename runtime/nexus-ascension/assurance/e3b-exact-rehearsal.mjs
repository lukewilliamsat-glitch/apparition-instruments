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
 await q(read('../e3/staging-save-original.sql'));
 await q("revoke all on function public.command63_financial_save(uuid,bigint,text,uuid,jsonb) from public,anon,authenticated,service_role;grant execute on function public.command63_financial_save(uuid,bigint,text,uuid,jsonb) to authenticated;");
 await q("set request.jwt.claim.sub='11000000-1111-4111-8111-111111111111'");
 const seed=read(b+'seed.sql').split('insert into quartermaster79.historical_packaging')[0].replace('insert into public.orders\n','insert into public.orders(id,reference,items,currency,subtotal_pence,delivery_pence,total_pence,sales_channel,payment_status,refunded_pence,latest_refund_at,paid_at,stripe_payment_intent_id,order_date,created_at,updated_at)\n').replace('generate_series(1,260)','generate_series(1,22)').replace('EXAMPLE',read(b+'example.json'));
 await q(seed);await q("delete from public.order_financial_records where order_id not in(select id from public.orders order by id limit 3)");
 const fingerprint=async()=> (await q("select (select md5(string_agg(to_jsonb(o)::text,',' order by id)) from public.orders o) orders,(select md5(string_agg(to_jsonb(f)::text,',' order by order_id)) from public.order_financial_records f) finance,md5(pg_get_functiondef('public.command63_financial_save(uuid,bigint,text,uuid,jsonb)'::regprocedure)) save,md5(pg_get_functiondef('public.ironclad69_cost_read(uuid)'::regprocedure)) cost,(select count(*)::int from public.orders) n,(select count(*)::int from public.order_financial_records) f")).rows[0];
 const baseline=await fingerprint();assert.equal(baseline.n,22);assert.equal(baseline.f,3);assert.equal(baseline.save,'e7226e9772be861465e0cd7f9b377f59');

 // Only target identity and synthetic migration ledger are adapted. The original hosted
 // file is byte-pinned and left untouched. Never use this harness with real data.
 await q("create schema supabase_migrations;create table supabase_migrations.schema_migrations(version text primary key,name text);insert into supabase_migrations.schema_migrations select i::text,'synthetic' from generate_series(1,65)i");
 const ledger=(await q("select md5(string_agg(version||':'||coalesce(name,''),',' order by version)) hash from supabase_migrations.schema_migrations")).rows[0].hash;
 const original=read('../e3b/hosted-rollback-review.sql');
 const postOriginal=read('../e3b/postcheck.sql');
 const adapt=s=>s.replaceAll("current_database()<>'postgres'","current_database()<>'nexus_fixture'").replaceAll('9ce05cce45ad55d9765a5419ca13332c',ledger);
 assert.equal(original.match(/current_database\(\)<>'postgres'/g).length,2);
 assert.equal(original.match(/9ce05cce45ad55d9765a5419ca13332c/g).length,1);
 assert.equal(postOriginal.match(/9ce05cce45ad55d9765a5419ca13332c/g).length,1);
 const script=adapt(original), post=adapt(postOriginal);
 // Confirm no business data writes and the intended authorization gate is fail-closed.
 await q("reset request.jwt.claim.sub");
 await assert.rejects(q(script),/Separate reviewed rehearsal authorization required/);
 await q('rollback');
 await q("set nexus.e3b.authorized='staging-rollback-only'");
 await q("update supabase_migrations.schema_migrations set name='drift' where version='1'");
 await assert.rejects(q(script),/Staging migration baseline drift/);
 await q('rollback');
 await q("update supabase_migrations.schema_migrations set name='synthetic' where version='1'");
 const result=await q(script);
 assert.ok(result.some(x=>x.rows?.some(r=>r.result?.startsWith('E3B DDL and private ACL rehearsal passed'))));
 assert.deepEqual(await fingerprint(),baseline);
 const p=(await q(post)).rows[0];
 assert.deepEqual(p,{migration_baseline_restored:true,save_restored:true,cost_reader_restored:true,new_schemas_absent:true,nexus_absent:true,evidence_absent:true,guard_absent:true,orders:'22',finance:'3'});
 console.log('ASSURANCE III: missing authorization and ledger drift denied; exact E3B SQL body with only fixture target/ledger adaptation and separate postcheck passed; 22 orders/3 records and original functions restored.');
}finally{await db.end();}
