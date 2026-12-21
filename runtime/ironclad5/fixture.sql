-- Isolated CI database only, after foundry fixture + storage and III fixture.
alter table ironclad69.movements add id bigserial;
alter table public.components add active boolean default true;
create table public.orders(id uuid primary key,reference text,items jsonb,payment_status text,created_at timestamptz default now());
create table public.order_financial_records(order_id uuid,document jsonb);
create schema watchtower_b;
create table watchtower_b.test_orders(order_id uuid);
create schema marketplace116a;
create table marketplace116a.issues(env text,closed_at timestamptz);
insert into public.components(id,sku,name,category) values('c','CAP','Film','capacitors'),('r','RES','Metal','resistors'),('t','TB','Parallel','treble-bleeds'),('s','TC','Single','treble-bleeds');
insert into public.inventory(component_id,quantity) values('c',13),('r',10),('t',0),('s',0);
insert into public.admin_members values('00000000-0000-4000-8000-000000000001');
insert into public.orders(id,reference,items,payment_status) values(gen_random_uuid(),'Fixture','[]','paid');
