-- Disposable CI only
create schema quartermaster79; create schema quartermaster84w;
create table quartermaster84w.staff(user_id uuid);
alter table orders add column fulfillment_applied_at timestamptz;
create table quartermaster79.purchase(id uuid primary key default gen_random_uuid(), sku text, received_at timestamptz, remaining integer check(remaining>=0),quantity integer,total_minor bigint);
create table quartermaster79.material(sku text primary key,title text,quantity integer check(quantity>=0),outer_mm integer[],tare_grams int);
create table quartermaster79.historical_requests(id uuid primary key,actor uuid,payload jsonb,result jsonb);
create table quartermaster79.historical_packaging(order_id uuid primary key,materials jsonb,packaging_minor bigint,cost_state text,stock_treatment text,postage_minor bigint,evidence text,actor uuid);
create table quartermaster79.packing(order_id uuid primary key,sku text,state text,request_id uuid,purchase_id uuid,measured_mm int[],measured_grams integer,postal_class text,tracking text,estimated_postage_minor bigint,actual_material_minor bigint,packed_at timestamptz);
create table quartermaster79.movement(sku text,quantity_delta int,resulting integer,kind text,purchase_id uuid,order_id uuid);
create table quartermaster79.postage_evidence(order_id uuid);
create function quartermaster84d_access() returns jsonb language sql as $$select '{"mode":"workshop","packing":true}'::jsonb$$;
create function quartermaster84w.actor(text) returns uuid language sql as $$select public.command63_finance_actor()$$;
create function quartermaster84w.check_mode(boolean) returns void language plpgsql as $$begin return;end$$;
create function quartermaster79.history_route(public.orders) returns text language sql as $$select 'historical'::text$$;
