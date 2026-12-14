-- Extend the already accepted synthetic signed-event fixture. No external requests.
delete from dominion79.hold_lines;delete from dominion79.holds;delete from convergence87.checkout_plans;delete from public.orders;
alter table public.orders alter column id set default gen_random_uuid();
create sequence public.fixture_reference;
alter table public.orders alter column reference set default ('AI-'||nextval('public.fixture_reference'));
alter table public.orders add request_id uuid unique,add request_hash text,add owner_user_id uuid,add subtotal_pence bigint,add delivery_pence bigint;
alter table dominion79.holds alter column state set default 'held',add owner_key text,add ends_at timestamptz;
alter table convergence87.checkout_plans add expiration bigint;
create table dominion79.lifecycle_control(singleton boolean primary key,mode text);
insert into dominion79.lifecycle_control values(true,'accepting');
alter table ironclad69.sets add component_id text;
alter table ironclad69.measurements add slot int;
alter table ironclad69.tracking add revision int default 0;
alter table ironclad69.batches alter column id set default gen_random_uuid(),add origin text,add received_at timestamptz default now(),add receipt_id uuid,add line_id uuid,add lot text,add notes text,add evidence text;
create table ironclad69.stock_context(component_id text primary key,kind text,reason text,actor uuid,source uuid,line_id uuid,cost_minor bigint,lot text,evidence text);
create table ironclad69.movements(component_id text,kind text,previous bigint,delta bigint,resulting bigint,reason text,actor uuid,source uuid);
create schema coronation122b;
create table public.components(id text primary key,category text,active boolean,individually boolean,sku text,sale_price bigint);
create table coronation122b.rules(id uuid primary key,revision int,kind text,state text,name text,description text,starts_at timestamptz,ends_at timestamptz,code text,priority int,data jsonb);
create table coronation122b.claims(order_id uuid primary key,rule_id uuid,rule_revision int,claimed_at timestamptz default now(),released_at timestamptz);
create table coronation122b.checkout_quotes(order_id uuid primary key,quote_id text,original_minor bigint,discount_minor bigint,offers jsonb);
create function public.assert_store_accepting_orders() returns void language plpgsql as $$begin return;end$$;
-- Catalogue resolution and shipping price remain explicit fixture adapters.
create function coronation122b.quote(p_items jsonb,p_code text) returns jsonb language sql as $$
 select coronation122b.price(p_items,p_code)||'{"delivery":[{"id":"letter","price":91}]}'::jsonb
$$;
insert into public.components values('matched-cap','capacitor',true,true,'CAP-MATCH',399),('fifo-cap','capacitor',true,true,'CAP-FIFO',399);
insert into public.inventory(component_id,quantity) values('matched-cap',2),('fifo-cap',3);
insert into ironclad69.tracking(component_id) values('matched-cap'),('fifo-cap');
insert into ironclad69.batches(id,component_id,remaining,cost_minor,quantity,origin,received_at) values
 ('11000000-1111-4111-8111-000000000201','matched-cap',2,80,2,'receipt',now()),
 ('11000000-1111-4111-8111-000000000202','fifo-cap',1,30,1,'opening',now()-interval '1 day'),
 ('11000000-1111-4111-8111-000000000203','fifo-cap',2,80,2,'receipt',now());
insert into ironclad69.sets(id,state,component_id) values
 ('11000000-1111-4111-8111-000000000301','allocated','matched-cap'),
 ('11000000-1111-4111-8111-000000000302','allocated','fifo-cap');
insert into ironclad69.measurements(id,batch_id,quality,slot) values
 ('11000000-1111-4111-8111-000000000401','11000000-1111-4111-8111-000000000201','accepted',1),
 ('11000000-1111-4111-8111-000000000402','11000000-1111-4111-8111-000000000201','accepted',2),
 ('11000000-1111-4111-8111-000000000403','11000000-1111-4111-8111-000000000203','accepted',1),
 ('11000000-1111-4111-8111-000000000404','11000000-1111-4111-8111-000000000203','accepted',2);
insert into ironclad69.set_members(set_id,unit_id,active) values
 ('11000000-1111-4111-8111-000000000301','11000000-1111-4111-8111-000000000401',true),
 ('11000000-1111-4111-8111-000000000301','11000000-1111-4111-8111-000000000402',true),
 ('11000000-1111-4111-8111-000000000302','11000000-1111-4111-8111-000000000403',true),
 ('11000000-1111-4111-8111-000000000302','11000000-1111-4111-8111-000000000404',true);
