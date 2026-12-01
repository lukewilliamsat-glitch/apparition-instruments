import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

const actor='10000000-0000-4000-8000-000000000116';
const db=new PGlite();
await db.exec(`
 create role anon; create role authenticated; create role service_role;
 create table public.admin_members(user_id uuid primary key);
 insert into public.admin_members values('${actor}');
 create table public.components(id text primary key, sku text unique, active boolean default true, individually boolean default true, stock integer default 30);
 create table public.assemblies(id text primary key, active boolean, kind text);
 create table public.orders(id uuid default gen_random_uuid() primary key, reference text default 'FIXTURE', sales_channel text,
  external_reference text, external_reference_key text generated always as (lower(external_reference)) stored unique,
  delivery jsonb, order_date date default now(), payment_status text default 'paid',status text default 'pending',
  total_pence bigint default 0,subtotal_pence bigint default 0,delivery_pence bigint default 0,refunded_pence bigint default 0);
 insert into public.components(id,sku) select x,'old-'||x from unnest(array['AI-Pot-SS-AlphaMini-A500K','bleed-prs','bleed-cap','bleed-duncan','bleed-premium','cde-022','cde-715p-600','cde-047'])x;
 update public.components set individually=false where id='AI-Pot-SS-AlphaMini-A500K';
 create schema vault;
 create table vault.decrypted_secrets(id uuid default gen_random_uuid(),decrypted_secret text);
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
 create function public.create_external_order(p jsonb) returns jsonb language plpgsql as $$
 declare oid uuid; line jsonb;
 begin
  if nullif(current_setting('request.jwt.claim.sub',true),'')::uuid is distinct from '${actor}'::uuid then raise exception 'Actor not set';end if;
  for line in select value from jsonb_array_elements(p->'items') loop
   update public.components set stock=stock-(line->>'quantity')::int where id=line->>'productId' and individually and stock>=(line->>'quantity')::int;
   if not found then raise exception 'Not eligible';end if;
  end loop;
  insert into public.orders(sales_channel,external_reference) values(p->>'channel',p->>'externalReference') returning id into oid;
  return jsonb_build_object('id',oid,'reference','FIXTURE','duplicate',false);
 end$$;
 create table public.finance_fixture(id uuid primary key, book jsonb);
 create function public.command63_financial_read(i uuid) returns jsonb language sql as $$select book from public.finance_fixture where id=i$$;
 create function public.command63_financial_save(i uuid,r bigint,b text,x uuid,d jsonb) returns jsonb language sql as $$
  update public.finance_fixture set book=jsonb_build_object('revision',r+1,'document',d) where id=i returning jsonb_build_object('outcome','committed','revision',r+1)$$;
`);
await db.exec(await readFile(new URL('./migration.sql',import.meta.url),'utf8'));
const rows=async(sql,args)=>(await db.query(sql,args)).rows;
const rpc=async(action,data={},env='production')=>(await rows('select public.marketplace116_server($1,$2,$3,$4) as result',[actor,env,action,JSON.stringify(data)]))[0].result;
const overview=await rpc('overview');
assert.equal(overview.catalogue.length,10);
assert.equal(new Set(overview.catalogue.map(x=>x.sku)).size,9);
assert.equal(overview.catalogue.filter(x=>x.sku==='AI-CAP-CDE-225P-473J-S01').every(x=>x.target==='cde-047'),true);
assert.equal(overview.catalogue.find(x=>x.units===2).target,'cde-047');
assert.equal(overview.automation.every(x=>x.enabled===false),true);
assert.equal((await rows("select * from public.components where id='AI-Pot-SS-AlphaMini-A500K'"))[0].individually,false);
await assert.rejects(db.exec("set role anon; select public.marketplace116_server(null,'production','overview','{}');"),/permission denied/);
await db.exec('reset role');
await assert.rejects(db.query("select public.marketplace116_server(gen_random_uuid(), 'production','overview','{}')"),/Admin required/);
assert.equal(await rpc('consentStart',{hash:'dummy-consent'}),true);
assert.equal(await rpc('consentTake',{hash:'dummy-consent'}),true);
assert.equal(await rpc('consentTake',{hash:'dummy-consent'}),false);
const seller={subject:'fixture-seller',seller:'fixture',refresh:'synthetic-token',expiresAt:'2099-01-01T00:00:00Z'};
assert.equal(await rpc('bind',seller),true);
assert.equal(await rpc('token'),'synthetic-token');
await assert.rejects(rpc('bind',{...seller,subject:'someone-else'}),/Seller identity changed/);
assert.equal(await rpc('syncStart'),true);
assert.equal(await rpc('syncStart'),false);
assert.equal(await rpc('syncEnd',{ok:true,through:'2026-12-02T03:04:05Z'}),true);
assert.equal(await rpc('syncStart'),true);
const order={externalReference:'02-00001-00002',channel:'EBAY',items:[{quantity:3,productId:'cde-047'}]};
const request={subject:seller.subject,order,delivery:{recipient:'Local fixture'},evidence:[]};
await assert.rejects(rpc('import',request,'sandbox'),/Verified production seller/);
const adopted=await rpc('import',request);
assert.equal(adopted.duplicate,false);
assert.deepEqual(await rpc('import',request),{...adopted,duplicate:true});
assert.equal((await rows("select stock from public.components where id='cde-047'"))[0].stock,27);
assert.equal((await rpc('locals',{refs:[order.externalReference]}))[0].id,adopted.id);
const dispatch=fulfilled=>rpc('dispatchObserved',{ref:order.externalReference,fulfilled});
assert.equal(await dispatch(false),false);
assert.equal(await dispatch(true),true);
assert.equal(await dispatch(true),false);
assert.equal((await rpc('overview')).notifications.length,1);
assert.equal(await rpc('defer',{ids:[adopted.id]}),true);
assert.equal((await rpc('overview')).notifications[0].status,'deferred');
assert.equal(await rpc('financialStage',{rows:[{id:'synthetic-1',ref:order.externalReference,type:'Ad fee',amount:24}]}),true);
assert.equal((await rpc('financeRecord',{id:adopted.id})).evidence[0].amount,24);
await db.query("insert into public.orders(sales_channel,external_reference) values('EBAY', 'old-local-ref')");
assert.equal((await rpc('import',{...request,legacy:'old-local-ref',order:{...order,externalReference:'modern-ref'}})).duplicate,true);
assert.equal((await rows("select stock from public.components where id='cde-047'"))[0].stock,27);
const purchase='20000000-0000-4000-8000-000000000116',body={currency:'USD',lines:[{quantity:50,gbpMinor:2005,unitMinor:null}],charges:{extra:0,credit:0}};
const pay={paidMinor:1962,treatment:'exchange',evidence:'Synthetic bank-payment fixture'};
const buy=(info=pay)=>rows("select public.ironclad116_purchase($1,'purchase',$2,$3)",[purchase,JSON.stringify(body),JSON.stringify(info)]);
await buy();
await buy();
await assert.rejects(buy({...pay,paidMinor:1963}),/Payment request changed/);
assert.deepEqual((await rows('select invoice, paid from ironclad69.payment116'))[0],{invoice:2005,paid:1962});
assert.deepEqual((await rows('select * from ironclad69.purchase_lines'))[0],{supplier_unit_minor:null,effective_total:1962});
console.log('Isolated PostgreSQL contract checks passed. No production records written.');
await db.close();
