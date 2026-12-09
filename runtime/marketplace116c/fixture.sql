create role anon;
create role authenticated;
create schema quartermaster79;
create schema quartermaster84w;
create schema eclipse_finance;
create schema ironclad69;
create table public.orders(id uuid primary key,reference text,external_reference text,order_date date default current_date,
 sales_channel text,status text,payment_status text default 'paid',paid_at timestamptz,stripe_payment_intent_id text,
 fulfillment_applied_at timestamptz,refunded_pence bigint,latest_refund_at timestamptz,items jsonb default '[{"name":"Capacitor","sku":"CAP","quantity":1}]');
create table public.partial_refund_reviews(order_id uuid,refunded_pence bigint,refund_at timestamptz);
create table public.order_financial_records(order_id uuid primary key,document jsonb);
create table quartermaster79.packing(order_id uuid primary key,sku text,state text,purchase_id uuid,actual_material_minor bigint,request_id uuid,picked jsonb);
create table quartermaster79.postage_evidence(id uuid,order_id uuid,minor bigint,receipt text,actor uuid);
create table quartermaster79.material(sku text primary key,title text,quantity int);
create table quartermaster79.purchase(id uuid primary key,sku text,reference text,remaining int,quantity int,total_minor bigint);
create table quartermaster79.movement(id uuid primary key,sku text,quantity_delta int,resulting int check(resulting>=0),
 kind text constraint movement_kind_check check(kind in ('packed','purchase')),purchase_id uuid,order_id uuid);
create table quartermaster79.pick_progress(order_id uuid,component_id text,picked int,primary key(order_id,component_id));
create table quartermaster79.pick_events(id uuid,order_id uuid,component_id text,previous int,picked int,actor uuid);
create table quartermaster84w.gate(singleton boolean primary key,mode text);
create table quartermaster84w.staff(user_id uuid primary key,can_pack boolean,can_receive boolean,can_record_postage boolean,can_approve_finance boolean);
create table quartermaster84w.revision(order_id uuid primary key,generation bigint,revision bigint);
create table quartermaster84w.command_log(request_id uuid primary key,order_id uuid,actor uuid,generation bigint,revision bigint,action jsonb,result jsonb);
create table ironclad69.order_average_cost(order_id uuid,costs jsonb,items_hash bytea);
create function ironclad69.actor() returns uuid language sql stable as $$select current_setting('fixture.actor',true)::uuid$$;
create function public.command63_finance_actor() returns uuid language sql stable as $$select ironclad69.actor()$$;
create function public.command63_finance_basis(public.orders) returns text language sql immutable as $$select repeat('a',64)$$;
create function public.ironclad69_cost_read(uuid) returns jsonb language sql stable as $$select '[]'::jsonb$$;
create function ironclad69.average_order_lines(jsonb,timestamptz,boolean) returns jsonb language sql stable as $$select '[]'::jsonb$$;
create function quartermaster79.saved_bom(jsonb) returns jsonb language sql immutable as $$select '{"CAP":1}'::jsonb$$;
insert into quartermaster84w.gate values(true,'workshop');
insert into quartermaster84w.staff values('22222222-2222-4222-8222-222222222222',true,true,true,true);
select set_config('fixture.actor','22222222-2222-4222-8222-222222222222',false);
insert into quartermaster79.material values('ENVELOPE','Small padded envelope',10),('LABEL','Label',8);
insert into quartermaster79.purchase values('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','ENVELOPE','Receipt A',10,10,100),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','LABEL','Receipt B',8,8,24);
insert into public.orders(id,reference,external_reference,sales_channel,status,fulfillment_applied_at,paid_at,stripe_payment_intent_id)
 select ('aaaaaaaa-aaaa-4aaa-8aaa-'||lpad(n::text,12,'0'))::uuid,'FIXTURE-'||n,'fixture-ref-'||n,channel,status,
 case when active then now() end,now(),case when channel='WEBSITE' then 'isolated-payment' end
 from (values(1,'EBAY','completed',false),(2,'EBAY','completed',false),(3,'WEBSITE','completed',false),
  (4,'DIRECT','completed',false),(5,'EBAY','pending',true),(6,'WEBSITE','pending',true),
  (7,'DIRECT','pending',true),(8,'DIRECT','completed',true),(9,'EBAY','completed',false),
  (10,'DIRECT','pending',false),(11,'EBAY','completed',false),(12,'EBAY','completed',false))
 t(n,channel,status,active);
insert into quartermaster79.packing(order_id,sku,state,purchase_id,actual_material_minor)
 values('aaaaaaaa-aaaa-4aaa-8aaa-000000000008','ENVELOPE','packed','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',8),
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000011','ENVELOPE','packed','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',7);
insert into public.order_financial_records values
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000009','{"costs":{"packaging":{"state":"confirmed","minor":88,"source":"Protected manual evidence"}}}'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-000000000002','{"costs":{"shipping":{"state":"confirmed","minor":229,"source":"Signed eBay transaction"}}}');
alter table quartermaster79.movement alter column id set default gen_random_uuid();
alter table quartermaster79.material add column outer_mm integer[] default '{200,120,12}',add column tare_grams integer default 5;
alter table quartermaster79.packing add column measured_mm integer[], add column measured_grams integer,
 add column postal_class text,add column tracking text,add column estimated_postage_minor bigint,add column packed_at timestamptz;
