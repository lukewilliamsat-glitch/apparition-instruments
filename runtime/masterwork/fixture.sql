-- Disposable PostgreSQL fixture only
do $$begin
 if not exists (select from pg_roles where rolname='anon') then create role anon; end if;
 if not exists (select from pg_roles where rolname='authenticated') then create role authenticated; end if;
end$$;
create function public.command63_finance_actor() returns uuid language sql as
$$select nullif(current_setting('fixture.member',true),'')::uuid$$;
create schema ironclad69;
create schema artificer120;
create schema dominion79;
create schema watchtower_b;
create schema marketplace116a;
create schema quartermaster79;
create table public.orders(id uuid primary key,reference text,payment_status text,status text,items jsonb,updated_at timestamptz,customer text);
create table public.components(id text primary key,name text);
create table watchtower_b.test_orders(order_id uuid);
create table marketplace116a.order_archive(order_id uuid);
create table quartermaster79.packing(order_id uuid,state text);
create table dominion79.active_units(unit_id uuid,order_id uuid);
create table dominion79.provenance(order_id uuid,measured_units uuid[]);
create table ironclad69.batches(id uuid,component_id text);
create table ironclad69.sets(id uuid,component_id text,tolerance_bp int,state text);
create table ironclad69.set_members(set_id uuid,unit_id uuid,active boolean);
create table ironclad69.measurements(id uuid primary key,batch_id uuid,quality text);
create table artificer120.set_evidence(id uuid,basis jsonb);
create table artificer120.sessions(id uuid,batch uuid,identity jsonb,tolerance numeric,criteria numeric,instrument text);
create table artificer120.current_reading(unit uuid,reading uuid);
create table artificer120.readings(id uuid,unit uuid,session uuid,entered text,unit_symbol text,canonical numeric,decision text,measured_at timestamptz);
