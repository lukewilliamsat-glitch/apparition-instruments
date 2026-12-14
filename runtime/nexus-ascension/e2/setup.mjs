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
 await q(read(e+'compatibility-review.sql'));await q(read(e+'test.sql'));
 // Test removal of exactly the introduced objects, and restoration of the original staging cost reader.
 await q(read('./rollback-review.sql'));
 const pre=await q("select md5(pg_get_functiondef('public.ironclad69_cost_read(uuid)'::regprocedure)) hash,to_regclass('ironclad69.order_average_cost') absent");
 assert.equal(pre.rows[0].hash,'b2a227f3633e202843d3363b9d3fb3e8');assert.equal(pre.rows[0].absent,null);
 await q(read(e+'compatibility-review.sql'));await q(audit);
 for(const file of readdirSync(new URL(b+'fixture/',import.meta.url)).sort()){
  if(['average_order_lines.sql','constituent_projection.sql'].includes(file))continue;
  await q(read(b+'fixture/'+file).trim()+';');
 }
 await q(read(b+'eligibility.sql'));await q(read(b+'candidate.sql'));await q(read('../conflicts.sql'));
 const seed=read(b+'seed.sql').replace('insert into public.orders\n','insert into public.orders(id,reference,items,currency,subtotal_pence,delivery_pence,total_pence,sales_channel,payment_status,refunded_pence,latest_refund_at,paid_at,stripe_payment_intent_id,order_date,created_at,updated_at)\n')
 .replace("insert into quartermaster79.historical_packaging select order_id,10,'estimated',null", "insert into quartermaster79.historical_packaging(order_id,materials,packaging_minor,cost_state,stock_treatment,postage_minor,evidence,actor) select order_id,'[]'::jsonb,10,'estimated','accounted',null,'Synthetic packaging evidence',auth.uid()")
 .replace('EXAMPLE',read(b+'example.json'));
 await q(seed);
 await q(`create role authenticator login noinherit password 'fixture_gateway_only';grant anon,authenticated to authenticator;
 revoke all on public.orders,public.order_financial_records from public,anon,authenticated;
 grant usage on schema public to anon,authenticated;`);
 console.log('E2 exact E1 delta, rollback/reinstall, exact B1/eligibility/PT409 installed on synthetic staging-shaped bases; 260 orders seeded');
}finally{await db.end();}
