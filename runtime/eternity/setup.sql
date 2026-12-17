-- Disposable staging fixtures extending the previously verified receipt, finance and fulfilment contracts.
alter table public.components add column category text,add column manufacturer text;
alter table public.inventory add column stock_unit text default 'item';
alter table ironclad69.tracking add column low bigint,add column target bigint;
alter table ironclad69.purchase_orders add column supplier_id uuid;
alter table ironclad69.measurements add column id uuid default gen_random_uuid(),add column quality text;
alter table ironclad69.sets add column component_id text,add column state text;
alter table ironclad69.opening_evidence add column total_minor bigint,add column effective_date date,add column evidence text;
create table ironclad69.set_members(set_id uuid,unit_id uuid,active boolean);
create table ironclad69.supplier_parts(supplier_id uuid,component_id text);
create table dominion79.holds(order_id uuid,state text);
create table dominion79.hold_lines(order_id uuid,component_id text,quantity bigint,picked_units uuid[]);
create table dominion79.active_units(unit_id uuid,order_id uuid);
create table dominion79.provenance(order_id uuid,component_id text,quantity bigint);
create or replace function dominion79.unavailable(text) returns bigint language sql as $$select case when $1='eternity-fixture' then 3 else 0 end::bigint$$;
