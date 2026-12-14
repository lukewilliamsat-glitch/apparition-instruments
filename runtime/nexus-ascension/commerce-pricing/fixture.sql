-- All prices, catalogue identities and order records are synthetic.
create role anon;create role authenticated;create role service_role;
create schema coronation122b;create schema dominion79;
create table public.components(id text primary key,category text,active boolean,individually boolean,sku text,sale_price bigint);
create table public.orders(id uuid primary key default gen_random_uuid(),reference text default 'AI-FIXTURE',request_id uuid unique,request_hash text,owner_user_id uuid,
 sales_channel text default 'WEBSITE',currency text default 'GBP',payment_status text default 'unpaid',
 subtotal_pence bigint,delivery_pence bigint,total_pence bigint,customer jsonb,delivery jsonb,items jsonb);
create table coronation122b.rules(id uuid primary key,revision int,kind text,state text,name text,description text,starts_at timestamptz,ends_at timestamptz,code text,priority int,data jsonb);
create table coronation122b.claims(order_id uuid primary key,rule_id uuid,rule_revision int,claimed_at timestamptz default now(),released_at timestamptz);
create table coronation122b.checkout_quotes(order_id uuid primary key,quote_id text,original_minor bigint,discount_minor bigint,offers jsonb);
create table dominion79.holds(order_id uuid primary key,state text);
insert into public.components values('cap','capacitor',true,true,'CAP-01',399);
insert into coronation122b.rules values('11000000-1111-4111-8111-000000000901',1,'offer','active','Fixture ten percent','',null,null,null,1,
 '{"stacking":"stackable","exclude":[],"all":true,"products":[],"categories":[],"tiers":[{"minimum":1,"type":"percent","value":1000}]}');
create function public.assert_store_accepting_orders() returns void language plpgsql as $$begin return;end$$;
-- Explicit synthetic adapters: actual catalogue resolution/availability and delivery pricing not exercised.
create function coronation122b.quote(p_items jsonb,p_code text) returns jsonb language sql as $$
 select coronation122b.price(p_items,p_code)||'{"delivery":[{"id":"letter","price":91}]}'::jsonb
$$;
create function public.convergence92_prepare(p_order uuid,p_owner text,p_expiration bigint) returns jsonb language plpgsql as $$
begin insert into dominion79.holds values(p_order,'held') on conflict do nothing;return jsonb_build_object('orderId',p_order);end $$;
