create schema marketplace116a;
alter table public.orders alter column id set default gen_random_uuid(),alter column reference set default 'AI-IMPORT',add request_id uuid unique,add request_hash text,add external_reference text,add external_reference_key text generated always as(lower(external_reference)) stored,add order_date date,add internal_notes text,add subtotal_pence bigint,add delivery_pence bigint,add customer jsonb,add delivery jsonb,add confirmation_email_status text,add dispatch_details jsonb;
create unique index external_order_key on public.orders(sales_channel,external_reference_key);
create table public.components(id text primary key,active boolean,individually boolean,product_content jsonb,name text,sku text,manufacturer text,specs jsonb,description text);
create table public.assemblies(id text primary key,active boolean,kind text,name text,sku text);
create table public.assembly_bom(assembly_id text,component_id text,quantity bigint);
create function marketplace116a.alpha_allowed(text,text,text,uuid,uuid) returns boolean language sql as $$select false$$;
insert into public.components values('fixture-cap',true,true,'{}','Fixture cap','FIXTURE','Fixture','{}','Synthetic');
