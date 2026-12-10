import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
const db=new PGlite();
const sql=async str=>db.exec(str);
const q=async (query,args=[]) => (await db.query(query,args)).rows[0]?.v;
const member='22222222-2222-4222-8222-222222222222';
const v=async(path)=>readFile(new URL(path,import.meta.url),'utf8');
try{
 await sql(`create role anon;create role authenticated;create role service_role;
 create schema auth;create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table admin_members(user_id uuid primary key);insert into admin_members values('${member}');
 select set_config('request.jwt.claim.sub','${member}',false);
 create table components(id text primary key,sku text,name text,manufacturer text,specs jsonb,category text,active boolean,individually boolean,sale_price int,kit_price int,in_kits boolean);
 create table kit_definitions(assembly_id text, family text,defaults jsonb,builder_options jsonb,component_resolvers jsonb,builder_enabled boolean,base_price int);
 create table assemblies(id text, active boolean, name text,sku text);
 create table kit_permitted_components(assembly_id text,component_id text);
 create table inventory(component_id text primary key,quantity bigint);
 create table orders(id uuid primary key default gen_random_uuid(),request_id uuid unique,request_hash text,subtotal_pence bigint,delivery_pence bigint,total_pence bigint,
 customer jsonb,delivery jsonb,items jsonb,owner_user_id uuid,payment_status text default 'unpaid',reference text default 'AI-990122');
 create schema dominion79;
 create table dominion79.holds(order_id uuid primary key references orders,state text not null);
 create function dominion79.unavailable(text) returns bigint language sql stable as $$select count(*) from dominion79.holds where state='held'$$;
 create function dominion79.requirements(items jsonb) returns jsonb language sql immutable as $$
  select jsonb_object_agg(key,n) from (select v->>'productId' key,sum((v->>'quantity')::int) n from jsonb_array_elements(items) v group by 1) t
 $$;
 create function public.assert_store_accepting_orders() returns void language sql as $$select$$;
 create function public.overseer_delivery_options(bigint,jsonb) returns jsonb language sql as $$select '[{"id":"standard","price":399,"name":"UK Delivery","description":""}]'::jsonb$$;
 create function public.convergence92_prepare(p_order uuid,p_owner text,p_expiration bigint) returns jsonb language plpgsql as $$
 begin insert into dominion79.holds values(p_order,'held') on conflict do nothing;
 return jsonb_build_object('orderId',p_order,'expiration',p_expiration);
 end$$;
 insert into components values('cap','AI-CAP-S01','Fixture Capacitor','Fixture','{}','capacitors',true,true,303,100,true);
 insert into inventory values('cap',20);`);
 await sql(await v('./sql/122b.sql'));
 const rule={kind:'offer',state:'draft',priority:20,name:'Fixture tier',code:'FIXTURE',data:{products:['cap'],categories:[],exclude:[],maximumRedemptions:1,stacking:'exclusive',
  tiers:[{minimum:4,type:'percent',value:2000}]}};
 const save=(r,key=null,revision=0)=>q('select public.coronation122b_save_rule($1,$2,$3) v',[key,revision,JSON.stringify(r)]);
 const draft=await save(rule);
 assert.equal((await q('select public.coronation122b_admin_preview($1,$2,4) v',[draft.id,'cap'])).subtotalMinor,970);
 await save({...rule,state:'active'},draft.id,draft.revision);
 await sql('set role anon');
 await assert.rejects(q('select public.coronation122b_workspace() v'),/permission denied/);
 await assert.rejects(q("select public.coronation122b_quote('[]') v"),/permission denied/);
 await sql('reset role');
 const items=[{product:'component',sku:'AI-CAP-S01',quantity:4}];
 const quote=await q('select public.coronation122b_quote($1,$2) v',[JSON.stringify(items),'FIXTURE']);
 assert.equal(quote.subtotalMinor,970);assert.equal(quote.discountMinor,242);
 assert.equal(await q('select count(*) v from orders'),0,'quote has no write side effects');
 const order={requestId:crypto.randomUUID(),quoteId:quote.quoteId,deliveryMethod:'standard',expectedDeliveryPence:399,code:'FIXTURE',items};
 const submit=body=>q("select public.coronation122b_checkout($1,'guest:checkout',123) v",[JSON.stringify(body)]);
 await assert.rejects(submit({...order,expectedDeliveryPence:1}),/Delivery quote changed/);
 assert.equal(await q('select count(*) v from orders'),0);
 const paid=await submit(order);assert.equal(paid.totalPence,1369);
 assert.equal((await submit(order)).id,paid.id);
 assert.equal(await q('select count(*) v from orders'),1);
 assert.equal(await q('select discount_minor v from coronation122b.checkout_quotes'),242);
 await assert.rejects(submit({...order,requestId:crypto.randomUUID()}),/Code is unavailable/);
 await sql("update dominion79.holds set state='expired'");
 assert.equal(await q('select count(*) v from coronation122b.claims where released_at is not null'),1);
 await assert.rejects(submit(order),/reservation is closed/);
 const again=await submit({...order,requestId:crypto.randomUUID()});
 await sql("update dominion79.holds set state='consumed' where state='held'");
 assert.equal(await q('select count(*) v from coronation122b.claims where released_at is null'),1);
 assert.notEqual(again.id,paid.id);
 console.log('PASS integrated checkout SQL: authoritative quote, drift refusal, one quote/order/hold, idempotent retry, discount evidence, expiry restores code while paid usage remains counted.');
}catch(error){console.error(error.message,error.where||'');process.exitCode=1;}
finally{await db.close();}
