create schema dominion79;
alter table public.orders add column status text default 'pending', add column fulfillment_applied_at timestamptz, add column stripe_checkout_session_id text;
create table public.inventory(component_id text primary key, quantity bigint check(quantity>=0), stock_unit text default 'item',updated_at timestamptz);
alter table ironclad69.batches add primary key(id),add column quantity bigint,add column remaining bigint,add column cost_minor bigint,add column origin text,add column receipt_id uuid;
create table ironclad69.receipts(id uuid primary key,po_id uuid);
create table ironclad69.purchase_orders(id uuid primary key,state text);
create table ironclad69.cost_snapshots(order_id uuid,line_index int,component_id text,batch_id uuid,quantity bigint,batch_total_minor bigint,batch_quantity bigint,line_cost_minor bigint,basis text,evidence text);
create table ironclad69.constituent_snapshots(like ironclad69.cost_snapshots,items_hash bytea);
create table dominion79.holds(order_id uuid primary key,owner_key text,components jsonb,selection jsonb,order_items_hash bytea,ends_at timestamptz,state text default 'held',resolved_at timestamptz);
create table dominion79.provenance(order_id uuid,component_id text,quantity bigint,batches jsonb,measured_units uuid[],primary key(order_id,component_id));
drop function public.ironclad69_cost_read(uuid);
drop function ironclad69.weighted_pool(text);
drop function ironclad69.integer(jsonb,bigint,bigint);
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
end $function$
;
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
end $function$
;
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
$function$
;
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
end $function$
;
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
end $function$
;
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
end $function$
;
