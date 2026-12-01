begin;
set local lock_timeout='3s';

-- Value the eligible received units still on hand, retaining cost coverage.
create function ironclad69.weighted_pool(p_component text) returns jsonb
language sql stable set search_path='' as $$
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
$$;

create table ironclad69.pool_before_change (
  transaction_id xid8 not null, component_id text not null, pool jsonb not null,
  captured_at timestamptz not null default statement_timestamp(),
  primary key(transaction_id,component_id)
);
create table ironclad69.order_average_cost (
  order_id uuid not null references public.orders(id), items_hash bytea not null,
  costs jsonb not null, primary key(order_id,items_hash)
);
alter table ironclad69.pool_before_change enable row level security;
alter table ironclad69.order_average_cost enable row level security;
revoke all on ironclad69.pool_before_change,ironclad69.order_average_cost from public,anon,authenticated,service_role;

create function ironclad69.capture_pool_before_change() returns trigger
language plpgsql security definer set search_path='' as $$
declare component text:=case when tg_op='INSERT' then new.component_id else old.component_id end;
begin
 if not exists(select 1 from ironclad69.pool_before_change
    where transaction_id=pg_current_xact_id() and component_id=component) then
  insert into ironclad69.pool_before_change(transaction_id,component_id,pool)
  values(pg_current_xact_id(),component,ironclad69.weighted_pool(component)) on conflict do nothing;
 end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end $$;
create trigger eclipse115ea_pool_before_change before insert or update or delete on ironclad69.batches
for each row execute function ironclad69.capture_pool_before_change();

create function ironclad69.average_order_lines(p_items jsonb,p_transaction xid8,p_estimate boolean)
returns jsonb language plpgsql stable set search_path='' as $$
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
end $$;

create function ironclad69.freeze_order_average() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.fulfillment_applied_at is null or new.currency<>'GBP' or
   new.payment_status not in ('paid','partially_refunded','refunded') then return new;end if;
 if tg_op='UPDATE' and old.fulfillment_applied_at is not null then return new;end if;
 insert into ironclad69.order_average_cost(order_id,items_hash,costs)
 values(new.id,sha256(convert_to(new.items::text,'UTF8')),ironclad69.average_order_lines(new.items,pg_current_xact_id(),false))
 on conflict do nothing;
 return new;
end $$;
create constraint trigger eclipse115ea_freeze_order_average after insert or update on public.orders
deferrable initially deferred for each row execute function ironclad69.freeze_order_average();

create function public.ironclad69_weighted(p_components text[]) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform ironclad69.actor();
 if cardinality(p_components)>100 then raise exception 'Select at most 100 components' using errcode='22023';end if;
 return (select coalesce(jsonb_object_agg(id,ironclad69.weighted_pool(id)),'{}') from
   (select distinct id from unnest(p_components) id where length(id) between 1 and 100) selected);
end $$;
revoke all on function public.ironclad69_weighted(text[]) from public,anon,authenticated,service_role;
grant execute on function public.ironclad69_weighted(text[]) to authenticated;

-- Keep packaging and postage independent of the IRONCLAD projection.
do $patch$
declare src text; marker text:='  ''acquisition'',public.ironclad69_cost_read(p_order_id),';
begin
 src:=pg_get_functiondef('public.command63_financial_evidence(uuid)'::regprocedure);
 if position(marker in src)=0 then raise exception 'Unexpected finance reader baseline';end if;
 src:=replace(src,' result jsonb;',' result jsonb; acquisition_rows jsonb; estimate_rows jsonb;');
 src:=replace(src,' result:=jsonb_build_object', $projection$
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
 result:=jsonb_build_object$projection$);
 execute replace(src,marker,$$  'acquisition',acquisition_rows,
  'weighted',(select costs from ironclad69.order_average_cost where order_id=o.id and items_hash=sha256(convert_to(o.items::text,'UTF8'))),
  'estimate',estimate_rows,$$);
end $patch$;

revoke all on function ironclad69.weighted_pool(text),ironclad69.average_order_lines(jsonb,xid8,boolean),
 ironclad69.freeze_order_average(),ironclad69.capture_pool_before_change() from public,anon,authenticated,service_role;
commit;
