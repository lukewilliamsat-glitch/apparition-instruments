-- Disposable PostgreSQL only: minimal original table contracts and actual unchanged functions.
create role anon; create role authenticated; create role service_role;
create schema auth; create schema ironclad69; create schema dominion79;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.actor',true),'')::uuid$$;
create table public.components(id text primary key,active boolean not null);
create table public.inventory(component_id text primary key references public.components(id),quantity bigint not null check(quantity>=0),stock_unit text not null,updated_at timestamptz default now());
create table ironclad69.tracking(component_id text primary key references public.inventory(component_id),low integer default 0,target integer default 0,revision bigint default 0);
create table ironclad69.batches(id uuid primary key default gen_random_uuid(),component_id text references ironclad69.tracking(component_id),origin text,receipt_id uuid,line_id uuid,lot text,notes text,quantity bigint,remaining bigint,cost_minor bigint,evidence text default '',received_at timestamptz default now(),check(remaining between 0 and quantity));
create table ironclad69.movements(id bigint generated always as identity primary key,component_id text references ironclad69.tracking(component_id),kind text,previous bigint,delta bigint,resulting bigint,reason text,actor uuid,source uuid,created_at timestamptz default now(),check(previous+delta=resulting and resulting>=0));
create table ironclad69.stock_context(component_id text primary key,kind text,reason text,actor uuid,source uuid,line_id uuid,cost_minor bigint,lot text,evidence text);
create table ironclad69.measurements(id uuid primary key,batch_id uuid references ironclad69.batches,slot integer,quality text);
create table ironclad69.set_members(set_id uuid,unit_id uuid,active boolean);
create table dominion79.consuming(order_id uuid,transaction_id xid8);
create table dominion79.hold_lines(order_id uuid,component_id text,quantity bigint,picked_units uuid[]);
create table dominion79.holds(order_id uuid,state text);
create table dominion79.active_units(order_id uuid,unit_id uuid);
