-- Disposable PostgreSQL only; inventory and external dispatch adapters are explicit test doubles.
create role anon;create role authenticated;create role service_role;
create schema auth;create schema dominion79;create schema convergence87;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.admin_members(user_id uuid primary key);
insert into public.admin_members values('11000000-1111-4111-8111-111111111111');
create table public.orders(id uuid primary key,reference text, sales_channel text default 'WEBSITE',currency text default 'GBP',total_pence bigint not null,
 payment_status text default 'unpaid',status text default 'pending',stripe_checkout_session_id text,stripe_payment_intent_id text unique,
 paid_at timestamptz,fulfillment_applied_at timestamptz,refunded_pence bigint default 0,latest_refund_at timestamptz,updated_at timestamptz default now(),
 items jsonb default '[]',status_history jsonb default '[]');
alter table public.orders enable row level security;
create table dominion79.holds(order_id uuid primary key,state text);
create table dominion79.consuming(order_id uuid,transaction_id xid8);
create table convergence87.checkout_plans(order_id uuid primary key);
create table public.stripe_webhook_events(event_id text primary key,order_id uuid references orders(id),event_type text);
create table public.stripe_refunds(refund_id text primary key,order_id uuid references orders(id),payment_intent_id text,amount_pence bigint check(amount_pence>0),status text,refund_created_at timestamptz,observed_at timestamptz,last_event_id text);
create table public.stripe_refund_events(event_id text primary key,refund_id text references stripe_refunds(refund_id),order_id uuid references orders(id),event_type text);
create table public.order_email_deliveries(order_id uuid references orders(id),kind text,source_event_id text,state text default 'pending',resend_of uuid,automatic_delivery_eligible boolean default true,external_requested_by uuid);
create unique index first_delivery on public.order_email_deliveries(order_id,kind) where resend_of is null;
create table public.partial_refund_reviews(order_id uuid references orders(id),refunded_pence bigint,refund_at timestamptz,admin_user_id uuid,unique(order_id,refunded_pence,refund_at));
create table public.fixture_inventory(n int);insert into public.fixture_inventory values(10);
create function public.apply_order_inventory(jsonb) returns void language sql as $$update public.fixture_inventory set n=n-1$$;
create function public.request_external_dispatch(uuid,boolean,boolean,text) returns void language plpgsql as $$begin raise exception 'External dispatch adapter intentionally not exercised';end$$;
insert into public.orders(id,reference,total_pence,stripe_checkout_session_id) values
 ('11000000-1111-4111-8111-000000000001','AI-1',399,'cs_live_FIXTURE001'),
 ('11000000-1111-4111-8111-000000000002','AI-2',399,'cs_live_FIXTURE002'),
 ('11000000-1111-4111-8111-000000000003','AI-3',399,'cs_live_FIXTURE003');
insert into dominion79.holds values('11000000-1111-4111-8111-000000000001','held');
insert into convergence87.checkout_plans values('11000000-1111-4111-8111-000000000001'),('11000000-1111-4111-8111-000000000003');
