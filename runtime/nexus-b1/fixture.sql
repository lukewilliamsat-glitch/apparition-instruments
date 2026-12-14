create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema eclipse_finance;
create schema quartermaster79;
create schema ironclad69;
create schema watchtower_b;
create schema marketplace116;
create schema marketplace116a;
create schema omniscience74;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.admin_members(user_id uuid primary key);
insert into public.admin_members values('11000000-1111-4111-8111-111111111111');
create table public.orders(id uuid primary key,reference text,items jsonb,currency text,subtotal_pence int,delivery_pence int,total_pence int,sales_channel text,payment_status text,refunded_pence int,latest_refund_at timestamptz,paid_at timestamptz,stripe_payment_intent_id text,order_date date,created_at timestamptz,updated_at timestamptz);
create table public.order_financial_records(order_id uuid primary key,revision int,document jsonb,order_basis_hash text,updated_at timestamptz,updated_by uuid);
create table public.order_financial_revisions(order_id uuid,revision int,recorded_at timestamptz,actor_id uuid);
create table omniscience74.outlays(id uuid,day date);
create table omniscience74.reimbursements(id uuid,outlay uuid);
create table watchtower_b.test_orders(order_id uuid primary key,actor uuid);
create table watchtower_b.test_order_audit(order_id uuid,order_reference text,actor uuid,action text);
create table marketplace116.link(order_id uuid);
create table marketplace116a.buyer_links(order_id uuid);
create table marketplace116a.order_archive(order_id uuid primary key);
create table quartermaster79.packing(order_id uuid primary key,state text,actual_material_minor int,purchase_id uuid);
create table quartermaster79.postage_evidence(order_id uuid primary key,minor int,id uuid);
create table quartermaster79.historical_packaging(order_id uuid primary key,packaging_minor int,cost_state text,postage_minor int);
create table ironclad69.batches(id uuid,component_id text);
create table ironclad69.opening_evidence(batch_id uuid);
create table ironclad69.order_average_cost(order_id uuid primary key,items_hash bytea,costs jsonb);
create table ironclad69.samples(id uuid primary key,rows jsonb);
create table ironclad69.pool_before_change(transaction_id xid8,component_id text,pool jsonb);
create function ironclad69.weighted_pool(text) returns jsonb stable language sql as $$select '{"unitMicro":400000}'::jsonb$$;
create function public.ironclad69_cost_read(uuid) returns jsonb stable language plpgsql as $$
begin if current_setting('fixture.failure',true)='yes' then raise exception 'test outage';end if;
return coalesce((select rows from ironclad69.samples where id=$1),'[]');end$$;
alter table public.order_financial_records enable row level security;
alter table public.orders enable row level security;
alter table quartermaster79.historical_packaging enable row level security;
create table public.order_financial_requests(actor_id uuid,request_id uuid,order_id uuid,payload_hash text,result jsonb,primary key(actor_id,request_id));
alter table public.order_financial_revisions add column request_id uuid,add column before_document jsonb,add column after_document jsonb,add column order_basis_hash text;
alter table public.order_financial_revisions alter column recorded_at set default now();
alter table public.order_financial_revisions enable row level security;
alter table public.order_financial_requests enable row level security;
-- Scalar fixture shim for the pinned constituent projection.
create function ironclad69.integer(value jsonb, low bigint, high bigint) returns bigint
language plpgsql immutable set search_path='' as $$
declare n bigint;
begin
 if (value#>>'{}') !~ '^[0-9]+$' or value is null then raise exception 'Invalid fixture integer';end if;
 n:=(value#>>'{}')::bigint;
 if n not between low and high then raise exception 'Fixture integer outside bounds';end if;
 return n;
end $$;
