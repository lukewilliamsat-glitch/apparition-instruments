-- REVIEW ONLY. This script deliberately refuses any database except nexus_fixture.
-- Generated from live production metadata; no production or staging row data included.
begin;
set local search_path=public,pg_catalog;
do $$begin
 if current_database()<>'nexus_fixture' then raise exception 'Review-only compatibility package: disposable fixture required';end if;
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
commit;
