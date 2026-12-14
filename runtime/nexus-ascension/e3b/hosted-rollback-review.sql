-- E3B REVIEW ONLY: target project prwmowexhonguvtiywsy (apparition-staging).
-- Requires separately documented owner authorization, verified private backup,
-- maintenance window and integration isolation. NEVER run against production.
-- Operator must verify connector project target independently: database name alone is not identity.
-- This is a new hosted rehearsal candidate, NOT a modified fixture script or migration.
begin;
set local lock_timeout='2s';
set local statement_timeout='25s';
set local idle_in_transaction_session_timeout='30s';
set local search_path=public,pg_catalog;
do $gate$
begin
 if current_setting('nexus.e3b.authorized',true) is distinct from 'staging-rollback-only' then raise exception 'Separate reviewed rehearsal authorization required';end if;
 if current_database()<>'postgres' or current_setting('server_version_num')::int not between 170000 and 179999 then raise exception 'Unexpected staging database';end if;
 if (select count(*) from supabase_migrations.schema_migrations)<>65
 or (select md5(string_agg(version||':'||coalesce(name,''),',' order by version)) from supabase_migrations.schema_migrations) is distinct from '9ce05cce45ad55d9765a5419ca13332c' then raise exception 'Staging migration baseline drift';end if;
 if md5(pg_get_functiondef('public.command63_financial_save(uuid,bigint,text,uuid,jsonb)'::regprocedure)) is distinct from 'e7226e9772be861465e0cd7f9b377f59'
 or md5(pg_get_functiondef('public.ironclad69_cost_read(uuid)'::regprocedure)) is distinct from 'b2a227f3633e202843d3363b9d3fb3e8' then raise exception 'Staging function baseline drift';end if;
 if exists(select from pg_namespace where nspname in ('marketplace116','marketplace116a','watchtower_b')) or to_regprocedure('public.command63_financial_nexus(uuid[],date,date,text,date,uuid)') is not null then raise exception 'Unexpected existing NEXUS objects';end if;
 if exists(select from pg_extension where extname in ('pg_cron','pg_net','http','wrappers')) then raise exception 'Unexpected network/scheduler extension';end if;
 if (select count(*) from public.orders)<>22 or (select count(*) from public.order_financial_records)<>3 then raise exception 'Staging row footprint changed; review fresh baseline';end if;
end $gate$;
-- Locks prevent competing writes during the short rehearsal, fail fast if busy.
lock table public.orders,public.order_financial_records in share mode;
create temporary table e3b_baseline on commit drop as
select (select md5(string_agg(to_jsonb(o)::text,',' order by id)) from public.orders o) orders_hash,
(select md5(string_agg(to_jsonb(f)::text,',' order by order_id)) from public.order_financial_records f) finance_hash;

set local search_path=public,pg_catalog;
do $$begin
 if current_database()<>'postgres' then raise exception 'Hosted staging database required';end if;
 if md5(pg_get_functiondef('public.ironclad69_cost_read(uuid)'::regprocedure))<>'b2a227f3633e202843d3363b9d3fb3e8' then raise exception 'staging cost-read fingerprint mismatch';end if;
 if to_regclass('ironclad69.constituent_snapshots') is not null then raise exception 'unexpected existing ironclad69.constituent_snapshots';end if;
 if to_regclass('ironclad69.order_average_cost') is not null then raise exception 'unexpected existing ironclad69.order_average_cost';end if;
 if to_regclass('ironclad69.pool_before_change') is not null then raise exception 'unexpected existing ironclad69.pool_before_change';end if;
 if to_regclass('marketplace116.link') is not null then raise exception 'unexpected existing marketplace116.link';end if;
 if to_regclass('marketplace116a.buyer_links') is not null then raise exception 'unexpected existing marketplace116a.buyer_links';end if;
 if to_regclass('marketplace116a.order_archive') is not null then raise exception 'unexpected existing marketplace116a.order_archive';end if;
 if to_regclass('quartermaster79.historical_packaging') is not null then raise exception 'unexpected existing quartermaster79.historical_packaging';end if;
 if to_regclass('watchtower_b.test_orders') is not null then raise exception 'unexpected existing watchtower_b.test_orders';end if;
 if to_regprocedure('ironclad69.constituent_immutable()') is not null then raise exception 'unexpected existing ironclad69.constituent_immutable';end if;
 if to_regprocedure('ironclad69.weighted_pool(text)') is not null then raise exception 'unexpected existing ironclad69.weighted_pool';end if;
 if to_regprocedure('ironclad69.constituent_projection(jsonb, jsonb)') is not null then raise exception 'unexpected existing ironclad69.constituent_projection';end if;
 if to_regprocedure('ironclad69.average_order_lines(jsonb, xid8, boolean)') is not null then raise exception 'unexpected existing ironclad69.average_order_lines';end if;
end $$;

create schema marketplace116;revoke all on schema marketplace116 from public,anon,authenticated,service_role;
create schema marketplace116a;revoke all on schema marketplace116a from public,anon,authenticated,service_role;
create schema watchtower_b;revoke all on schema watchtower_b from public,anon,authenticated,service_role;
create table ironclad69.constituent_snapshots (
 "id" uuid default gen_random_uuid() not null,
 "order_id" uuid not null,
 "line_index" integer not null,
 "component_id" text not null,
 "batch_id" uuid not null,
 "quantity" integer not null,
 "batch_total_minor" bigint not null,
 "batch_quantity" bigint not null,
 "basis" text not null,
 "evidence" text not null,
 "actor" uuid not null,
 "captured_at" timestamp with time zone default clock_timestamp() not null,
 "items_hash" bytea not null,
 constraint "constituent_snapshots_basis_check" CHECK ((basis = ANY (ARRAY['allocated_batch'::text, 'verified_physical_trace'::text]))),
 constraint "constituent_snapshots_batch_id_fkey" FOREIGN KEY (batch_id) REFERENCES ironclad69.batches(id),
 constraint "constituent_snapshots_batch_quantity_check" CHECK ((batch_quantity > 0)),
 constraint "constituent_snapshots_batch_total_minor_check" CHECK (((batch_total_minor >= 0) AND (batch_total_minor <= '1000000000000'::bigint))),
 constraint "constituent_snapshots_component_id_fkey" FOREIGN KEY (component_id) REFERENCES components(id),
 constraint "constituent_snapshots_evidence_check" CHECK (((length(evidence) >= 8) AND (length(evidence) <= 300))),
 constraint "constituent_snapshots_line_index_check" CHECK (((line_index >= 0) AND (line_index <= 99))),
 constraint "constituent_snapshots_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id),
 constraint "constituent_snapshots_order_id_line_index_component_id_batc_key" UNIQUE (order_id, line_index, component_id, batch_id),
 constraint "constituent_snapshots_pkey" PRIMARY KEY (id),
 constraint "constituent_snapshots_quantity_check" CHECK (((quantity >= 1) AND (quantity <= 10000)))
);
alter table ironclad69.constituent_snapshots enable row level security;
revoke all on ironclad69.constituent_snapshots from public,anon,authenticated,service_role;

create table ironclad69.order_average_cost (
 "order_id" uuid not null,
 "items_hash" bytea not null,
 "costs" jsonb not null,
 constraint "order_average_cost_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id),
 constraint "order_average_cost_pkey" PRIMARY KEY (order_id, items_hash)
);
alter table ironclad69.order_average_cost enable row level security;
revoke all on ironclad69.order_average_cost from public,anon,authenticated,service_role;

create table ironclad69.pool_before_change (
 "transaction_id" xid8 not null,
 "component_id" text not null,
 "pool" jsonb not null,
 "captured_at" timestamp with time zone default statement_timestamp() not null,
 constraint "pool_before_change_pkey" PRIMARY KEY (transaction_id, component_id)
);
alter table ironclad69.pool_before_change enable row level security;
revoke all on ironclad69.pool_before_change from public,anon,authenticated,service_role;

create table marketplace116.link (
 "env" text not null,
 "subject" text not null,
 "ref" text not null,
 "order_id" uuid not null,
 "evidence" jsonb not null,
 constraint "link_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id),
 constraint "link_order_id_key" UNIQUE (order_id),
 constraint "link_pkey" PRIMARY KEY (env, subject, ref)
);
alter table marketplace116.link enable row level security;
revoke all on marketplace116.link from public,anon,authenticated,service_role;

create table marketplace116a.buyer_links (
 "order_id" uuid not null,
 "identity_key" text not null,
 constraint "buyer_links_identity_key_check" CHECK ((identity_key ~ '^[0-9a-f]{64}$'::text)),
 constraint "buyer_links_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id),
 constraint "buyer_links_pkey" PRIMARY KEY (order_id, identity_key)
);
alter table marketplace116a.buyer_links enable row level security;
revoke all on marketplace116a.buyer_links from public,anon,authenticated,service_role;

create table marketplace116a.order_archive (
 "order_id" uuid not null,
 "archived_at" timestamp with time zone default clock_timestamp() not null,
 "actor" uuid not null,
 constraint "order_archive_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT,
 constraint "order_archive_pkey" PRIMARY KEY (order_id)
);
alter table marketplace116a.order_archive enable row level security;
revoke all on marketplace116a.order_archive from public,anon,authenticated,service_role;

create table quartermaster79.historical_packaging (
 "order_id" uuid not null,
 "materials" jsonb not null,
 "packaging_minor" bigint,
 "cost_state" text not null,
 "stock_treatment" text not null,
 "postage_minor" bigint,
 "evidence" text not null,
 "actor" uuid not null,
 "recorded_at" timestamp with time zone default now() not null,
 constraint "historical_packaging_check" CHECK (((packaging_minor IS NULL) = (cost_state = 'unknown'::text))),
 constraint "historical_packaging_cost_state_check" CHECK ((cost_state = ANY (ARRAY['confirmed'::text, 'estimated'::text, 'unknown'::text]))),
 constraint "historical_packaging_evidence_check" CHECK (((length(evidence) >= 3) AND (length(evidence) <= 500))),
 constraint "historical_packaging_materials_check" CHECK ((jsonb_typeof(materials) = 'array'::text)),
 constraint "historical_packaging_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id),
 constraint "historical_packaging_packaging_minor_check" CHECK (((packaging_minor >= 0) AND (packaging_minor <= 10000000))),
 constraint "historical_packaging_pkey" PRIMARY KEY (order_id),
 constraint "historical_packaging_postage_minor_check" CHECK (((postage_minor >= 0) AND (postage_minor <= 10000000))),
 constraint "historical_packaging_stock_treatment_check" CHECK ((stock_treatment = ANY (ARRAY['accounted'::text, 'adjust'::text, 'review'::text])))
);
alter table quartermaster79.historical_packaging enable row level security;
revoke all on quartermaster79.historical_packaging from public,anon,authenticated,service_role;

create table watchtower_b.test_orders (
 "order_id" uuid not null,
 "actor" uuid not null,
 "marked_at" timestamp with time zone default clock_timestamp() not null,
 constraint "test_orders_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
 constraint "test_orders_pkey" PRIMARY KEY (order_id)
);
alter table watchtower_b.test_orders enable row level security;
revoke all on watchtower_b.test_orders from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION ironclad69.constituent_immutable()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin raise exception 'Constituent evidence is immutable' using errcode='55000';end $function$;
revoke all on function ironclad69.constituent_immutable() from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION ironclad69.weighted_pool(p_component text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with units as (
    select b.remaining, b.quantity,
      case when b.cost_minor >= 0 and b.quantity > 0 and
        (b.origin <> 'receipt' or (r.id is not null and po.state in ('partial','received')))
        then b.cost_minor end landed_minor
    from ironclad69.batches b
    left join ironclad69.receipts r on r.id=b.receipt_id
    left join ironclad69.purchase_orders po on po.id=r.po_id
    where b.component_id=p_component and b.remaining>0
  )
  select jsonb_build_object('units',coalesce(sum(remaining),0),
    'costedUnits',coalesce(sum(remaining) filter(where landed_minor is not null),0),
    'unitMicro',round(sum(remaining::numeric*landed_minor/nullif(quantity,0))*10000 /
      nullif(sum(remaining) filter(where landed_minor is not null),0)))
  from units
$function$;
revoke all on function ironclad69.weighted_pool(text) from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION ironclad69.constituent_projection(items jsonb, traces jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare item jsonb; part record; trace jsonb; rows jsonb; costs jsonb:='[]'; pos integer:=0; q integer;
 total numeric; used bigint; wanted bigint; part_cost numeric; complete boolean; verified boolean; minor bigint; identity text;
begin
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items)>100 or jsonb_typeof(traces) is distinct from 'array'
  or jsonb_array_length(traces)>1000 or octet_length(traces::text)>500000 then raise exception 'Constituent projection exceeds bounds';end if;
 for item in select value from jsonb_array_elements(items) loop
  if item->>'type' in ('assembly','kit') then
   q:=ironclad69.integer(item->'quantity',1,99);total:=0;complete:=true;verified:=true;
   if jsonb_typeof(item#>'{snapshot,stockRequirements}') is distinct from 'array' or jsonb_array_length(item#>'{snapshot,stockRequirements}') not between 1 and 100 then
    pos:=pos+1;continue;end if;
   for part in select value->>'componentId' component,sum(ironclad69.integer(value->'quantity',1,10000)) quantity
    from jsonb_array_elements(item#>'{snapshot,stockRequirements}') group by value->>'componentId' loop
    wanted:=part.quantity*q;used:=0;part_cost:=0;
    select coalesce(jsonb_agg(value order by value->>'batch_id'),'[]') into rows from jsonb_array_elements(traces)
     where value->>'line_index'=pos::text and value->>'component_id'=part.component;
    for trace in select value from jsonb_array_elements(rows) loop
     used:=used+ironclad69.integer(trace->'quantity',1,10000);
     part_cost:=part_cost+ironclad69.integer(trace->'batch_total_minor',0,1000000000000)::numeric*ironclad69.integer(trace->'quantity',1,10000)/ironclad69.integer(trace->'batch_quantity',1,1000000000);
     if trace->>'basis' is distinct from 'verified_physical_trace' then verified:=false;end if;
    end loop;
    if used<>wanted then complete:=false;end if;
    total:=total+part_cost;
   end loop;
   -- Extra or duplicated identities invalidate attribution instead of silently inflating costs.
   if exists(select from jsonb_array_elements(traces) t where t->>'line_index'=pos::text and not exists
    (select from jsonb_array_elements(item#>'{snapshot,stockRequirements}') p where p->>'componentId'=t->>'component_id')) then complete:=false;end if;
   if complete and total<=1000000000000 then
    minor:=round(total);identity:=encode(sha256(convert_to(items::text||traces::text||pos::text,'UTF8')),'hex');
    costs:=costs||jsonb_build_array(jsonb_build_object('line_index',pos,'component_id',coalesce(item->>'productId',item#>>'{snapshot,assemblyId}',''),
     'quantity',q,'batch_id','constituents:'||identity,'batch_total_minor',minor,'batch_quantity',q,'line_cost_minor',minor,
     'basis',case when verified then 'verified_physical_trace' else 'allocated_batch' end,
     'evidence',case when verified then 'Saved BOM and immutable constituent batch trace' else 'Saved BOM and recorded batch allocation; physical trace unverified' end));
   end if;
  end if;
  pos:=pos+1;
 end loop;
 return costs;
end $function$;
revoke all on function ironclad69.constituent_projection(jsonb, jsonb) from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION ironclad69.average_order_lines(p_items jsonb, p_transaction xid8, p_estimate boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare item jsonb; part jsonb; parts jsonb; rate jsonb; ordinal integer:=0; units integer; 
 line_cost numeric; part_units integer; identifier text; component text; complete boolean; result jsonb:='[]';
begin
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)>100 then return result;end if;
 for item in select value from jsonb_array_elements(p_items) loop
  identifier:=coalesce(item->>'productId',item#>>'{snapshot,componentId}',item#>>'{snapshot,assemblyId}');
  units:=case when item->>'quantity' ~ '^[1-9][0-9]{0,3}$' then (item->>'quantity')::int end;
  parts:=item#>'{snapshot,stockRequirements}';
  if parts is null and item->>'type'='component' then
   parts:=jsonb_build_array(jsonb_build_object('componentId',identifier,'quantity',1));
  end if;
  if units is not null and identifier is not null and jsonb_typeof(parts)='array' and jsonb_array_length(parts) between 1 and 100 then
   line_cost:=0;complete:=true;
   for part in select value from jsonb_array_elements(parts) loop
    component:=part->>'componentId';
    part_units:=case when part->>'quantity' ~ '^[1-9][0-9]{0,3}$' then (part->>'quantity')::int end;
    if p_estimate then
     rate:=ironclad69.weighted_pool(component);
    else
     select pool into rate from ironclad69.pool_before_change where transaction_id=p_transaction and component_id=component;
    end if;
    if part_units is null or rate->>'unitMicro' is null or (not p_estimate and rate->>'units'<>rate->>'costedUnits') then
     complete:=false;exit;
    end if;
    line_cost:=line_cost+(rate->>'unitMicro')::numeric*part_units;
   end loop;
   if complete and line_cost between 0 and 1000000000000 then
    result:=result||jsonb_build_array(jsonb_build_object('line_index',ordinal,'component_id',identifier,'quantity',units,'unit_micro',line_cost));
   end if;
  end if;
  ordinal:=ordinal+1;
 end loop;
 return result;
end $function$;
revoke all on function ironclad69.average_order_lines(jsonb, xid8, boolean) from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.ironclad69_cost_read(p_order uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
declare a uuid:=ironclad69.actor();o public.orders%rowtype;outcome jsonb;traces jsonb;derived jsonb;h record;p record;
begin
 select * into o from public.orders where id=p_order;
 if not found then return '[]';end if;
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into outcome from (
  select line_index,component_id,batch_id,quantity,batch_total_minor,batch_quantity,line_cost_minor,basis,evidence
   from ironclad69.cost_snapshots where order_id=p_order order by line_index limit 100)x;
 select coalesce(jsonb_agg(to_jsonb(x)),'[]') into traces from (
  select line_index,component_id,batch_id,quantity,batch_total_minor,batch_quantity,basis
   from ironclad69.constituent_snapshots where order_id=p_order and items_hash=sha256(convert_to(o.items::text,'UTF8')) order by line_index,component_id,batch_id limit 1001)x;
 if jsonb_array_length(traces)>1000 then raise exception 'Constituent history exceeds bounds';end if;
 -- UNITY is optional: never force a payment runtime installation for financial evidence.
 -- Existing accepted provenance is an allocated accounting basis, not physical batch proof.
 if to_regclass('dominion79.provenance') is not null and o.payment_status in ('paid','partially_refunded','refunded') then
  for p in execute $q$
   with wanted as (
    select ordinality-1 line_index,i->>'productId' product,
     coalesce(i->'snapshot'->'stockRequirements',jsonb_build_array(jsonb_build_object('componentId',i->>'productId','quantity',1))) parts,(i->>'quantity')::bigint units
     from public.orders o,jsonb_array_elements(o.items) with ordinality t(i,ordinality) where o.id=$1),
   flat as (select line_index,part->>'componentId' component_id,sum((part->>'quantity')::bigint*units) quantity from wanted,jsonb_array_elements(parts) part group by 1,2),
   totals as (select component_id,sum(quantity) quantity from flat group by 1)
   select f.line_index::int,f.component_id,f.quantity,t.quantity total_quantity,p.batches,coalesce((select sum(z.quantity) from flat z where z.component_id=f.component_id and z.line_index<f.line_index),0) before_quantity
    from flat f join totals t using(component_id) join dominion79.provenance p on p.order_id=$1 and p.component_id=f.component_id and p.quantity=t.quantity
    join dominion79.holds h on h.order_id=p.order_id and h.state='consumed' and h.order_items_hash=sha256(convert_to($2::jsonb::text,'UTF8'))
  $q$ using p_order,o.items loop
   if not exists(select from jsonb_array_elements(traces) t where (t->>'line_index')::int=p.line_index and t->>'component_id'=p.component_id)
    and jsonb_typeof(p.batches)='array' and jsonb_array_length(p.batches) between 1 and 250
    and not exists(select from jsonb_array_elements(p.batches) b where b->'batchCostMinor'='null' or not b?'batchCostMinor' or b->>'basis' is distinct from 'estimated-batch')
    and (select sum((b->>'quantity')::bigint) from jsonb_array_elements(p.batches)b)=p.total_quantity then
    -- Cumulative minor-unit allocation reconciles all lines to the frozen consumed total.
    select jsonb_build_array(jsonb_build_object('line_index',p.line_index,'component_id',p.component_id,'batch_id','unity-consumption',
     'quantity',p.quantity,'batch_total_minor',floor(round(sum((b->>'batchCostMinor')::numeric*(b->>'quantity')::numeric/(b->>'batchUnits')::numeric))*(p.before_quantity+p.quantity)/p.total_quantity)
      -floor(round(sum((b->>'batchCostMinor')::numeric*(b->>'quantity')::numeric/(b->>'batchUnits')::numeric))*p.before_quantity/p.total_quantity),
     'batch_quantity',p.quantity,'basis','allocated_batch')) into derived from jsonb_array_elements(p.batches)b;
    traces:=traces||derived;
   end if;
  end loop;
 end if;
 if o.currency='GBP' then outcome:=outcome||ironclad69.constituent_projection(o.items,traces);end if;
 if octet_length(outcome::text)>100000 or jsonb_array_length(outcome)>100 then raise exception 'Cost response exceeds bounds';end if;
 return outcome;
end $function$;
revoke all on function public.ironclad69_cost_read(uuid) from public,anon,authenticated,service_role;
grant execute on function public.ironclad69_cost_read(uuid) to authenticated;

CREATE TRIGGER immutable BEFORE DELETE OR UPDATE ON ironclad69.constituent_snapshots FOR EACH ROW EXECUTE FUNCTION ironclad69.constituent_immutable();

-- E3 isolated transaction additions. Not a hosted migration.
do $$begin if current_database()<>'postgres' then raise exception 'Hosted staging database required';end if;
if md5(pg_get_functiondef('public.command63_financial_save(uuid,bigint,text,uuid,jsonb)'::regprocedure))<>'e7226e9772be861465e0cd7f9b377f59' then raise exception 'unexpected prior save';end if;
if to_regprocedure('public.command63_financial_evidence(uuid)') is not null or to_regprocedure('eclipse_finance.check_recorded_costs(uuid,jsonb)') is not null then raise exception 'unexpected existing evidence dependency';end if;end$$;
create table watchtower_b.test_order_audit(id bigint generated always as identity primary key,order_id uuid not null,order_reference text not null,actor uuid not null,action text not null constraint test_order_audit_action_check check(action in ('mark','unmark')),recorded_at timestamptz not null default clock_timestamp());
alter table watchtower_b.test_order_audit enable row level security;
revoke all on watchtower_b.test_order_audit from public,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.command63_financial_evidence(p_order_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
declare
 actor uuid:=public.command63_finance_actor();
 o public.orders%rowtype;
 k quartermaster79.packing%rowtype;
 p quartermaster79.postage_evidence%rowtype;
 h quartermaster79.historical_packaging%rowtype;
 result jsonb; acquisition_rows jsonb; estimate_rows jsonb;
begin
 select * into o from public.orders where id=p_order_id;
 if not found or (o.sales_channel='WEBSITE' and (o.paid_at is null or o.stripe_payment_intent_id is null or o.payment_status not in ('paid','partially_refunded','refunded'))) then
  raise exception 'A recorded external sale or verified website payment is required' using errcode='22023';
 end if;
 select * into k from quartermaster79.packing where order_id=p_order_id and state='packed';
 select * into p from quartermaster79.postage_evidence where order_id=p_order_id;
 select * into h from quartermaster79.historical_packaging where order_id=p_order_id;

 begin
  acquisition_rows:=public.ironclad69_cost_read(p_order_id);
 exception when others then
  acquisition_rows:='[]'::jsonb;
 end;
 begin
  estimate_rows:=ironclad69.average_order_lines(o.items,null,true);
 exception when others then
  estimate_rows:='[]'::jsonb;
 end;
 result:=jsonb_build_object('version',1,'orderId',p_order_id,'orderBasisHash',public.command63_finance_basis(o),
  'acquisition',acquisition_rows,
  'weighted',(select costs from ironclad69.order_average_cost where order_id=o.id and items_hash=sha256(convert_to(o.items::text,'UTF8'))),
  'estimate',estimate_rows,
  'packaging',case when k.actual_material_minor is not null then jsonb_build_object('minor',k.actual_material_minor,'state','confirmed',
    'source','QUARTERMASTER packing '||k.order_id||' batch '||k.purchase_id)
   when h.packaging_minor is not null then jsonb_build_object('minor',h.packaging_minor,'state',h.cost_state,
     'source','QUARTERMASTER historical packaging '||h.order_id) else null end,
  'shipping',case when p.minor is not null then jsonb_build_object('minor',p.minor,'state','confirmed','source','QUARTERMASTER postage '||p.id)
   when h.postage_minor is not null then jsonb_build_object('minor',h.postage_minor,'state','confirmed',
     'source','QUARTERMASTER historical postage '||h.order_id) else null end);
 if octet_length(result::text)>120000 then raise exception 'Order cost evidence exceeds bounds';end if;
 return result;
end $function$;
revoke all on function public.command63_financial_evidence(uuid) from public,anon,authenticated,service_role;
grant execute on function public.command63_financial_evidence(uuid) to authenticated;
CREATE OR REPLACE FUNCTION eclipse_finance.check_recorded_costs(p_order uuid, p_document jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare evidence jsonb; prior jsonb; key text; proposed jsonb; current_row jsonb;
begin
 select document into prior from public.order_financial_records where order_id=p_order;
 for key in select unnest(array['packaging','shipping']) loop
  proposed:=p_document->'costs'->key;
  if proposed is not distinct from prior->'costs'->key then continue;end if;
  if (key='packaging' and proposed->>'source' like 'QUARTERMASTER packing %')
    or (key='shipping' and proposed->>'source' like 'QUARTERMASTER postage %')
    or (key='packaging' and proposed->>'source' like 'QUARTERMASTER historical packaging %')
    or (key='shipping' and proposed->>'source' like 'QUARTERMASTER historical postage %') then
   -- Lock the mutable source records through the save to prevent racing corrections.
   perform 1 from quartermaster79.packing where order_id=p_order for share;
   perform 1 from quartermaster79.postage_evidence where order_id=p_order for share;
   perform 1 from quartermaster79.historical_packaging where order_id=p_order for share;
   if evidence is null then evidence:=public.command63_financial_evidence(p_order);end if;
   current_row:=evidence->key;
   if proposed is distinct from current_row then
    raise exception 'Recorded fulfilment evidence changed. Reload before saving.' using errcode='40001';
   end if;
  end if;
 end loop;
end $function$;
revoke all on function eclipse_finance.check_recorded_costs(uuid,jsonb) from public,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.command63_financial_save(p_order_id uuid, p_expected_revision bigint, p_order_basis_hash text, p_request_id uuid, p_document jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
 SET lock_timeout TO '1s'
 SET statement_timeout TO '5s'
AS $function$
declare actor uuid:=public.command63_finance_actor();o public.orders%rowtype;f public.order_financial_records%rowtype;r public.order_financial_requests%rowtype;digest text;basis text;v_result jsonb;prior jsonb;inserted integer;next_revision bigint;
begin
 if p_request_id is null or p_order_id is null or p_expected_revision is null or p_expected_revision not between 0 and 999999999 or p_order_basis_hash is null or p_order_basis_hash!~'^[a-f0-9]{64}$' or p_document is null or octet_length(convert_to(p_document::text,'UTF8'))>32768 then raise exception 'Invalid financial mutation identity or bounds' using errcode='22023';end if;
 digest:=encode(sha256(convert_to(jsonb_build_object('order',p_order_id,'expectedRevision',p_expected_revision,'orderBasis',p_order_basis_hash,'document',p_document)::text,'UTF8')),'hex');
 insert into public.order_financial_requests(actor_id,request_id,order_id,payload_hash) values(actor,p_request_id,p_order_id,digest) on conflict(actor_id,request_id) do nothing;get diagnostics inserted=row_count;
 if inserted=0 then
  select * into r from public.order_financial_requests where actor_id=actor and request_id=p_request_id for update;
  if r.payload_hash is distinct from digest or r.order_id is distinct from p_order_id then raise exception 'Financial request identity was reused with different inputs' using errcode='22023';end if;
  if r.result is null then raise exception 'Financial request outcome is unresolved' using errcode='40001';end if;
  return r.result||jsonb_build_object('idempotent',true);
 end if;
 select * into o from public.orders where id=p_order_id for share;
 if not found or (o.sales_channel='WEBSITE' and (o.paid_at is null or o.stripe_payment_intent_id is null or o.payment_status not in ('paid','partially_refunded','refunded'))) then raise exception 'A recorded external sale or verified website payment is required' using errcode='22023';end if;
 perform eclipse_finance.check_recorded_costs(p_order_id,p_document);perform public.command63_finance_validate(p_document,o.items,o.currency);basis:=public.command63_finance_basis(o);
 select * into f from public.order_financial_records where order_id=p_order_id for update;
 if basis<>p_order_basis_hash then v_result:=jsonb_build_object('version',1,'outcome','order-conflict','orderId',p_order_id,'requestId',p_request_id,'revision',coalesce(f.revision,0),'orderBasisHash',basis);
 elsif f.order_id is not null and f.revision<>p_expected_revision or f.order_id is null and p_expected_revision<>0 then v_result:=jsonb_build_object('version',1,'outcome','conflict','orderId',p_order_id,'requestId',p_request_id,'revision',coalesce(f.revision,0),'orderBasisHash',basis);
 elsif f.order_id is not null and f.document=p_document and f.order_basis_hash=basis then v_result:=jsonb_build_object('version',1,'outcome','committed','unchanged',true,'orderId',p_order_id,'requestId',p_request_id,'revision',f.revision,'orderBasisHash',basis,'updatedAt',f.updated_at,'updatedBy',actor,'document',f.document);
 else
  if f.order_id is null then
   insert into public.order_financial_records(order_id,revision,document,order_basis_hash,updated_by) values(p_order_id,1,p_document,basis,actor) on conflict(order_id) do nothing returning * into f;get diagnostics inserted=row_count;
   if inserted=0 then select * into f from public.order_financial_records where order_id=p_order_id for update;v_result:=jsonb_build_object('version',1,'outcome','conflict','orderId',p_order_id,'requestId',p_request_id,'revision',f.revision,'orderBasisHash',basis);else next_revision:=1;prior:=null;end if;
  else
   prior:=f.document;next_revision:=f.revision+1;
   update public.order_financial_records set revision=next_revision,document=p_document,order_basis_hash=basis,updated_at=clock_timestamp(),updated_by=actor where order_id=p_order_id and revision=p_expected_revision returning * into f;
   if not found then raise exception 'Financial revision changed' using errcode='40001';end if;
  end if;
  if v_result is null then
   insert into public.order_financial_revisions(order_id,revision,actor_id,request_id,before_document,after_document,order_basis_hash) values(p_order_id,next_revision,actor,p_request_id,prior,p_document,basis);
   v_result:=jsonb_build_object('version',1,'outcome','committed','unchanged',false,'orderId',p_order_id,'requestId',p_request_id,'revision',next_revision,'orderBasisHash',basis,'updatedAt',f.updated_at,'updatedBy',actor,'document',p_document);
  end if;
 end if;
 update public.order_financial_requests set result=v_result||jsonb_build_object('idempotent',false) where actor_id=actor and request_id=p_request_id;
 return v_result||jsonb_build_object('idempotent',false);
end;$function$;
revoke all on function public.command63_financial_save(uuid,bigint,text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.command63_financial_save(uuid,bigint,text,uuid,jsonb) to authenticated;


create or replace function public.watchtower_b_test_orders(p_action text,p_order uuid default null,p_confirmation text default null)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='6s' set lock_timeout='2s' as $$
declare actor_id uuid:=auth.uid(); o public.orders%rowtype; changed boolean;
begin
 if actor_id is null or not exists(select 1 from public.admin_members where user_id=actor_id)
 then raise exception 'Admin required' using errcode='42501'; end if;
 if p_action='list' then
  return coalesce((select jsonb_agg(order_id order by order_id) from watchtower_b.test_orders),'[]'::jsonb);
 end if;
 if p_action is null or p_action not in ('mark','unmark') then
  raise exception 'Unsupported action' using errcode='22023'; end if;
 select * into o from public.orders where id=p_order for update;
 if not found then raise exception 'Order unavailable' using errcode='22023'; end if;
 if p_confirmation is distinct from o.reference then raise exception 'Confirm the exact order reference' using errcode='22023'; end if;
 if p_action='mark' then
  if o.sales_channel is null or o.sales_channel::text not in ('DIRECT','WEBSITE') or exists(select 1 from marketplace116.link where order_id=o.id)
   or exists(select 1 from marketplace116a.buyer_links where order_id=o.id) then
   raise exception 'External commercial orders cannot be classified as tests' using errcode='22023'; end if;
  insert into watchtower_b.test_orders(order_id,actor) values(o.id,actor_id) on conflict do nothing;
  changed:=found;
 else
  delete from watchtower_b.test_orders where order_id=o.id;
  changed:=found;
 end if;
 if changed then
  insert into watchtower_b.test_order_audit(order_id,order_reference,actor,action)
  values(o.id,o.reference,actor_id,p_action);
 end if;
 return jsonb_build_object('test',p_action='mark','changed',changed);
end $$;
revoke all on function public.watchtower_b_test_orders(text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.watchtower_b_test_orders(text,uuid,text) to authenticated;

CREATE FUNCTION eclipse_finance.nexus_b1_calc(p_document jsonb, p_items jsonb, p_currency text)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare row jsonb; original jsonb; fee jsonb; cost jsonb; i integer:=0; ids text[]:='{}'; refs text[]:='{}'; ref text; category text; k text; method text; state text; n numeric; q bigint; unit numeric; line_discount numeric; products numeric:=0; cogs numeric:=0; known_cogs boolean:=true; order_discount numeric:=0; postage numeric; actual numeric; pass numeric; seller_gross numeric; fees numeric:=0; fulfilment numeric:=0; refunds numeric:=0; adjustments numeric:=0; return_credit numeric:=0; seller_tax numeric:=0; rate numeric; fee_amount numeric; base numeric; source text; stock_basis text;
 missing text[]:='{}'; estimates text[]:='{}'; conflicts text[]:='{}';
 categories jsonb:='{}'; charges jsonb:='[]'; components jsonb:='{}';
 gross numeric; revenue numeric; direct numeric; profit numeric; delta numeric; settlement_expected numeric;
 fee_known boolean:=true; revenue_known boolean:=true; credit_known boolean:=true;
begin
 perform public.command63_finance_keys(p_document,array['policyVersion','currency','paymentBreakdownBasis','actualPaidMinor','postageMinor','marketplaceTaxMinor','marketplaceTaxState','marketplaceTaxSource','discount','lines','fees','feesComplete','costs','tax','adjustments','settlement','returnCostCredit','provenance','fulfilmentSnapshot']);
 perform eclipse_finance.valid_snapshot(p_document);
 if octet_length(convert_to(p_document::text,'UTF8'))>32768 or p_document->>'policyVersion' is distinct from 'marketplace-contribution-v2' or p_document->>'currency' is distinct from p_currency or p_currency<>'GBP' or coalesce(p_document->>'paymentBreakdownBasis','') not in ('customer_gross','seller_net','unreviewed') then raise exception 'Financial version, currency, amount basis or size mismatch' using errcode='22023';end if;
 if jsonb_typeof(p_document->'lines') is distinct from 'array' or jsonb_array_length(p_document->'lines') not between 1 and 10 or jsonb_array_length(p_document->'lines')<>jsonb_array_length(p_items) then raise exception 'Financial lines must retain the existing order identities' using errcode='22023';end if;
 for row in select value from jsonb_array_elements(p_document->'lines') loop
  perform public.command63_finance_keys(row,array['id','label','productId','quantity','unitPriceMinor','priceBasis','discountMinor','unitCostMicro','costState','costSource','costProvenance']);original:=p_items->i;
  if row->>'id' is distinct from 'line-'||i::text or row->>'productId' is distinct from coalesce(original->>'productId',original#>>'{snapshot,componentId}',original#>>'{snapshot,assemblyId}','') then raise exception 'Financial line identity changed' using errcode='22023';end if;
  perform public.command63_finance_text(row->'label',500,false);q:=public.command63_finance_number(row->'quantity');
  if q not between 1 and 99 or q::text is distinct from original->>'quantity' then raise exception 'Financial edits cannot change sold stock quantities' using errcode='22023';end if;
  unit:=public.command63_finance_number(row->'unitPriceMinor');line_discount:=public.command63_finance_number(coalesce(row->'discountMinor','0'::jsonb));
  if coalesce(row->>'priceBasis','') not in ('net','before_discount') or unit*q>1000000000000 or row->>'priceBasis'='before_discount' and line_discount>unit*q then raise exception 'Invalid financial selling-price basis' using errcode='22023';end if;
  products:=products+unit*q-case when row->>'priceBasis'='before_discount' then line_discount else 0 end;
  perform public.command63_finance_evidence(row->'costState',row->'costSource');n:=public.command63_finance_number(row->'unitCostMicro',true,false,true);
  if n is null or row->>'costState'='unknown' then known_cogs:=false;missing:=array_append(missing,'Acquisition '||i);else cogs:=cogs+round(n*q/10000);end if;
  if row?'costProvenance' and row->'costProvenance'<>'null'::jsonb then
   cost:=row->'costProvenance';perform public.command63_finance_keys(cost,array['basis','purchaseReference','acquiredAt','originalCurrency','originalUnitCostMicro','gbpPerOriginalRateMicro','exchangeRateSource','notes']);stock_basis:=public.command63_finance_text(cost->'basis',40,true);
   if stock_basis not in ('unknown','current_estimate','assembly_estimate','historical_snapshot','manual_evidenced') or row->>'costState'='confirmed' and stock_basis in ('unknown','current_estimate','assembly_estimate') then raise exception 'Current reference costs cannot be confirmed historical COGS' using errcode='22023';end if;
   perform public.command63_finance_text(cost->'purchaseReference',300,false);perform public.command63_finance_text(cost->'notes',1000,false);source:=public.command63_finance_text(cost->'acquiredAt',10,false);if source is not null and source<>'' then if source!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Invalid acquisition date' using errcode='22023';end if;perform source::date;end if;
   source:=public.command63_finance_text(cost->'originalCurrency',3,false);if source is not null and source not in ('GBP','EUR','USD') then raise exception 'Unsupported historical acquisition currency' using errcode='22023';end if;
   perform public.command63_finance_number(cost->'originalUnitCostMicro',true,false,true);n:=public.command63_finance_number(cost->'gbpPerOriginalRateMicro',true,false,true);
   if source in ('EUR','USD') and (n is null or n<=0) then raise exception 'Historical exchange-rate provenance is required' using errcode='22023';end if;
   perform public.command63_finance_text(cost->'exchangeRateSource',300,source in ('EUR','USD'));
  end if;
  if row->>'costState'='estimated' then estimates:=array_append(estimates,'Acquisition '||i);end if;
  i:=i+1;
 end loop;
 perform public.command63_finance_keys(p_document->'discount',array['kind','minor','percentage']);method:=p_document#>>'{discount,kind}';
 if method not in ('none','manual','percent','included') or method is null then raise exception 'Unsupported order discount' using errcode='22023';end if;
 if method in ('manual','included') then n:=public.command63_finance_number(coalesce(p_document#>'{discount,minor}','0'::jsonb));if method='manual' then order_discount:=n;end if;end if;
 if method='percent' then source:=public.command63_finance_text(p_document#>'{discount,percentage}',24,true);if source!~'^[0-9]+([.][0-9]{1,4})?$' or source::numeric>100 then raise exception 'Invalid discount percentage' using errcode='22023';end if;order_discount:=round(products*source::numeric/100);end if;
 if order_discount>products or products>1000000000000 or cogs>1000000000000 then raise exception 'Financial line totals exceed supported bounds' using errcode='22023';end if;products:=products-order_discount;
 postage:=public.command63_finance_number(p_document->'postageMinor');actual:=public.command63_finance_number(p_document->'actualPaidMinor',true);pass:=public.command63_finance_number(p_document->'marketplaceTaxMinor',true);perform public.command63_finance_evidence(p_document->'marketplaceTaxState',p_document->'marketplaceTaxSource');
 if products+postage>1000000000000 or pass>actual or p_document->>'paymentBreakdownBasis'='customer_gross' and pass>products+postage then raise exception 'Invalid gross payment/pass-through amounts' using errcode='22023';end if;
 seller_gross:=case when actual is not null then actual-coalesce(pass,0) when p_document->>'paymentBreakdownBasis'='customer_gross' then products+postage-coalesce(pass,0) else products+postage end;
 gross:=case p_document->>'paymentBreakdownBasis' when 'customer_gross' then products+postage when 'seller_net' then products+postage+pass end;
 if actual is null or gross is null then estimates:=array_append(estimates,'Payment basis');end if;
 if actual<>gross then conflicts:=array_append(conflicts,'Payment breakdown differs');end if;
 if pass is null and actual=gross and p_document->>'paymentBreakdownBasis'='customer_gross' then
  estimates:=array_append(estimates,'Assumes no unrecorded pass-through');
 elsif pass is null or p_document->>'marketplaceTaxState'='unknown' then
  revenue_known:=false; missing:=array_append(missing,'Marketplace pass-through');
 elsif p_document->>'marketplaceTaxState'='estimated' then estimates:=array_append(estimates,'Estimated pass-through'); end if;
 if p_document->>'feesComplete' is distinct from 'true' then fee_known:=false;missing:=array_append(missing,'Incomplete fees');end if;
 if jsonb_typeof(p_document->'fees') is distinct from 'array' or jsonb_array_length(p_document->'fees')>50 or jsonb_typeof(p_document->'feesComplete') is distinct from 'boolean' then raise exception 'Invalid financial fee collection' using errcode='22023';end if;
 for fee in select value from jsonb_array_elements(p_document->'fees') loop
  perform public.command63_finance_keys(fee,array['id','category','direction','method','actualMinor','amountMinor','percentage','base','baseMinor','state','source','chargeReference','includes','reverses']);ref:=public.command63_finance_text(fee->'id',120,true);
  if ref=any(ids) then raise exception 'Duplicate financial fee identity' using errcode='22023';end if;ids:=array_append(ids,ref);
  category:=public.command63_finance_text(fee->'category',30,true);method:=public.command63_finance_text(fee->'method',20,true);
  if category not in ('marketplace','payment','advertising','conversion','regulatory','other') or coalesce(fee->>'direction','') not in ('charge','credit') or method not in ('fixed','percentage') then raise exception 'Unsupported financial fee type' using errcode='22023';end if;
  perform public.command63_finance_evidence(fee->'state',fee->'source');fee_amount:=public.command63_finance_number(fee->'actualMinor',true);n:=public.command63_finance_number(fee->'amountMinor',true);base:=public.command63_finance_number(fee->'baseMinor',true);
  source:=public.command63_finance_text(fee->'percentage',24,false);if source is not null and source<>'' and (source!~'^[0-9]+([.][0-9]{1,4})?$' or source::numeric>1000) then raise exception 'Invalid fee estimate percentage' using errcode='22023';end if;
  if fee_amount is null and method='fixed' then fee_amount:=n;end if;
  if fee_amount is null and method='percentage' and source is not null and source<>'' then
   if coalesce(fee->>'base','') not in ('products','seller_gross','custom') then raise exception 'Choose an explicit fee percentage base' using errcode='22023';end if;
   base:=case fee->>'base' when 'products' then products when 'seller_gross' then seller_gross else base end;if base is null then raise exception 'Custom fee base is missing' using errcode='22023';end if;fee_amount:=round(base*source::numeric/100);
  end if;
  if fee_amount>1000000000000 then raise exception 'Fee estimate exceeds supported bounds' using errcode='22023';end if;
  if fee->>'state'<>'unknown' and fee_amount is not null then fees:=fees+fee_amount*case when fee->>'direction'='credit' then -1 else 1 end;end if;
  if fee->>'state'='unknown' or fee_amount is null then
   fee_known:=false;missing:=array_append(missing,'Fee '||ref);fee_amount:=null;
  else
   if fee->>'state'='estimated' or (method='percentage' and fee->>'actualMinor' is null) then estimates:=array_append(estimates,'Fee '||ref);end if;
   if fee->>'direction'='credit' then fee_amount:=-fee_amount;end if;
   categories:=categories||jsonb_build_object(category,coalesce((categories->>category)::numeric,0)+fee_amount);
  end if;
  charges:=charges||jsonb_build_array(jsonb_build_object('id',ref,'minor',fee_amount));
  ref:=public.command63_finance_text(fee->'chargeReference',150,false);if ref is not null and ref<>'' then ref:=lower(btrim(ref));if ref='' or ref=any(refs) then raise exception 'Duplicate marketplace charge reference' using errcode='22023';end if;refs:=array_append(refs,ref);end if;
  if fee?'includes' then if jsonb_typeof(fee->'includes')<>'array' or jsonb_array_length(fee->'includes')>5 then raise exception 'Invalid combined fee inclusions' using errcode='22023';end if;
   if (select count(*) from jsonb_array_elements_text(fee->'includes'))<>(select count(distinct value) from jsonb_array_elements_text(fee->'includes')) then raise exception 'Duplicate combined fee inclusion' using errcode='22023';end if;
   for k in select value from jsonb_array_elements_text(fee->'includes') loop
    if k=category or k not in ('marketplace','payment','advertising','conversion','regulatory','other') or exists(select 1 from jsonb_array_elements(p_document->'fees') other where other->>'id'<>fee->>'id' and other->>'category'=k and other->>'direction'='charge') then raise exception 'Combined marketplace fee would double-count a charge' using errcode='22023';end if;
   end loop;
  end if;
  ref:=public.command63_finance_text(fee->'reverses',120,false);if ref is not null and ref<>'' and (fee->>'direction'<>'credit' or not exists(select 1 from jsonb_array_elements(p_document->'fees') other where other->>'id'=ref and other->>'direction'='charge')) then raise exception 'Fee reversal must identify its original charge' using errcode='22023';end if;
 end loop;
 perform public.command63_finance_keys(p_document->'costs',array['shipping','packaging','other','labour']);
 foreach k in array array['shipping','packaging','other','labour'] loop
  cost:=p_document->'costs'->k;if k='labour' and (cost is null or cost->>'state'='excluded') then continue;end if;
  perform public.command63_finance_keys(cost,array['minor','state','source']);perform public.command63_finance_evidence(cost->'state',cost->'source');n:=public.command63_finance_number(cost->'minor',true);if n is not null and cost->>'state'<>'unknown' then fulfilment:=fulfilment+n;
   if cost->>'state'='estimated' then estimates:=array_append(estimates,k);end if;
  elsif k='other' and n is null and coalesce(cost->>'source','')='' then n:=0;
  else missing:=array_append(missing,k);n:=null;end if;
  components:=components||jsonb_build_object(k,n);
 end loop;
 perform public.command63_finance_keys(p_document->'tax',array['state','minor','source']);state:=p_document#>>'{tax,state}';if coalesce(state,'') not in ('unreviewed','not_applicable','confirmed') then raise exception 'Seller tax review is required' using errcode='22023';end if;
 n:=public.command63_finance_number(p_document#>'{tax,minor}',state<>'confirmed');perform public.command63_finance_text(p_document#>'{tax,source}',300,state='confirmed');if state='confirmed' then seller_tax:=n;elsif state='unreviewed' then estimates:=array_append(estimates,'Tax unreviewed');end if;
 if jsonb_typeof(p_document->'adjustments') is distinct from 'array' or jsonb_array_length(p_document->'adjustments')>50 then raise exception 'Invalid financial adjustments' using errcode='22023';end if;ids:='{}';
 for row in select value from jsonb_array_elements(p_document->'adjustments') loop
  perform public.command63_finance_keys(row,array['id','kind','minor','state','source']);ref:=public.command63_finance_text(row->'id',120,true);if ref=any(ids) then raise exception 'Duplicate adjustment identity' using errcode='22023';end if;ids:=array_append(ids,ref);
  if coalesce(row->>'kind','') not in ('refund','revenue') then raise exception 'Unsupported financial adjustment' using errcode='22023';end if;
  perform public.command63_finance_evidence(row->'state',row->'source');n:=public.command63_finance_number(row->'minor',false,row->>'kind'='revenue');if row->>'state'<>'unknown' then if row->>'state'='estimated' then estimates:=array_append(estimates,'Adjustment');end if;
  if row->>'kind'='refund' then refunds:=refunds+n;else adjustments:=adjustments+n;end if;else revenue_known:=false;missing:=array_append(missing,'Adjustment');end if;
 end loop;
 if p_document?'returnCostCredit' and p_document->'returnCostCredit'<>'null'::jsonb then row:=p_document->'returnCostCredit';perform public.command63_finance_keys(row,array['minor','state','source']);perform public.command63_finance_evidence(row->'state',row->'source');n:=public.command63_finance_number(row->'minor',true);if n is not null and row->>'state'<>'unknown' then return_credit:=n;if row->>'state'='estimated' then estimates:=array_append(estimates,'Return');end if;
 else credit_known:=false;missing:=array_append(missing,'Return credit');end if;if known_cogs and return_credit>cogs then raise exception 'Return cost credit exceeds recorded COGS' using errcode='22023';end if;end if;
 if abs(fees)>1000000000000 or fulfilment>1000000000000 or refunds>1000000000000 or abs(adjustments)>1000000000000 or abs(seller_gross-refunds+adjustments-seller_tax)>1000000000000 or abs(cogs-return_credit+fees+fulfilment)>1000000000000 then raise exception 'Financial aggregate exceeds supported bounds' using errcode='22023';end if;
 if p_document?'settlement' and p_document->'settlement'<>'null'::jsonb then row:=p_document->'settlement';perform public.command63_finance_keys(row,array['minor','state','source','adjustmentMinor','adjustmentSource']);n:=public.command63_finance_number(row->'minor',true);if n is not null then perform public.command63_finance_evidence(row->'state',row->'source');base:=public.command63_finance_number(coalesce(row->'adjustmentMinor','0'::jsonb),false,true);perform public.command63_finance_text(row->'adjustmentSource',300,base<>0);if row->>'state'<>'confirmed' then estimates:=array_append(estimates,'Settlement');end if;
 if fee_known and revenue_known then
  settlement_expected:=seller_gross-refunds+adjustments-fees+base;
  delta:=n-settlement_expected;
  if delta<>0 then conflicts:=array_append(conflicts,'Settlement differs');end if;
 end if;
 if abs(seller_gross-refunds+adjustments-fees+base)>1000000000000 then raise exception 'Settlement exceeds supported bounds' using errcode='22023';end if;end if;end if;
 if p_document?'provenance' and p_document->'provenance'<>'null'::jsonb then row:=p_document->'provenance';perform public.command63_finance_keys(row,array['notes','reconciliationReference']);perform public.command63_finance_text(row->'notes',1000,false);perform public.command63_finance_text(row->'reconciliationReference',300,false);end if;
if revenue_known then revenue:=seller_gross-refunds+adjustments-seller_tax;end if;
 direct:=cogs-return_credit+fees+fulfilment;
 if cardinality(missing)=0 and cardinality(conflicts)=0 then profit:=revenue-direct;end if;
 return jsonb_build_object('productRevenueMinor',products,'orderDiscountMinor',order_discount,'grossCustomerPaymentMinor',actual,
 'expectedGrossMinor',gross,'marketplaceTaxMinor',pass,'sellerRevenueMinor',revenue+seller_tax,'netRevenueMinor',revenue,
 'settlementExpectedMinor',settlement_expected,'settlementDifferenceMinor',delta,'settlementActualMinor',p_document#>'{settlement,minor}',
 'refundMinor',refunds,'fees',charges,'knownFeesMinor',fees,'feesByCategory',categories,'feesMinor',case when fee_known then fees end,
 'fulfilmentCosts',components,'cogsMinor',case when known_cogs and credit_known then cogs-return_credit end,
 'directCostsMinor',case when cardinality(missing)=0 then direct end,
 'contributionMinor',profit,'marginBps',case when revenue>0 then round(profit*10000/revenue) end,
 'partialMinor',case when cardinality(missing)>0 and cardinality(conflicts)=0 then revenue-direct end,
 'unknown',missing,'provisional',estimates,'conflicts',conflicts);
end;$function$;
-- Internal functions run only within the authenticated read facade.
revoke all on function eclipse_finance.nexus_b1_calc(jsonb,jsonb,text) from public, anon, authenticated, service_role;

create function eclipse_finance.nexus_b1_row(o public.orders) returns jsonb
language plpgsql stable set search_path='' as $$
declare
 f public.order_financial_records%rowtype;
 basis text:=public.command63_finance_basis(o);
 classified boolean:=exists(select from watchtower_b.test_orders where order_id=o.id);
 archived boolean:=exists(select from marketplace116a.order_archive where order_id=o.id);
 result jsonb; doc jsonb; calc jsonb; problems text[]:='{}'; idx int:=0;
 item jsonb; ln jsonb; exact jsonb; frozen jsonb; estimates jsonb; pick jsonb;
 micro numeric; quantity int; pid text; sku text; provenance text; confirmed boolean;
 material boolean; aggregate_trace boolean; material_minor numeric;
 material_total numeric; required_fee text; fee_gaps text[]:='{}'; restricted boolean; traces jsonb:='[]'; a jsonb; key text;
 pack quartermaster79.packing%rowtype; post quartermaster79.postage_evidence%rowtype;
 hist quartermaster79.historical_packaging%rowtype; src jsonb; costs jsonb:='{}';
 blank jsonb:='{"state":"unknown","minor":null,"source":""}';
begin
 select * into f from public.order_financial_records where order_id=o.id;
 result:=jsonb_build_object('orderId',o.id,'reference',o.reference,'currency',o.currency,'channel',o.sales_channel,
 'policyVersion','nexus-b1.1','orderBasisHash',basis,'savedFinanceRevision',coalesce(f.revision,0),
 'savedBasis',f.order_basis_hash,'savedDocument',f.document,'classifiedTest',classified,'archived',archived,
 'payment',o.payment_status,'total',o.total_pence,'refund',o.refunded_pence,'items',(select jsonb_agg(jsonb_build_object('sku',v->'sku','quantity',v->'quantity','lineTotal',v->'lineTotal',
 'productId',coalesce(v->>'productId',v#>>'{snapshot,componentId}',v#>>'{snapshot,assemblyId}')) order by n)
 from jsonb_array_elements(o.items) with ordinality as t(v,n)));
 if o.payment_status is null or o.payment_status not in ('paid','partially_refunded','refunded') or
 (o.sales_channel='WEBSITE' and (o.paid_at is null or o.stripe_payment_intent_id is null)) then
  return (result-'savedDocument'-'items')||'{"kind":"notApplicable","reason":"No verified payment"}'::jsonb;
 end if;
 if o.currency is distinct from 'GBP' or (f.order_id is not null and f.order_basis_hash is distinct from basis) or (classified and (o.sales_channel not in ('DIRECT','WEBSITE')
   or exists(select from marketplace116.link where order_id=o.id) or exists(select from marketplace116a.buyer_links where order_id=o.id))) then
  return result||'{"kind":"review","reason":"Currency, classification or saved basis requires reconciliation"}'::jsonb;
 end if;
 doc:=f.document;
 if doc is null then
  select jsonb_build_object('policyVersion','marketplace-contribution-v2','currency','GBP',
   'lines',jsonb_agg(jsonb_build_object('id','line-'||(i-1),'label',left(x->>'name',500),
    'productId',coalesce(x->>'productId',x#>>'{snapshot,componentId}',x#>>'{snapshot,assemblyId}',''),
    'quantity',x->'quantity','unitPriceMinor',x->'unitPrice','priceBasis','net',
    'discountMinor',case when o.sales_channel='WEBSITE' and (x#>>'{snapshot,pricing,unitDiscount}')::numeric=
    (x#>>'{snapshot,pricing,originalUnitPrice}')::numeric-(x->>'unitPrice')::numeric then
     (x#>>'{snapshot,pricing,unitDiscount}')::numeric*(x->>'quantity')::int else 0 end,
    'unitCostMicro',null,'costState','unknown','costSource','') order by i),
   'discount',jsonb_build_object('kind','none','minor',0,'percentage',''),'postageMinor',o.delivery_pence,
   'actualPaidMinor',o.total_pence,'paymentBreakdownBasis','customer_gross',
   'marketplaceTaxMinor',case when o.sales_channel='WEBSITE' then 0 end,
   'marketplaceTaxState',case when o.sales_channel='WEBSITE' then 'confirmed' else 'unknown' end,
   'marketplaceTaxSource','Website channel only has no marketplace pass-through',
   'fees','[]'::jsonb,'feesComplete',false,'costs',jsonb_build_object('shipping',blank,'packaging',blank,'other',blank,'labour',jsonb_build_object('state','excluded')),
   'tax',jsonb_build_object('state','unreviewed','minor',null,'source',''),
   'adjustments',case when o.refunded_pence>0 then jsonb_build_array(jsonb_build_object('id','recorded-refund','kind','refund',
    'minor',o.refunded_pence,'state','confirmed','source','Recorded order refund')) else '[]'::jsonb end)
  into doc from jsonb_array_elements(o.items) with ordinality t(x,i);
 end if;
 -- Strict service reads. Errors propagate to the unavailable state.
 exact:=public.ironclad69_cost_read(o.id);
 select w.costs into frozen from ironclad69.order_average_cost w where order_id=o.id and items_hash=sha256(convert_to(o.items::text,'UTF8'));
 if jsonb_typeof(exact) is distinct from 'array' then raise exception 'Missing acquisition response';end if;
 for ln in select value from jsonb_array_elements(doc->'lines') loop
  item:=o.items->idx; pid:=ln->>'productId';sku:=item->>'sku';quantity:=(ln->>'quantity')::int;
  restricted:=coalesce((item->'snapshot') ?| array['exactUnitIds','matchedSetId'],false) or item ?| array['exactUnitIds','matchedSetId'];
  confirmed:=false;micro:=null;provenance:=null;
  select jsonb_agg(r) into a from jsonb_array_elements(exact) r where (r->>'line_index')::int=idx;
  pick:=a->0;
  if jsonb_array_length(a)>1 or (pick is not null and ((pick->>'component_id') is distinct from pid or
   (pick->>'quantity')::int is distinct from quantity or coalesce(pick->>'basis','') not in ('allocated_batch','verified_physical_trace'))) then
    problems:=array_append(problems,'Ambiguous allocation '||idx);
  elsif pick is not null then
   micro:=round(coalesce((pick->>'line_cost_minor')::numeric*10000/quantity,
    (pick->>'batch_total_minor')::numeric*10000/(pick->>'batch_quantity')::numeric));
   confirmed:=pick->>'basis'='verified_physical_trace';
   provenance:=pick->>'basis';
   if micro is null then problems:=array_append(problems,'Incomplete allocation '||idx);end if;
  elsif not restricted and ln->>'costState'='unknown' then
   select r into pick from jsonb_array_elements(frozen) r where (r->>'line_index')::int=idx;
   if pick is null and item->>'type'='component' and item->>'currency'='GBP'
    and item#>>'{snapshot,sku}'=sku and item#>>'{snapshot,componentId}'=pid and item#>'{snapshot,stockRequirements}' is null
    and (sku ~ '^AI-[A-Z0-9-]+-S01$' or (pid=sku and pid in ('bleed-cap','bleed-duncan','bleed-premium','bleed-prs','cde-022','cde-047','cde-715p-600'))
     or ('{"AI-TB-CLASSIC-1NF":"bleed-cap","AI-TB-DUNCAN-1NF-150K":"bleed-duncan","AI-TB-PREMIUM-225P-1NF-150K":"bleed-premium","AI-TB-PRS-180PF":"bleed-prs"}'::jsonb->>sku)=pid) then
    estimates:=coalesce(estimates,ironclad69.average_order_lines(o.items,null,true));
    select r into pick from jsonb_array_elements(estimates) r where (r->>'line_index')::int=idx;
    provenance:='current weighted estimate';
   else provenance:='frozen weighted estimate';end if;
   if pick is not null and pick->>'component_id'=pid and (pick->>'quantity')::int=quantity then
    micro:=(pick->>'unit_micro')::numeric;
   elsif pick is not null then problems:=array_append(problems,'Weighted identity mismatch '||idx);end if;
  end if;
  -- A constituent digest cannot identify individual source batches. If any
  -- BOM constituent has untyped opening evidence, fail closed on landed cost.
  aggregate_trace:=coalesce(pick->>'batch_id' like 'constituents:%',false);
  material:=exists(select from ironclad69.opening_evidence e join ironclad69.batches b on b.id=e.batch_id
   where (b.component_id=pid or exists(select from jsonb_array_elements(item#>'{snapshot,stockRequirements}') part where part->>'componentId'=b.component_id))
   and (not confirmed or aggregate_trace or b.id::text=pick->>'batch_id'));
  if ln->>'costState'='unknown' and micro is not null then
   confirmed:=confirmed and not material;
   if material then provenance:='Opening basis unverified, possibly material only';end if;
   ln:=ln||jsonb_build_object('unitCostMicro',micro,'costState',case when confirmed then 'confirmed' else 'estimated' end,
    'costSource','IRONCLAD '||provenance,'costProvenance',jsonb_build_object('basis',case when confirmed then 'historical_snapshot' else 'current_estimate' end));
  elsif confirmed and micro is distinct from (ln->>'unitCostMicro')::numeric then
   problems:=array_append(problems,'Saved cost differs from exact allocation '||idx);
  end if;
  material_minor:=null;
  if concat_ws(' ',ln->>'costSource',ln#>>'{costProvenance,notes}') ~* 'material[ -]only|raw[ -]materials?' then
   material_minor:=round((ln->>'unitCostMicro')::numeric*quantity/10000);
   if material_minor is not null then material_total:=coalesce(material_total,0)+material_minor;end if;
   provenance:='Material only; full landed acquisition unknown';
  elsif (material and (ln->>'costSource' like 'IRONCLAD %' or aggregate_trace))
    or (aggregate_trace and coalesce(jsonb_array_length(item#>'{snapshot,stockRequirements}'),0)=0) then
   provenance:='Opening or constituent landed provenance unverified';
  end if;
  if provenance in ('Material only; full landed acquisition unknown','Opening or constituent landed provenance unverified') then
   ln:=ln||jsonb_build_object('costState','unknown','unitCostMicro',null,'costSource',provenance,
    'costProvenance',jsonb_build_object('basis','unknown'));
  end if;
  traces:=traces||jsonb_build_array(jsonb_build_object('line',idx,'materialOnlyMinor',material_minor,'source',ln->>'costSource','basis',coalesce(provenance,ln#>>'{costProvenance,basis}','saved or unknown'),'batch',pick->'batch_id','allocationDigest',encode(sha256(convert_to(pick::text,'UTF8')),'hex')));
  doc:=jsonb_set(doc,array['lines',idx::text],ln);idx:=idx+1;
 end loop;
 select * into pack from quartermaster79.packing where order_id=o.id and state='packed';
 select * into post from quartermaster79.postage_evidence where order_id=o.id;
 select * into hist from quartermaster79.historical_packaging where order_id=o.id;
 costs:=jsonb_build_object('packaging',case when pack.actual_material_minor is not null then
   jsonb_build_object('minor',pack.actual_material_minor,'state','confirmed','source','QUARTERMASTER packing '||o.id||' batch '||pack.purchase_id)
  when hist.packaging_minor is not null then jsonb_build_object('minor',hist.packaging_minor,'state',hist.cost_state,'source','QUARTERMASTER historical packaging '||o.id) end,
 'shipping',case when post.minor is not null then jsonb_build_object('minor',post.minor,'state','confirmed','source','QUARTERMASTER postage '||post.id)
  when hist.postage_minor is not null then jsonb_build_object('minor',hist.postage_minor,'state','confirmed','source','QUARTERMASTER historical postage '||o.id) end);
 foreach key in array array['packaging','shipping'] loop
  src:=costs->key; a:=doc->'costs'->key;
  if src->>'state' in ('confirmed','estimated') then
   if a->>'state'='unknown' and not(key='packaging' and doc?'fulfilmentSnapshot') then doc:=jsonb_set(doc,array['costs',key],src);
   elsif a->'minor' is distinct from src->'minor' then problems:=array_append(problems,'Saved '||key||' differs from QUARTERMASTER');end if;
  end if;
 end loop;
 -- Every supported channel requires a transaction charge or documented
 -- zero. DIRECT accepts a payment fee or an evidenced marketplace selling fee.
 foreach required_fee in array (case when o.sales_channel='EBAY'
   then array['marketplace','advertising'] else array['payment'] end) loop
  if not exists (
   select from jsonb_array_elements(doc->'fees') fee
   where fee->>'direction'='charge' and fee->>'state' in ('confirmed','estimated')
     and (fee->>'category'=required_fee or (fee->'includes') ? required_fee
      or (o.sales_channel='DIRECT' and required_fee='payment' and fee->>'category'='marketplace'))
     and (coalesce(fee->>'actualMinor',fee->>'amountMinor') is not null
      or (fee->>'method'='percentage' and nullif(fee->>'percentage','') is not null))
  ) then
   fee_gaps:=array_append(fee_gaps,'Missing '||required_fee||' charge coverage');
  end if;
 end loop;
 calc:=eclipse_finance.nexus_b1_calc(doc,o.items,o.currency);
 -- Provider evidence of zero needs a verified completeness contract, which
 -- the held provider adapter does not yet supply. Accept audited manual
 -- statement references and preserve generic legacy zeros as unresolved.
 if exists(select from jsonb_array_elements(doc->'fees') fee
   where fee->>'direction'='charge'
     and (fee->>'category'='advertising' or (fee->'includes') ? 'advertising'
          or fee->>'category' in ('payment','marketplace'))
     and (coalesce(fee->>'actualMinor',fee->>'amountMinor')='0' or exists(
      select from jsonb_array_elements(calc->'fees') amount
      where amount->>'id'=fee->>'id' and amount->>'minor'='0'))
     and (fee->>'state' is distinct from 'confirmed' or fee->>'actualMinor' is distinct from '0'
       or doc->>'feesComplete' is distinct from 'true'
       or coalesce(fee->>'source','') !~ '^Admin verified zero fee against: [A-Za-z0-9][A-Za-z0-9 /._#-]{5,119}$'
       or coalesce(jsonb_array_length(fee->'includes'),0)<>0)) then
  fee_gaps:=array_append(fee_gaps,'Zero fee requires a specific statement or receipt reference');
 end if;
 if (calc->>'refundMinor')::numeric<>coalesce(o.refunded_pence,0) or
    (o.payment_status='refunded' and o.refunded_pence is distinct from o.total_pence) or
    (o.payment_status='partially_refunded' and (coalesce(o.refunded_pence,0)<=0 or o.refunded_pence>=o.total_pence)) or (doc->>'actualPaidMinor')::numeric<>o.total_pence then
  problems:=array_append(problems,'Payment or refund differs from order');end if;
 if cardinality(fee_gaps)>0 then
  calc:=calc||jsonb_build_object('unknown',(calc->'unknown')||to_jsonb(fee_gaps),
   'partialMinor',coalesce(nullif(calc->'partialMinor','null'::jsonb),calc->'contributionMinor'),
   'directCostsMinor',null,'feesMinor',null,'contributionMinor',null,'marginBps',null);
 end if;
 calc:=calc||jsonb_build_object('materialOnlyMinor',material_total);
 calc:=calc||jsonb_build_object('transactionMinor',(select case when bool_and(c->>'minor' is not null) then sum((c->>'minor')::bigint) end
   from jsonb_array_elements(calc->'fees') c join jsonb_array_elements(doc->'fees') x on x->>'id'=c->>'id'
   where x->>'category' in ('marketplace','payment')),
  'discountDisplayMinor',case when doc#>>'{discount,kind}'='included' then (doc#>>'{discount,minor}')::bigint
  else (calc->>'orderDiscountMinor')::bigint end + (select sum(coalesce((x->>'discountMinor')::bigint,0)) from jsonb_array_elements(doc->'lines') x));
 if cardinality(problems)>0 then calc:=calc||jsonb_build_object('conflicts',(calc->'conflicts')||to_jsonb(problems),'contributionMinor',null,'partialMinor',null,'marginBps',null);end if;
 return result||jsonb_build_object('document',doc,'calculation',calc,'acquisition',traces,'fulfilment',costs,
 'kind',case when calc->'conflicts'<>'[]' then 'review' when calc->'unknown'<>'[]' then case when calc->>'partialMinor' is null then 'unknown' else 'partial' end
 when calc->'provisional'<>'[]' then 'estimated' else 'complete' end);
exception when insufficient_privilege then raise;
 when others then return result||jsonb_build_object('kind','unavailable','reason','Evidence read or validation failed ('||SQLSTATE||'). Refresh and review source.');
end $$;
revoke all on function eclipse_finance.nexus_b1_row(public.orders) from public,anon,authenticated,service_role;

create function public.command63_financial_nexus(p_order_ids uuid[] default null,p_from date default null,
 p_to date default null,p_expected text default null,p_cursor_day date default null,p_cursor_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' set statement_timeout='8s' as $$
declare
 actor uuid:=public.command63_finance_actor(); report boolean:=p_order_ids is null;
 scope jsonb; rec jsonb; digest text; rows jsonb:='[]'; revision text; groups jsonb; used int:=0;
begin
 if report then
  if p_from is null or p_to is null then raise exception 'Choose a reporting period' using errcode='22023';end if;
  scope:=public.omniscience92_scope(p_from,p_to);
  if (scope->>'orders')::int>500 then raise exception 'Reduce period to 500 sales' using errcode='54000';end if;
 elsif p_from is not null or p_to is not null or cardinality(p_order_ids) not between 1 and 100
 or cardinality(p_order_ids)<>(select count(distinct id) from unnest(p_order_ids) id) then
  raise exception 'Choose 1–100 distinct orders' using errcode='22023';
 end if;
 for rec in select eclipse_finance.nexus_b1_row(o) from public.orders o
 where (not report and o.id=any(p_order_ids)) or (report and o.payment_status in ('paid','partially_refunded','refunded')
 and case when o.sales_channel='WEBSITE' then (o.paid_at at time zone 'Europe/London')::date
 else coalesce(o.order_date,(o.created_at at time zone 'Europe/London')::date) end between p_from and p_to)
 order by o.id limit 501 loop
  digest:=encode(sha256(convert_to(rec::text,'UTF8')),'hex');
  if report then
   rec:=(rec-'savedDocument'-'items'-'document'-'acquisition'-'fulfilment'-'calculation')||jsonb_build_object(
    'contribution',rec#>'{calculation,contributionMinor}','partial',rec#>'{calculation,partialMinor}',
    'acquisition',rec#>'{calculation,cogsMinor}','estimatedCost',exists(select from jsonb_array_elements(rec#>'{document,lines}') l where l->>'costState'='estimated'));
  end if;
  rec:=rec||jsonb_build_object('evidenceVersion',digest);
  used:=used+octet_length(rec::text);
  if used>4194304 then raise exception 'Reduce order scope' using errcode='54000';end if;
  rows:=rows||jsonb_build_array(rec);
 end loop;
 if jsonb_array_length(rows)<>coalesce(cardinality(p_order_ids),(scope->>'orders')::int) then raise exception 'Order scope changed. Reload' using errcode='40001';end if;
 revision:=encode(sha256(convert_to(coalesce(scope::text,'')||rows::text,'UTF8')),'hex');
 if p_expected is not null and revision<>p_expected then raise exception 'Evidence changed. Reload' using errcode='40001';end if;
 if report then
  select coalesce(jsonb_agg(to_jsonb(g) order by currency),'[]') into groups from (
   select r->>'currency' currency,count(*) orders,count(r->>'acquisition') "acquisitionKnown",
    count(*) filter(where (r->>'estimatedCost')::boolean and r->>'acquisition' is not null) "acquisitionEstimated",
    sum((r->>'acquisition')::bigint) "acquisitionMinor",
    count(*) filter(where r->>'kind'='complete') complete,count(*) filter(where r->>'kind'='estimated') estimated,
    count(*) filter(where r->>'kind'='partial') partial,count(*) filter(where r->>'kind'='review') review,
    count(*) filter(where r->>'kind'='unavailable') unavailable,count(*) filter(where r->>'kind' in ('notApplicable','unknown')) "unknown",
    sum((r->>'contribution')::bigint) filter(where r->>'kind'='complete') "completeMinor",
    sum((r->>'contribution')::bigint) filter(where r->>'kind'='estimated') "estimatedMinor"
   from jsonb_array_elements(rows) r where r->>'classifiedTest'='false' group by 1) g;
 end if;
 return jsonb_build_object('version',1,'observedAt',statement_timestamp(),'scopeRevision',revision,
  'page',case when report then public.omniscience74_orders(p_from,p_to,p_cursor_day,p_cursor_id) end,'ledgerRevision',scope->'revision','records',rows,'groups',groups);
end $$;
revoke all on function public.command63_financial_nexus(uuid[],date,date,text,date,uuid) from public,anon,authenticated,service_role;
grant execute on function public.command63_financial_nexus(uuid[],date,date,text,date,uuid) to authenticated;

do $body$
declare target record; src text; needle text; n integer;
begin
 for target in select * from (values
 ('public.command63_financial_nexus(uuid[],date,date,text,date,uuid)',array['Order scope changed. Reload','Evidence changed. Reload']),
 ('public.command63_financial_save(uuid,bigint,text,uuid,jsonb)',array['Financial request outcome is unresolved','Financial revision changed']),
 ('eclipse_finance.check_recorded_costs(uuid,jsonb)',array['Recorded fulfilment evidence changed. Reload before saving.'])
 ) t(signature,messages) loop
 src:=pg_get_functiondef(target.signature::regprocedure);
 foreach needle in array target.messages loop
  needle:='raise exception '||quote_literal(needle)||' using errcode=''40001''';
  if array_length(string_to_array(src,needle),1)<>2 then raise exception 'Conflict patch source mismatch: %',target.signature; end if;
  src:=replace(src,needle,replace(needle,'''40001''','''PT409'''));
 end loop;
 execute src;
 end loop;
end $body$;
do $checks$
begin
 if (select orders_hash from pg_temp.e3b_baseline) is distinct from (select md5(string_agg(to_jsonb(o)::text,',' order by id)) from public.orders o)
 or (select finance_hash from pg_temp.e3b_baseline) is distinct from (select md5(string_agg(to_jsonb(f)::text,',' order by order_id)) from public.order_financial_records f) then raise exception 'Existing row fingerprint changed';end if;
 if has_function_privilege('anon','public.command63_financial_nexus(uuid[],date,date,text,date,uuid)','execute')
 or has_function_privilege('service_role','public.command63_financial_nexus(uuid[],date,date,text,date,uuid)','execute')
 or not has_function_privilege('authenticated','public.command63_financial_nexus(uuid[],date,date,text,date,uuid)','execute')
 then raise exception 'Financial Core ACL mismatch';end if;
 if not exists(select from pg_proc where oid='public.command63_financial_nexus(uuid[],date,date,text,date,uuid)'::regprocedure and prosecdef)
 or position('PT409' in pg_get_functiondef('public.command63_financial_save(uuid,bigint,text,uuid,jsonb)'::regprocedure))=0 then raise exception 'Expected security or conflict correction missing';end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where (n.nspname,c.relname) in (('marketplace116','link'),('marketplace116a','buyer_links'),('marketplace116a','order_archive'),('watchtower_b','test_orders'),('watchtower_b','test_order_audit'),('ironclad69','constituent_snapshots'),('ironclad69','order_average_cost'),('ironclad69','pool_before_change'),('quartermaster79','historical_packaging')) and (not c.relrowsecurity or has_table_privilege('anon',c.oid,'select') or has_table_privilege('authenticated',c.oid,'select') or has_table_privilege('service_role',c.oid,'select'))) then raise exception 'Private table ACL mismatch';end if;
end $checks$;
-- No authenticated RPC calls, fake actor claims, business DML or provider calls.
select 'E3B DDL and private ACL rehearsal passed; business row fingerprints unchanged; rolling back' as result;
rollback;
