import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const actor='10000000-0000-4000-8000-000000000116';
const db=new PGlite();
await db.exec(`
 create role anon; create role authenticated; create role service_role;
 create table public.admin_members(user_id uuid primary key);
 insert into public.admin_members values('${actor}');
 create table public.components(id text primary key, sku text unique, active boolean default true, individually boolean default true, stock integer default 30,category text default 'capacitors',name text default 'Synthetic component',reserved integer default 0);
 create table public.assemblies(id text primary key, active boolean, kind text,name text,sku text);
 create table public.orders(id uuid default gen_random_uuid() primary key, reference text default 'FIXTURE', sales_channel text,
  external_reference text, external_reference_key text generated always as (lower(external_reference)) stored unique,
  delivery jsonb, order_date date default now(), payment_status text default 'paid',status text default 'pending',
  total_pence bigint default 0,subtotal_pence bigint default 0,delivery_pence bigint default 0,refunded_pence bigint default 0);
 insert into public.components(id,sku) select x,'old-'||x from unnest(array['AI-Pot-SS-AlphaMini-A500K','bleed-prs','bleed-cap','bleed-duncan','bleed-premium','cde-022','cde-715p-600','cde-047'])x;
 update public.components set individually=false where id='AI-Pot-SS-AlphaMini-A500K';
 create schema vault;
 create table vault.decrypted_secrets(id uuid default gen_random_uuid(),decrypted_secret text,name text);
 create function vault.create_secret(s text, n text, d text) returns uuid language sql as $$insert into vault.decrypted_secrets(decrypted_secret) values(s) returning id$$;
 create function vault.update_secret(i uuid,s text) returns void language sql as $$update vault.decrypted_secrets set decrypted_secret=s where id=i$$;
 create schema ironclad69;
 create table ironclad69.purchase_orders(id uuid primary key);
 create table ironclad69.purchase_lines(supplier_unit_minor bigint not null, effective_total bigint);
 create function ironclad69.actor() returns uuid language sql as $$select '${actor}'::uuid$$;
 create function ironclad69.integer(x jsonb,min bigint,max bigint) returns bigint language plpgsql as $$
 begin if x is null or jsonb_typeof(x)<>'number' or (x::text)::bigint not between min and max then raise exception 'Invalid integer';end if; return (x::text)::bigint;end$$;
 create function ironclad69.clean(x text,min int,max int) returns text language sql as $$select left(x,max)$$;
 create function public.ironclad69_write(p_id uuid,p_action text,p_body jsonb) returns jsonb language plpgsql as $$
 declare price bigint; x jsonb; currency_code text:=p_body->>'currency';
 begin
  if exists(select id from ironclad69.purchase_orders where id=p_id) then return jsonb_build_object('id',p_id);end if;
  insert into ironclad69.purchase_orders values(p_id);
  for x in select value from jsonb_array_elements(p_body->'lines') loop
    price:=ironclad69.integer(x->'unitMinor',0,100000000);
    price:=ironclad69.integer(x->'unitMinor',0,100000000);
    insert into ironclad69.purchase_lines values(price,(x->>'gbpMinor')::bigint+(p_body#>>'{charges,extra}')::bigint-(p_body#>>'{charges,credit}')::bigint);
  end loop;
  return jsonb_build_object('id',p_id);
 end$$;
 create function public.create_external_order(p_request jsonb) returns jsonb language plpgsql as $$
 declare oid uuid; line jsonb; component public.components%rowtype;
   product_id text; channel text:=p_request->>'channel';external_ref text:=p_request->>'externalReference';
   actor uuid:=nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;request_uuid uuid:=(p_request->>'requestId')::uuid;
 begin
  if nullif(current_setting('request.jwt.claim.sub',true),'')::uuid is distinct from '${actor}'::uuid then raise exception 'Actor not set';end if;
  for line in select value from jsonb_array_elements(p_request->'items') loop
   product_id:=line->>'productId';
   select * into component from public.components where id=product_id and active and individually for share;
   if not found then raise exception 'Not eligible';end if;
   update public.components set stock=stock-(line->>'quantity')::int where id=product_id and stock-reserved>=(line->>'quantity')::int;
   if not found then raise exception 'Not eligible';end if;
  end loop;
  insert into public.orders(sales_channel,external_reference) values(p_request->>'channel',p_request->>'externalReference') returning id into oid;
  return jsonb_build_object('id',oid,'reference','FIXTURE','duplicate',false);
 end$$;
 create table public.finance_fixture(id uuid primary key, book jsonb);
 create function public.command63_financial_read(i uuid) returns jsonb language sql as $$select book from public.finance_fixture where id=i$$;
 create function public.command63_financial_save(i uuid,r bigint,b text,x uuid,d jsonb) returns jsonb language sql as $$
  update public.finance_fixture set book=jsonb_build_object('revision',r+1,'document',d) where id=i returning jsonb_build_object('outcome','committed','revision',r+1)$$;
`);
await db.exec(await readFile(new URL('../marketplace116/migration.sql',import.meta.url),'utf8'));
const rows=async(sql,args)=>(await db.query(sql,args)).rows;
const rpc=async(action,data={},env='production')=>(await rows('select public.marketplace116_server($1,$2,$3,$4) as result',[actor,env,action,JSON.stringify(data)]))[0].result;
await db.exec(await readFile(new URL('./marketplace.sql',import.meta.url),'utf8'));
const query=async(sql,params=[]) => (await rows(sql,params))[0]?.result;
const admin=(action,data={},env='production')=>query('select public.marketplace116a_admin($1,$2,$3,$4) result',[actor,env,action,JSON.stringify(data)]);
const job=(id,action,code=null)=>query('select public.marketplace116a_job($1,$2,$3) result',[id,action,code]);
const tick=()=>query('select marketplace116a.claim_due(now()) result');
let view=await admin('overview');
assert.equal(view.automation.length,6);
assert.equal(view.automation.every(x=>!x.enabled&&!x.canEnable),true);
assert.equal(view.mappingNames['cde-047'].name,'Synthetic component');
assert.equal(await tick(),null);
const setting={operation:'Order retrieval',minutes:10,enabled:false,revision:1};
assert.equal((await admin('settings',setting)).minutes,10);
assert.equal((await admin('overview')).automation.find(x=>x.operation===setting.operation).minutes,10);
await assert.rejects(admin('settings',setting),/Setting changed/);
await assert.rejects(admin('settings',{...setting,revision:2,enabled:true}),/provider capability/);
await assert.rejects(admin('settings',{...setting,revision:2},'sandbox'),/read-only/);
const seller={subject:'seller-fixture',seller:'fixture',refresh:'token',expiresAt:'2099-01-01T00:00:00Z'};
await rpc('bind',seller);
await admin('issueUpsert',{rows:[{key:'order:demo',ref:'demo',kind:'mapping',detail:'Fixture needs review'}]});
assert.equal((await admin('overview')).issueCount,1);
assert.equal(await admin('dismiss',{key:'order:demo',reason:'Verified fixture resolution'}),true);
assert.equal((await admin('overview')).issueCount,0);
const chosen=await admin('products',{q:'synthetic',kind:'component'});
assert.equal(chosen.some(x=>x.name==='Synthetic component'),true);
const mapping={listing:'990000001',sku:'fixture',kind:'component',target:'cde-047',active:true,revision:0,variationId:'fixture-id'};
await assert.rejects(admin('mapping',mapping),/genuine provider evidence/);
await admin('variations',{rows:[{listing:mapping.listing,sku:mapping.sku,variationId:mapping.variationId}]});
assert.equal((await admin('mapping',mapping)).revision,1);
await assert.rejects(admin('mapping',{...mapping,revision:1,variationId:''}),/Retain the verified variation/);
assert.equal((await rows('select count(*) as result from marketplace116a.mapping_history'))[0].result,1);
const mini='AI-Pot-SS-AlphaMini-A500K';
const order={channel:'EBAY',externalReference:'FIX-MINI',requestId:randomUUID(),items:[{productId:mini,quantity:1}]};
const payload={subject:seller.subject,order,evidence:[{listing:'128091459184',sku:'AI-POT-ALPHA-A500K-MINI-S01',qty:1,mapping:{id:mini}}],
  delivery:{},buyerKeys:['b'.repeat(64)]};
await assert.rejects(rpc('import',payload),/Not eligible/);
await assert.rejects(admin('import',{...payload,evidence:[]}),/Verified Alpha/);
await db.exec("update public.components set reserved=30 where id='AI-Pot-SS-AlphaMini-A500K'");
await assert.rejects(admin('import',payload),/Not eligible/);
await db.exec("update public.components set reserved=29 where id='AI-Pot-SS-AlphaMini-A500K'");
const imported=await admin('import',payload);
assert.equal(imported.duplicate,false);
assert.equal((await admin('import',payload)).duplicate,true);
assert.deepEqual((await rows("select stock,individually from public.components where id='AI-Pot-SS-AlphaMini-A500K'"))[0],{stock:29,individually:false});
assert.equal((await admin('locals',{q:'fix-mini'})).total,1);
await db.exec("insert into public.orders(sales_channel,external_reference) select 'EBAY','FIX-PAGE-'||n from generate_series(1,74)n");
const first=await admin('locals',{q:'FIX-PAGE'}),second=await admin('locals',{q:'FIX-PAGE',offset:first.next});
assert.equal(first.rows.length,60);assert.equal(second.rows.length,14);assert.equal(new Set([...first.rows,...second.rows].map(x=>x.id)).size,74);
assert.equal(await query('select public.marketplace116a_privacy_event($1,$2) result',['c'.repeat(64),['b'.repeat(64)]]),true);
assert.equal(await query('select public.marketplace116a_privacy_event($1,$2) result',['c'.repeat(64),['b'.repeat(64)]]),false);
assert.deepEqual(await query("select matched_orders result from marketplace116a.privacy_events"),[imported.id]);
await db.query("insert into marketplace116a.capabilities values('Order retrieval',$1,now(),'Synthetic verified capability')",[actor]);
const enabled=await admin('settings',{...setting,revision:2,enabled:true});
assert.equal(enabled.enabled,true);assert.equal(await tick(),null);
await db.exec("update marketplace116.automation set next_due=now()-interval '1 minute' where operation='Order retrieval'");
const run1=await tick();assert.ok(run1);assert.equal(await tick(),null);
assert.equal((await job(run1,'begin')).actor,actor);assert.equal(await job(run1,'begin'),null);
assert.equal(await job(run1,'finish','Provider rate limited'),true);
view=await admin('overview');
assert.equal(view.automation.find(x=>x.operation==='Order retrieval').last_error,'Provider rate limited');
await db.exec("update marketplace116.automation set next_due=now()-interval '1 minute' where operation='Order retrieval'");
const run2=await tick();assert.ok(run2);
await admin('settings',{...setting,revision:3,enabled:false});
assert.equal(await job(run2,'begin'),null);assert.equal(await tick(),null);
assert.equal(await query('select status result from marketplace116a.jobs where id=$1',[run2]),'cancelled');
await db.exec('set role anon');
await assert.rejects(admin('overview'),/permission denied/);
await assert.rejects(job(run2,'begin'),/permission denied/);
await db.close();
console.log('Marketplace SQL fixtures passed: paging, mapping versions, SKU and protected stock, durable exceptions, private deletion intake and scheduler leases.');
