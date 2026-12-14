-- Synthetic staging-shaped bases; column types and primary keys from staging, no actual rows.
create role anon;create role authenticated;create role service_role;
create schema ironclad69;create schema quartermaster79;create schema dominion79;create schema auth;
create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;
create table dominion79.holds (
 "order_id" uuid,
 "owner_key" text,
 "components" jsonb,
 "selection" jsonb,
 "order_items_hash" bytea,
 "opened_at" timestamp with time zone,
 "ends_at" timestamp with time zone,
 "state" text,
 "resolved_at" timestamp with time zone,
 PRIMARY KEY (order_id)
);

create table dominion79.provenance (
 "order_id" uuid,
 "component_id" text,
 "consumed_on" timestamp with time zone,
 "quantity" bigint,
 "batches" jsonb,
 "measured_units" uuid[],
 PRIMARY KEY (order_id, component_id)
);

create table ironclad69.batches (
 "id" uuid,
 "component_id" text,
 "origin" text,
 "receipt_id" uuid,
 "line_id" uuid,
 "lot" text,
 "notes" text,
 "quantity" bigint,
 "remaining" bigint,
 "cost_minor" bigint,
 "evidence" text,
 "received_at" timestamp with time zone,
 "cost_evidence_date" date,
 PRIMARY KEY (id)
);

create table ironclad69.cost_snapshots (
 "id" uuid,
 "order_id" uuid,
 "line_index" integer,
 "component_id" text,
 "batch_id" uuid,
 "quantity" integer,
 "batch_total_minor" bigint,
 "batch_quantity" bigint,
 "line_cost_minor" bigint,
 "basis" text,
 "evidence" text,
 "actor" uuid,
 "captured_at" timestamp with time zone,
 PRIMARY KEY (id)
);

create table ironclad69.purchase_orders (
 "id" uuid,
 "supplier_id" uuid,
 "reference" text,
 "currency" text,
 "state" text,
 "method" text,
 "charges" jsonb,
 "evidence" text,
 "actor" uuid,
 "created_at" timestamp with time zone,
 "purchase_date" date,
 "notes" text,
 "revision" bigint,
 PRIMARY KEY (id)
);

create table ironclad69.receipts (
 "id" uuid,
 "po_id" uuid,
 "actor" uuid,
 "reference" text,
 "notes" text,
 "received_at" timestamp with time zone,
 "effective_date" date,
 PRIMARY KEY (id)
);

create table public.components (
 "id" text,
 "sku" text,
 "name" text,
 "category" text,
 "manufacturer" text,
 "description" text,
 "specs" jsonb,
 "product_content" jsonb,
 "active" boolean,
 "individually" boolean,
 "in_kits" boolean,
 "sale_price" integer,
 "kit_price" integer,
 "image" jsonb,
 "created_at" timestamp with time zone,
 "updated_at" timestamp with time zone,
 "kit_price_quantity" integer,
 PRIMARY KEY (id)
);

create table public.orders (
 "id" uuid,
 "reference" text,
 "request_id" uuid,
 "request_hash" text,
 "created_at" timestamp with time zone,
 "updated_at" timestamp with time zone,
 "status" text,
 "payment_status" text,
 "currency" text,
 "subtotal_pence" bigint,
 "delivery_pence" bigint,
 "total_pence" bigint,
 "customer" jsonb,
 "delivery" jsonb,
 "items" jsonb,
 "stripe_checkout_session_id" text,
 "stripe_payment_intent_id" text,
 "paid_at" timestamp with time zone,
 "fulfillment_applied_at" timestamp with time zone,
 "status_history" jsonb,
 "confirmation_email_status" text,
 "confirmation_email_sent_at" timestamp with time zone,
 "confirmation_email_last_attempt_at" timestamp with time zone,
 "confirmation_email_failure" text,
 "confirmation_email_claim_id" uuid,
 "confirmation_email_attempts" integer,
 "refunded_pence" bigint,
 "latest_refund_at" timestamp with time zone,
 "dispatch_details" jsonb,
 "owner_user_id" uuid,
 "sales_channel" text,
 "external_reference" text,
 "external_reference_key" text,
 "order_date" date,
 "internal_notes" text,
 PRIMARY KEY (id)
);

set check_function_bodies=false;
CREATE OR REPLACE FUNCTION ironclad69.actor()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare a uuid:=auth.uid();
begin
 if a is null or not exists(select from public.admin_members where user_id=a) then
  raise exception 'Admin membership required' using errcode='42501';
 end if;
 return a;
end $function$;

CREATE OR REPLACE FUNCTION ironclad69."integer"(p jsonb, lo bigint, hi bigint)
 RETURNS bigint
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare n numeric;
begin
 if jsonb_typeof(p) is distinct from 'number' or p::text !~ '^-?[0-9]{1,16}$' then raise exception 'Expected a whole number';end if;
 n:=p::text::numeric;if n<lo or n>hi then raise exception 'Number out of range';end if;return n::bigint;
end $function$;

CREATE OR REPLACE FUNCTION public.ironclad69_cost_read(p_order uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a uuid:=ironclad69.actor();outcome jsonb;
begin
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into outcome from(
  select line_index,component_id,batch_id,quantity,batch_total_minor,batch_quantity,line_cost_minor,basis,evidence from ironclad69.cost_snapshots
   where order_id=p_order order by line_index limit 100) x;
 return outcome;
end $function$;

set check_function_bodies=true;
