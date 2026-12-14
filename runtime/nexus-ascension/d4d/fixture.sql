alter table public.orders add order_date date default current_date,add payment_status text default 'paid',add status text default 'pending',add total_pence bigint default 399,add subtotal_pence bigint default 399,add delivery_pence bigint default 0,add refunded_pence bigint default 0;
create table marketplace116.automation(operation text,enabled boolean,minutes integer);
create table marketplace116a.issues(env text,subject text,ref text,closed_at timestamptz);
create table public.order_financial_records(order_id uuid primary key,document jsonb);
