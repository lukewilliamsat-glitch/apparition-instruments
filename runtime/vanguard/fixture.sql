-- Disposable PostgreSQL: exercise exact planning functions with synthetic
-- evidence only. Stub unrelated acquisition/privacy transport boundaries.
do $$begin
 if not exists(select from pg_roles where rolname='anon') then create role anon;end if;
 if not exists(select from pg_roles where rolname='authenticated') then create role authenticated;end if;
 if not exists(select from pg_roles where rolname='service_role') then create role service_role;end if;
end$$;
create schema marketplace116;create schema marketplace116a;create schema quartermaster79;create schema quartermaster84w;create schema eclipse_finance;create schema watchtower_b;create schema ironclad69;
create table public.orders(id uuid primary key,reference text,external_reference text,order_date date,sales_channel text,currency text,payment_status text,status text,refunded_pence bigint,items jsonb,total_pence bigint,subtotal_pence bigint,delivery_pence bigint);
create table public.order_financial_records(order_id uuid primary key,revision bigint,order_basis_hash text,document jsonb);
create table marketplace116.connection(env text,subject text,expires_at timestamptz);
create table marketplace116.link(order_id uuid,env text,subject text,ref text);
create table marketplace116.financial_evidence(env text,subject text,transaction_id text,source jsonb,observed_at timestamptz,attribution_state text,attributed_at timestamptz);
create table marketplace116a.jobs(id uuid,operation text,status text,lease_until timestamptz);
create table marketplace116.automation(operation text,enabled boolean);
create table marketplace116a.order_archive(order_id uuid);
create table watchtower_b.test_orders(order_id uuid);
create table quartermaster79.historical_packaging(order_id uuid primary key,materials jsonb,packaging_minor bigint,cost_state text,stock_treatment text,postage_minor bigint,evidence text,actor uuid,recorded_at timestamptz);
create table quartermaster79.historical_requests(id uuid,actor uuid,payload jsonb,result jsonb);
create table quartermaster79.purchase(id uuid,sku text,remaining bigint,received_at timestamptz);
create table quartermaster79.material(sku text,title text,quantity bigint);
create table quartermaster79.packing(order_id uuid,state text,sku text,actual_material_minor bigint);
create table quartermaster79.postage_evidence(order_id uuid);
create table quartermaster79.movement(sku text,quantity_delta bigint,resulting bigint,kind text,purchase_id uuid,order_id uuid);
create function marketplace116a.privacy_scope_ready() returns boolean language sql stable as $$select true$$;
create function marketplace116a.privacy_order_clear(uuid) returns boolean language sql stable as $$select true$$;
create function public.command63_finance_basis(orders) returns text language sql immutable as $$select 'fixture'::text$$;
create function marketplace116.d4_is_ad(jsonb) returns boolean language sql immutable as $$select coalesce($1->>'type'='Ad fee',false)$$;
create function marketplace116a.autonomy_claimed(text) returns boolean language sql stable as $$select false$$;
create function marketplace116a.autonomy_fee_plan(timestamptz) returns table(order_id uuid,revision bigint,basis text,document jsonb) language sql stable as $$select id,1::bigint,'fixture','{}'::jsonb from public.orders where false$$;
create function public.command63_financial_evidence(p_order uuid) returns jsonb language sql stable as $$
 select jsonb_build_object('orderBasisHash','fixture','fulfilmentIssues','[]'::jsonb,'packaging',
 jsonb_build_object('minor',h.packaging_minor,'state',h.cost_state,'source','QUARTERMASTER historical packaging '||h.order_id),
 'shipping',jsonb_build_object('minor',h.postage_minor,'state','confirmed','source','QUARTERMASTER historical postage '||h.order_id)) from quartermaster79.historical_packaging h where h.order_id=p_order
$$;
create function public.quartermaster84d_access() returns jsonb language sql as $$select '{"mode":"active","packing":true,"finance":true}'::jsonb$$;
create function quartermaster84w.actor(text) returns uuid language sql as $$select '00000000-0000-4000-8000-000000000001'::uuid$$;
create function quartermaster84w.check_mode(boolean) returns void language plpgsql as $$begin return;end$$;
create function quartermaster79.history_route(orders) returns text language sql as $$select 'historical'::text$$;
create function quartermaster79.pool(text) returns table(units bigint,value_minor numeric) language sql as $$select 10::bigint,100::numeric$$;
-- Check the exact original/new definitions on a deliberately narrow fixture.
set check_function_bodies=off;
