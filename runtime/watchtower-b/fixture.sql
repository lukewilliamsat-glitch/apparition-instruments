-- Disposable native PostgreSQL fixture; never run against a connected project.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('fixture.actor',true),'')::uuid $$;
grant usage on schema auth to authenticated,anon,service_role;
create table public.admin_members(user_id uuid primary key);
create table public.orders(
 id uuid primary key,reference text unique not null,updated_at timestamptz default clock_timestamp(),
 payment_status text not null default 'unpaid',status text not null default 'pending',paid_at timestamptz,
 refunded_pence bigint not null default 0,stripe_checkout_session_id text,stripe_payment_intent_id text,
 fulfillment_applied_at timestamptz,items jsonb not null default '[]',dispatch_details jsonb,
 total_pence bigint not null default 0,subtotal_pence bigint not null default 0,delivery_pence bigint not null default 0,
 sales_channel text not null default 'WEBSITE',external_reference text,owner_user_id uuid,confirmation_email_sent_at timestamptz);
create schema ironclad69;
create schema dominion79;
create schema quartermaster79;
create schema marketplace116;
create schema marketplace116a;
create schema coronation122b;
create schema convergence92;
create schema quartermaster84w;
create schema overseer_order_dates;
create schema overseer_aftercare;
create table public.stripe_webhook_events(order_id uuid not null references public.orders(id));
create table public.stripe_refund_events(order_id uuid not null references public.orders(id));
create table public.stripe_refunds(order_id uuid not null references public.orders(id));
create table public.partial_refund_reviews(order_id uuid not null references public.orders(id));
create table ironclad69.cost_snapshots(order_id uuid not null references public.orders(id));
create table ironclad69.constituent_snapshots(order_id uuid not null references public.orders(id));
create table ironclad69.order_average_cost(order_id uuid not null references public.orders(id));
create table dominion79.holds(order_id uuid not null references public.orders(id));
create table dominion79.hold_lines(order_id uuid not null references public.orders(id));
create table dominion79.provider_events(order_id uuid not null references public.orders(id));
create table dominion79.active_units(order_id uuid not null references public.orders(id));
create table dominion79.provenance(order_id uuid not null references public.orders(id));
create table quartermaster79.packing(order_id uuid not null references public.orders(id));
create table quartermaster79.historical_packaging(order_id uuid not null references public.orders(id));
create table quartermaster79.movement(order_id uuid not null references public.orders(id));
create table quartermaster79.pick_events(order_id uuid not null references public.orders(id));
create table quartermaster79.pick_progress(order_id uuid not null references public.orders(id));
create table quartermaster79.postage_evidence(order_id uuid not null references public.orders(id));
create table public.order_financial_records(order_id uuid not null references public.orders(id));
create table public.order_financial_requests(order_id uuid not null references public.orders(id));
create table public.order_financial_revisions(order_id uuid not null references public.orders(id));
create table marketplace116.link(order_id uuid not null references public.orders(id));
create table marketplace116.notification(order_id uuid not null references public.orders(id));
create table marketplace116.outbound(order_id uuid not null references public.orders(id));
create table marketplace116a.buyer_links(order_id uuid not null references public.orders(id));
create table marketplace116a.manual_sync_orders(order_id uuid not null references public.orders(id));
create table coronation122b.checkout_quotes(order_id uuid not null references public.orders(id));
create table coronation122b.claims(order_id uuid not null references public.orders(id));
create table convergence92.receipts(order_id uuid not null references public.orders(id));
create table quartermaster84w.command_log(order_id uuid not null references public.orders(id));
create table quartermaster84w.finance_receipts(order_id uuid not null references public.orders(id));
create table overseer_order_dates.corrections(order_id uuid not null references public.orders(id));
create table overseer_aftercare.messages(order_id uuid not null references public.orders(id));
create table public.order_email_deliveries(order_id uuid not null references public.orders(id));
create table public.order_aftercare(order_id uuid not null references public.orders(id));
insert into public.admin_members values('00000000-0000-4000-8000-000000000001');
insert into public.orders(id,reference,payment_status,total_pence,refunded_pence,stripe_checkout_session_id,sales_channel,external_reference) values
 ('00000000-0000-4000-8000-000000000010','TEST-PAID','paid',400,0,'cs_fixture','WEBSITE',null),
 ('00000000-0000-4000-8000-000000000011','TEST-REFUND','refunded',400,400,'cs_fixture_refund','WEBSITE',null),
 ('00000000-0000-4000-8000-000000000012','REAL-EBAY','paid',500,0,null,'EBAY','real-fixture'),
 ('00000000-0000-4000-8000-000000000013','EMPTY-FIXTURE','unpaid',0,0,null,'DIRECT',null),
 ('00000000-0000-4000-8000-000000000014','UNMARKED','unpaid',0,0,null,'WEBSITE',null);
