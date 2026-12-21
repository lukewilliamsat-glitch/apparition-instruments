-- Empty CI database only.
do $$begin
 if not exists(select from pg_roles where rolname='anon') then create role anon; end if;
 if not exists(select from pg_roles where rolname='authenticated') then create role authenticated; end if;
end$$;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.user_id',true),'')::uuid$$;
create table public.admin_members(user_id uuid);
create table public.components(id text primary key,sku text,name text,active boolean);
create table public.inventory(component_id text primary key references public.components,quantity int,stock_unit text);
create table public.assemblies(id text,name text);
create table public.assembly_bom(assembly_id text,component_id text);
create table public.kit_permitted_components(assembly_id text,component_id text);
create table public.kit_definitions(assembly_id text,defaults jsonb,component_resolvers jsonb);
create table public.orders(id uuid,reference text,items jsonb);
create table public.forge_measurements(id uuid,project_id uuid,component_id text);
create schema specimen115b;
create table specimen115b.specimen(id text,name text);
create table specimen115b.association(component_id text references public.components,specimen_id text);
create schema coronation122b;
create table coronation122b.rules(id uuid,name text,data jsonb,state text);
create schema marketplace116;
create table marketplace116.catalogue(listing text,sku text,target text);
create schema ironclad69;
create table ironclad69.foundry_recipes(output_id text,version int,capacitor text,resistor text);
create table ironclad69.purchase_lines(po_id uuid,component_id text,seq int);
create table ironclad69.purchase_orders(id uuid,reference text);
create table ironclad69.supplier_parts(supplier_id uuid,part_no text,component_id text);
create table ironclad69.suppliers(id uuid,name text);
create table ironclad69.tracking(component_id text);
create table ironclad69.movements(component_id text,kind text,id uuid);
create table ironclad69.batches(component_id text,id uuid,lot text);
create table ironclad69.sets(id uuid,component_id text);
create table ironclad69.stocktake_lines(stocktake_id uuid,component_id text);
create table ironclad69.cost_snapshots(order_id uuid,component_id text);
create table ironclad69.constituent_snapshots(order_id uuid,component_id text);
create schema dominion79;
create table dominion79.hold_lines(order_id uuid,component_id text);
create table dominion79.provenance(order_id uuid,component_id text);
create schema quartermaster79;
create table quartermaster79.pick_events(order_id uuid,component_id text);
create table quartermaster79.pick_progress(order_id uuid,component_id text);
create function public.delete_unused_component(p_component_id text) returns jsonb language plpgsql as $$
begin
 delete from public.inventory where component_id=p_component_id;
 delete from public.components where id=p_component_id;
 if p_component_id='refused' then return '{"deleted":false}'::jsonb; end if;
 return jsonb_build_object('deleted',true,'componentId',p_component_id);
end$$;
