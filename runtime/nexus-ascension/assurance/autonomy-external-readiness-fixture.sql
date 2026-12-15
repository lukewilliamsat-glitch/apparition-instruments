-- Synthetic database only. Test exact deployed readiness definitions against
-- compact schema seams; no live business rows or credentials.
create role anon;create role authenticated;create role service_role;
create schema marketplace116;create schema marketplace116a;create schema ironclad69;create schema quartermaster79;create schema watchtower_b;
create table marketplace116.connection(env text,subject text,expires_at timestamptz);
create table marketplace116.catalogue(listing text,sku text,target text,units int,issue text);
create table marketplace116.mapping(env text,subject text,listing text,sku text);
create table marketplace116a.variations(env text,subject text,listing text,sku text);
create table public.components(id text primary key,active boolean,individually boolean);
create table public.assemblies(id text primary key,active boolean);
create table public.assembly_bom(assembly_id text,component_id text);
create table public.fixture_stock(component_id text primary key,stock jsonb);
create function ironclad69.nexus_stock(text) returns jsonb language sql stable as $fixture$select stock from public.fixture_stock where component_id=$1$fixture$;
create table public.orders(id uuid primary key,reference text,sales_channel text,status text,payment_status text,paid_at timestamptz,fulfillment_applied_at timestamptz,refunded_pence bigint,external_reference text,items jsonb,dispatch_details jsonb,status_history jsonb);
create function public.aftercare_dispatch_at(jsonb) returns timestamptz language sql immutable as $fixture$select ($1->>'shipped')::timestamptz$fixture$;
create table marketplace116.link(env text,subject text,ref text,order_id uuid,evidence jsonb);
create table marketplace116.observed_dispatch(env text,subject text,ref text,fulfilled boolean);
create table marketplace116a.order_archive(order_id uuid);create table watchtower_b.test_orders(order_id uuid);
create table quartermaster79.packing(order_id uuid,state text,tracking text);
create function public.fid(n int) returns uuid language sql immutable as $fixture$select ('00000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid$fixture$;
insert into marketplace116.connection values('production','fixture',now()+interval '1 day');
insert into public.components values('ordinary',true,true),('shared',true,false),('unbalanced',true,true),('reserved',true,true),('inactive',false,false),('private',true,false);
insert into public.assemblies values('kit',true);insert into public.assembly_bom values('kit','shared');
insert into public.fixture_stock values
('ordinary','{"reservationIntegrity":"consistent","balanceDelta":0,"available":10,"coverage":"full"}'),
('shared','{"reservationIntegrity":"consistent","balanceDelta":0,"available":20,"coverage":"partial"}'),
('unbalanced','{"reservationIntegrity":"consistent","balanceDelta":5,"available":10,"coverage":"unreconciled"}'),
('reserved','{"reservationIntegrity":"review","balanceDelta":0,"available":null,"coverage":"full"}'),
('inactive','{"reservationIntegrity":"consistent","balanceDelta":0,"available":0,"coverage":"unknown"}'),
('private','{"reservationIntegrity":"consistent","balanceDelta":0,"available":0,"coverage":"unknown"}');
insert into marketplace116.catalogue values ('100001','ONE','ordinary',1,null),('100002','TWO','shared',1,null),('100003','PAIR','shared',2,'Measured pair'),('100004','UNBALANCED','unbalanced',1,null),('100005','RESERVED','reserved',1,null),('100006','INACTIVE','inactive',1,null),('100007','PRIVATE','private',1,null);
insert into marketplace116a.variations values ('production','fixture','100001','ONE'),('production','fixture','100002','TWO'),('production','fixture','100002','TWO');
insert into public.orders select public.fid(n),'FIX-'||n,'EBAY','completed','paid',now()-interval '2 days',now()-interval '2 days',0,'ORDER-'||n,'[{"productId":"ordinary","quantity":1}]','{"carrier":"FixtureCarrier","tracking_reference":"TRACK-1"}',jsonb_build_object('shipped',now()-interval '1 day') from generate_series(1,9) n;
insert into marketplace116.link select 'production','fixture',external_reference,id,'[{"id":"LINE-1","qty":1}]' from public.orders where id<>public.fid(2);
insert into quartermaster79.packing select id,'packed','TRACK-1' from public.orders where id<>public.fid(3);
insert into marketplace116.observed_dispatch values('production','fixture','ORDER-4',true);
update public.orders set payment_status='refunded' where id=public.fid(5);
update public.orders set status_history=jsonb_build_object('shipped',now()-interval '8 days') where id=public.fid(6);
insert into marketplace116a.order_archive values(public.fid(7));insert into watchtower_b.test_orders values(public.fid(8));
update public.orders set dispatch_details='{}' where id=public.fid(9);
