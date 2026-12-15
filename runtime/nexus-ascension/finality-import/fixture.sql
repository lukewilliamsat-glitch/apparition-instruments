-- Disposable only. Exact import/stock/average snapshot routines; finance-save and weighted-pool fixtures are explicit adapters.
create schema marketplace116;create schema ironclad69;
create table marketplace116.connection(env text primary key,subject text,seller text,secret uuid,expires_at timestamptz);
create table marketplace116.link(env text,subject text,ref text,order_id uuid unique,evidence jsonb,primary key(env,subject,ref));
create table marketplace116.activity(actor uuid,env text,action text,data jsonb);
create table marketplace116a.commercial_tickets(id uuid primary key,actor uuid,subject text,provider_ref text,proof jsonb,created_at timestamptz default now(),receipt jsonb,stock_decision text);
create table marketplace116a.privacy_events(identity_keys text[]);
create table marketplace116a.alpha_context(transaction_id xid8,actor uuid,external_ref text,request_id uuid);
create table marketplace116a.buyer_links(order_id uuid,identity_key text,primary key(order_id,identity_key));
create table public.inventory(component_id text primary key,quantity bigint,updated_at timestamptz);
insert into public.inventory values('fixture-cap',10,now());
create table ironclad69.pool_before_change(transaction_id xid8,component_id text,pool jsonb,primary key(transaction_id,component_id));
create table ironclad69.order_average_cost(order_id uuid primary key,items_hash bytea,costs jsonb);
create function ironclad69.weighted_pool(text) returns jsonb language sql stable as $$select '{"units":10,"costedUnits":10,"unitMicro":400000}'::jsonb$$;
create table public.order_financial_records(order_id uuid primary key,document jsonb);
create function public.command63_finance_basis(public.orders) returns text language sql as $$select md5($1.items::text)$$;
create function public.command63_financial_save(uuid,bigint,text,uuid,jsonb) returns jsonb language plpgsql as $$
begin
 if current_setting('fixture.fail_save',true)='yes' then raise exception 'Fixture financial save failed' using errcode='23514';end if;
 insert into public.order_financial_records values($1,$5);return '{}'::jsonb;
end $$;
insert into marketplace116.connection values('production','seller-fixture','fixture',null,now()+interval '1 day');
