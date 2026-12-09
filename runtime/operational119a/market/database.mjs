import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
export const actor='10000000-0000-4000-8000-000000000001';
export async function database(){
const db=new PGlite();
await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema auth;create schema marketplace116;create schema marketplace116a;create schema ironclad69;create schema quartermaster79;
 create function auth.uid() returns uuid language sql stable as $$ select '${actor}'::uuid $$;
 create table public.admin_members(user_id uuid primary key);
 insert into public.admin_members values('${actor}');
 create table public.components(id text primary key,active boolean,individually boolean,product_content jsonb,name text,sku text,category text,manufacturer text,specs jsonb,description text);
 insert into public.components values('part',true,true,'{}','Fixture part','fixture-sku','Electronics','','{}','');
 create table public.assemblies(id text primary key,active boolean,kind text,name text,sku text,category text);
 create table public.assembly_bom(assembly_id text,component_id text,quantity int);
 create table public.orders(id uuid primary key default gen_random_uuid(),reference text default gen_random_uuid()::text,request_id uuid unique,request_hash text,
 sales_channel text,external_reference text,order_date date,internal_notes text,subtotal_pence bigint,delivery_pence bigint,total_pence bigint,currency text default 'GBP',
 customer jsonb,delivery jsonb,items jsonb,payment_status text,paid_at timestamptz,fulfillment_applied_at timestamptz,
 confirmation_email_status text,status_history jsonb,status text,refunded_pence bigint,dispatch_details jsonb,updated_at timestamptz,
 external_reference_key text generated always as(lower(external_reference)) stored,
 unique(sales_channel,external_reference_key));
 create table marketplace116.connection(env text,subject text,expires_at timestamptz);
 create table marketplace116.catalogue(listing text,sku text,alias text,target text,units int,issue text);
 insert into marketplace116.catalogue values('12345678','fixture-sku','alias','part',1,null);
 create table marketplace116.mapping(env text,subject text,listing text,sku text,target text,kind text,active boolean,variation_id text,revision int default 1,updated_at timestamptz,
  primary key(env,subject,listing,sku));
 create table marketplace116a.mapping_history(env text,actor uuid,prior jsonb,corrected jsonb);
 create table marketplace116a.variations(env text,subject text,listing text,variation_id text,sku text);
 create table marketplace116a.issues(env text,subject text,issue_key text,ref text,kind text,detail text,seen_at timestamptz default now(),
  closed_at timestamptz,closed_by uuid,resolution text,primary key(env,subject,issue_key));
 create table marketplace116a.capabilities(operation text primary key);
 insert into marketplace116a.capabilities values('Order retrieval'),('Financial retrieval');
 create table marketplace116.automation(operation text primary key,enabled boolean,minutes int,revision int,next_due timestamptz,last_success timestamptz,last_error text);
 insert into marketplace116.automation select op,op in('Order retrieval','Financial retrieval'),5,0,
  case when op in('Order retrieval','Financial retrieval') then now()+interval '5 minutes' end,now(),null
 from unnest(array['Order retrieval','Financial retrieval','Order import','Financial reconciliation','Listing stock','Dispatch']) op;
 insert into marketplace116.connection values('production','fixture-seller',now()+interval '1 year');
 create table marketplace116.link(env text,subject text,ref text,order_id uuid,evidence jsonb,primary key(env,subject,ref));
 create table marketplace116.activity(actor uuid,env text,action text,data jsonb);
 create table marketplace116a.alpha_context(transaction_id xid8,actor uuid,external_ref text,request_id uuid);
 create table marketplace116a.buyer_links(order_id uuid,identity_key text,primary key(order_id,identity_key));
 create table marketplace116a.privacy_events(identity_keys text[],matched_orders uuid[] default '{}',outcome text);
 create table quartermaster79.packing(order_id uuid,state text);
 create function ironclad69.clean(text,integer,integer) returns text language sql as $clean$ select left(btrim($1),$3) $clean$;
 create function marketplace116a.alpha_allowed(text,text,text,uuid,uuid) returns boolean language sql as $$ select false $$;
 create table public.fixture_finance(order_id uuid primary key,document jsonb,revision int not null default 1); create table public.fixture_finance_requests(id uuid primary key);
 create table public.fixture_stock(on_hand int);
 insert into public.fixture_stock values(18);
 create function public.apply_order_inventory(items jsonb) returns void language plpgsql as $func$
 begin update public.fixture_stock set on_hand=on_hand-(select sum((x->>'quantity')::int) from jsonb_array_elements(items)x)
  where on_hand>=(select sum((x->>'quantity')::int) from jsonb_array_elements(items)x);
  if not found then raise exception 'Insufficient stock';end if;end $func$;
 create function ironclad69.average_order_lines(jsonb,xid8,boolean) returns jsonb language sql as $$
 select '[{"line_index":0,"component_id":"part","quantity":2,"unit_micro":1330000}]'::jsonb $$;
 create function public.command63_finance_basis(public.orders) returns text language sql as $$ select repeat('a',64) $$;
 create function public.command63_financial_save(p_order uuid,expected bigint,basis text,request uuid,doc jsonb) returns jsonb language plpgsql as $func$
 begin if (doc->>'currency')<>'GBP' then raise exception 'Invalid financial evidence';end if;
 if (doc#>>'{discount,minor}')::bigint<0 then raise exception 'Financial amount outside supported range' using errcode='22023';end if;
 if exists(select 1 from public.fixture_finance_requests where id=request) then return '{"outcome":"committed","unchanged":true}';end if;
 if expected<>coalesce((select revision from public.fixture_finance where order_id=p_order),0) then return '{"outcome":"conflict"}';end if;
 insert into public.fixture_finance(order_id,document) values(p_order,doc) on conflict(order_id) do update set document=excluded.document,revision=fixture_finance.revision+1
  where fixture_finance.document is distinct from excluded.document;
 if not found then return '{"outcome":"committed","unchanged":true}';end if;
 insert into public.fixture_finance_requests values(request);
 return '{"outcome":"committed"}';end $func$;
`);
await db.exec(await readFile(new URL('./fixtures/admin.sql',import.meta.url),'utf8'));
for(const migration of ['manual.sql','commercial.sql','../migration.sql','../import-receipts.sql','retention.sql','../order-retention.sql'])
 await db.exec(await readFile(new URL('./fixtures/'+migration,import.meta.url),'utf8'));

 return db;
}
