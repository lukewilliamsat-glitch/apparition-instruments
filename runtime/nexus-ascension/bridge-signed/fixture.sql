-- Disposable signed event fixture; no actual Stripe credentials, provider access or customer records.
create schema extensions;create extension pgcrypto with schema extensions;
create schema vault;create table vault.decrypted_secrets(name text primary key,decrypted_secret text);
insert into vault.decrypted_secrets values('convergence92_webhook','whsec_fixture_only_000000000000');
create schema convergence92;create schema ironclad69;
create table convergence92.receipts(event_id text primary key,event_type text,order_id uuid,fingerprint bytea,outcome text);
alter table public.orders add customer jsonb default '{}'::jsonb,add delivery jsonb default '{"country":"GB"}'::jsonb;
alter table dominion79.holds add components jsonb,add selection jsonb default '{}',add order_items_hash bytea,add resolved_at timestamptz;
alter table convergence87.checkout_plans add session_id text,add intent text,add account text,add currency text,add expected_minor bigint,add binding text;
create table dominion79.hold_lines(order_id uuid,component_id text,quantity bigint,picked_units uuid[] default '{}');
create table dominion79.active_units(unit_id uuid,order_id uuid);
create table dominion79.provider_events(provider_account text,event_key text,order_id uuid,fingerprint jsonb,outcome text,primary key(provider_account,event_key));
create table dominion79.provenance(order_id uuid,component_id text,quantity bigint,batches jsonb,measured_units uuid[],primary key(order_id,component_id));
create table public.inventory(component_id text primary key,quantity bigint check(quantity>=0),stock_unit text default 'item',updated_at timestamptz);
create table ironclad69.batches(id uuid primary key,component_id text,remaining bigint,cost_minor bigint,quantity bigint);
create table ironclad69.measurements(id uuid primary key,batch_id uuid,quality text);
create table ironclad69.sets(id uuid primary key,state text,released_at timestamptz);
create table ironclad69.set_members(set_id uuid,unit_id uuid,active boolean);
create table ironclad69.tracking(component_id text primary key);
insert into public.inventory(component_id,quantity) values('fixture-cap',2);
update public.orders set items='[{"type":"component","productId":"fixture-cap","quantity":1}]';
insert into dominion79.holds(order_id,state) values('11000000-1111-4111-8111-000000000003','held');
update dominion79.holds h set components='{"fixture-cap":1}',order_items_hash=sha256(convert_to(o.items::text,'UTF8')) from public.orders o where o.id=h.order_id;
insert into dominion79.hold_lines(order_id,component_id,quantity) select order_id,'fixture-cap',1 from dominion79.holds;
update convergence87.checkout_plans p set session_id=o.stripe_checkout_session_id,account='acct_1UJUR9I4E9fIeEmD',currency='GBP',expected_minor=o.total_pence,binding=repeat('a',64) from public.orders o where o.id=p.order_id;
create function public.fixture_signed(p jsonb, invalid boolean default false) returns jsonb language plpgsql as $$
declare raw text:=p::text; stamp text:=floor(extract(epoch from clock_timestamp()))::bigint::text; sig text;
begin
 sig:=encode(extensions.hmac(convert_to(stamp||'.'||raw,'UTF8'),convert_to('whsec_fixture_only_000000000000','UTF8'),'sha256'),'hex');
 return public.convergence92_receive(raw,'t='||stamp||',v1='||case when invalid then repeat('0',64) else sig end);
end $$;
