-- Disposable database only. Actual delivery/checkout functions are installed below.
do $$begin
 if not exists(select from pg_roles where rolname='anon') then create role anon;end if;
 if not exists(select from pg_roles where rolname='authenticated') then create role authenticated;end if;
 if not exists(select from pg_roles where rolname='service_role') then create role service_role;end if;
end$$;
create schema auth;
create schema overseer_delivery;
create schema coronation122b;
create schema dominion79;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.user_id',true),'')::uuid$$;
create table public.admin_members(user_id uuid primary key);
insert into public.admin_members values('00000000-0000-4000-8000-000000000001');
create table public.components(id text primary key,sku text,name text,active boolean,individually boolean,sale_price int,manufacturer text,specs jsonb);
create table public.inventory(component_id text primary key,quantity int);
create table public.assemblies(id text);
create table public.kit_definitions(assembly_id text);
create table public.commerce_shipping(country text,standard_delivery_pence int,free_delivery_threshold_pence int);
create table public.orders(id uuid primary key default gen_random_uuid(),reference text default 'AI-12345',request_id uuid unique,
 request_hash text,owner_user_id uuid,subtotal_pence bigint,delivery_pence bigint,total_pence bigint,customer jsonb,delivery jsonb,items jsonb,
 payment_status text default 'unpaid',status text default 'pending',stripe_checkout_session_id text,stripe_payment_intent_id text,updated_at timestamptz default now());
create table coronation122b.checkout_quotes(order_id uuid primary key,quote text,original bigint,discount bigint,offers jsonb);
create table dominion79.holds(order_id uuid primary key,state text);
create table overseer_delivery.settings(id boolean primary key,revision int,draft jsonb,active jsonb);
create table overseer_delivery.history(revision int primary key,action text,actor uuid,before_config jsonb,after_config jsonb,changed_at timestamptz default now());
insert into components values('cap','CAP','Fixture capacitor',true,true,100,'Fixture','{}');
insert into inventory values('cap',100);
insert into commerce_shipping values('GB',399,5000);
insert into overseer_delivery.settings values(true,0,null,'{"methods":[
 {"id":"standard","name":"Home delivery","description":"Home delivery","price":399,"dispatchDays":1,"deliveryDays":2,"minOrder":0,"minUnits":0},
 {"id":"fast","name":"Next day","description":"Next day","price":499,"dispatchDays":1,"deliveryDays":1,"minOrder":0,"minUnits":0}],
 "freeEnabled":true,"freeThreshold":5000,"promo":null,"overrides":[]}');
-- Scope the fixture to the delivery boundary; the existing CI suites cover
-- full payment, reservation, release, consumption and financial integrity.
create function public.assert_store_accepting_orders() returns jsonb language sql as $$select '{"store":{"state":"OPEN"}}'::jsonb$$;
create function coronation122b.fingerprint(q jsonb) returns text language sql as $$select encode(sha256(convert_to(q::text,'UTF8')),'hex')$$;
create function coronation122b.quote(p_items jsonb,p_code text) returns jsonb language plpgsql as $$
begin return (select jsonb_build_object('items',p_items,'subtotalMinor',sum((i->>'quantity')::int*100),
 'originalMinor',sum((i->>'quantity')::int*100),'discountMinor',0,'offers','[]'::jsonb,
 'delivery',public.overseer_delivery_options(sum((i->>'quantity')::int*100),p_items))
 from jsonb_array_elements(p_items)i);end$$;
create function coronation122b.claim_code(oid uuid,code uuid,revision int) returns void language plpgsql as $$begin end$$;
create function coronation122b.nexus_validate_saved_quote(oid uuid,q text) returns void language plpgsql as $$
begin if not exists(select from coronation122b.checkout_quotes c where c.order_id=oid and c.quote=q) then raise exception 'Saved quote mismatch';end if;end$$;
create function public.convergence92_prepare(oid uuid,owner text,expiry bigint) returns jsonb language plpgsql as $$
begin insert into dominion79.holds values(oid,'held') on conflict do nothing;return jsonb_build_object('orderId',oid);end$$;
