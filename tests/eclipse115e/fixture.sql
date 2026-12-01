create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema eclipse_finance;
create schema quartermaster79;
create schema ironclad69;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.admin_members(user_id uuid primary key);
insert into public.admin_members values('11111111-1111-4111-8111-111111111111');
create table public.orders(id uuid primary key,items jsonb,currency text,sales_channel text,paid_at timestamptz,stripe_payment_intent_id text,
 payment_status text,subtotal_pence bigint,delivery_pence bigint,total_pence bigint,refunded_pence bigint,latest_refund_at timestamptz);
create table public.order_financial_records(order_id uuid primary key,revision bigint,document jsonb,order_basis_hash text,
 created_at timestamptz default now(),updated_at timestamptz default now(),updated_by uuid);
create table public.order_financial_requests(actor_id uuid,request_id uuid,order_id uuid,payload_hash text,result jsonb,primary key(actor_id,request_id));
create table public.order_financial_revisions(order_id uuid,revision bigint,actor_id uuid,request_id uuid,before_document jsonb,
 after_document jsonb,order_basis_hash text,recorded_at timestamptz default now(),primary key(order_id,revision));
create table quartermaster79.packing(order_id uuid primary key,state text,purchase_id uuid,actual_material_minor bigint);
create table quartermaster79.postage_evidence(order_id uuid primary key,id uuid,minor bigint);
create table ironclad69.fixture_costs(order_id uuid primary key,rows jsonb);
create function public.ironclad69_cost_read(p_order uuid) returns jsonb language sql as $$select coalesce((select rows from ironclad69.fixture_costs where order_id=p_order),'[]')$$;
grant usage on schema public,auth to anon,authenticated,service_role;
