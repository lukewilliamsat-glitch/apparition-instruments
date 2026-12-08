create table quartermaster79.historical_packaging (
 order_id uuid primary key references public.orders(id),
 materials jsonb not null check (jsonb_typeof(materials)='array'),
 packaging_minor bigint check (packaging_minor between 0 and 10000000),
 cost_state text not null check (cost_state in ('confirmed','estimated','unknown')),
 stock_treatment text not null check (stock_treatment in ('accounted','adjust','review')),
 postage_minor bigint check (postage_minor between 0 and 10000000),
 evidence text not null check (length(evidence) between 3 and 500),
 actor uuid not null,
 recorded_at timestamptz not null default now(),
 check ((packaging_minor is null)=(cost_state='unknown'))
);
create table quartermaster79.historical_requests (
 id uuid primary key,
 actor uuid not null,
 payload jsonb not null,
 result jsonb not null
);
alter table quartermaster79.historical_packaging enable row level security;
alter table quartermaster79.historical_requests enable row level security;
revoke all on quartermaster79.historical_packaging,quartermaster79.historical_requests from public,anon,authenticated;
alter table quartermaster79.movement drop constraint movement_kind_check;
alter table quartermaster79.movement add constraint movement_kind_check
 check (kind in ('purchase','packed','historical_adjustment'));

create function quartermaster79.history_route(o public.orders)
returns text language sql stable set search_path='' as $$
 select case
  when o.id is null then 'unavailable'
  when exists(select 1 from quartermaster79.packing k where k.order_id=o.id and k.state='packed')
    then case when o.fulfillment_applied_at is not null then 'active' else 'recorded' end
  when o.status in ('completed','dispatched','shipped')
    and (o.payment_status in ('paid','partially_refunded','refunded') or o.sales_channel in ('EBAY','DIRECT'))
    and (o.sales_channel<>'WEBSITE' or (o.paid_at is not null and o.stripe_payment_intent_id is not null))
    then 'historical'
  when o.fulfillment_applied_at is not null and o.status in ('pending','in_production','ready_to_dispatch')
    then 'active'
  else 'unavailable' end
$$;
revoke all on function quartermaster79.history_route(public.orders) from public,anon,authenticated;

create function public.quartermaster116b_history(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='12s' as $$
declare
 access jsonb:=public.quartermaster84d_access();
 member uuid;
 ids uuid[];
 selected uuid;
 order_row public.orders%rowtype;
 history quartermaster79.historical_packaging%rowtype;
 old_request quartermaster79.historical_requests%rowtype;
 batch quartermaster79.purchase%rowtype;
 material quartermaster79.material%rowtype;
 request_id uuid;
 treatment text;
 evidence text;
 price bigint;
 postage bigint;
 finance jsonb;
 skips jsonb:='[]';
 rows jsonb:='[]';
 materials jsonb:='[]';
 item record;
 available bigint;
 allocated bigint;
 estimate bigint:=0;
 estimated boolean:=true;
 explicit_price bigint;
 completed_pack quartermaster79.packing%rowtype;
 eligible_count integer;
 preview jsonb;
 payload jsonb;
 mode text;
begin
 if access->>'mode'='disabled' or ((access->>'packing')::boolean or (access->>'finance')::boolean) is not true then
  raise exception 'Workshop access required' using errcode='42501';
 end if;
 if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>24000 then
  raise exception 'Invalid historical packing request' using errcode='22023';
 end if;
 if p_action='route' then
  select * into order_row from public.orders where id=(p_data->>'order')::uuid;
  mode:=quartermaster79.history_route(order_row);
  select * into history from quartermaster79.historical_packaging where order_id=order_row.id;
  if mode='recorded' then
   select * into completed_pack from quartermaster79.packing where order_id=order_row.id and state='packed';
  end if;
  return jsonb_build_object('route',mode,'reference',order_row.reference,
    'recorded',case when mode='recorded' then jsonb_build_object('sku',completed_pack.sku,'minor',completed_pack.actual_material_minor) end,
    'history',
    case when history.order_id is not null then to_jsonb(history)-'actor' end);
 end if;
 if p_action='catalogue' then
  return jsonb_build_object('materials',(select coalesce(jsonb_agg(to_jsonb(m)),'[]')
   from (select sku,title from quartermaster79.material order by title limit 80) m),
   'batches',(select coalesce(jsonb_agg(to_jsonb(b)),'[]')
   from (select id,sku,reference,remaining from quartermaster79.purchase where remaining>0 order by sku,reference limit 150) b));
 end if;
 if p_action='list' then
  return (select coalesce(jsonb_agg(to_jsonb(result)),'[]') from (
   select o.id,o.reference,o.sales_channel as channel,o.order_date as date,
     h.cost_state as "costState",h.stock_treatment as "stockTreatment"
   from public.orders o left join quartermaster79.historical_packaging h on h.order_id=o.id
   where o.status in ('completed','dispatched','shipped') and quartermaster79.history_route(o)='historical'
   and (coalesce(p_data->>'channel','')='' or o.sales_channel=p_data->>'channel')
   and (coalesce(p_data->>'search','')='' or strpos(lower(o.reference),lower(left(p_data->>'search',100)))>0
     or strpos(lower(coalesce(o.external_reference,'')),lower(left(p_data->>'search',100)))>0
     or exists(select 1 from jsonb_array_elements(o.items) i
       where strpos(lower(coalesce(i->>'name','')||' '||coalesce(i->>'sku','')||' '||coalesce(i->>'productId','')),
         lower(left(p_data->>'search',100)))>0))
   order by o.order_date desc nulls last,o.id limit 50
   offset case when coalesce(p_data->>'page','')~'^[0-9]{1,3}$' then (p_data->>'page')::int*50 else 0 end
  ) result);
 end if;

 if p_action is null or p_action not in ('preview','apply') then
  raise exception 'Unknown historical packing operation' using errcode='22023';
 end if;
 member:=quartermaster84w.actor('pack');
 if p_action='apply' then perform quartermaster84w.check_mode(false); end if;
 if jsonb_typeof(p_data->'orders') is distinct from 'array'
  or jsonb_array_length(p_data->'orders') not between 1 and 50
  or jsonb_typeof(p_data->'materials') is distinct from 'array'
  or jsonb_array_length(p_data->'materials') not between 0 and 10 then
  raise exception 'Select one to fifty orders and up to ten materials' using errcode='22023';
 end if;
 select array_agg(distinct entry::uuid order by entry::uuid) into ids from jsonb_array_elements_text(p_data->'orders') entry;
 if cardinality(ids) is distinct from jsonb_array_length(p_data->'orders') or array_position(ids,null) is not null then
  raise exception 'Duplicate or missing orders' using errcode='22023';
 end if;
 treatment:=p_data->>'stock';
 evidence:=btrim(p_data->>'evidence');
 if treatment is null or treatment not in ('accounted','adjust','review')
  or evidence is null or length(evidence) not between 3 and 500
  or (p_data->>'verifiedMinor' is not null and (p_data->>'verifiedMinor') !~ '^[0-9]{1,7}$')
  or (p_data->>'postageMinor' is not null and (p_data->>'postageMinor') !~ '^[0-9]{1,7}$') then
  raise exception 'Select the stock treatment and record supporting evidence' using errcode='22023';
 end if;
 explicit_price:=(p_data->>'verifiedMinor')::bigint;
 postage:=(p_data->>'postageMinor')::bigint;
 if (postage is not null or explicit_price is not null) and cardinality(ids)<>1 then
  raise exception 'Enter verified amounts on the individual order' using errcode='22023';
 end if;
 if postage is not null then perform quartermaster84w.actor('postage'); end if;
 if jsonb_array_length(p_data->'materials')=0 and (postage is null and explicit_price is null or treatment='adjust') then
  raise exception 'Select packaging materials or record evidenced expenditure' using errcode='22023';
 end if;
 if exists(select 1 from jsonb_array_elements(p_data->'materials') m
   where nullif(m->>'sku','') is null or coalesce(m->>'quantity','') !~ '^[1-9][0-9]{0,2}$'
      or (treatment='adjust' and nullif(m->>'batch','') is null))
   or (select count(distinct m->>'sku') from jsonb_array_elements(p_data->'materials') m)<>jsonb_array_length(p_data->'materials') then
  raise exception 'Enter a quantity and distinct material on each line. Stock adjustments require a batch.' using errcode='22023';
 end if;
 payload:=p_data-'request'-'preview';
 if p_action='apply' then
  request_id:=(p_data->>'request')::uuid;
  if request_id is null then raise exception 'Missing request ID' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended(request_id::text,116));
  select * into old_request from quartermaster79.historical_requests where id=request_id;
  if found then
   if (old_request.actor,old_request.payload) is distinct from (member,payload) then
    raise exception 'Request already used for a different assignment' using errcode='23505';
   end if;
   return old_request.result;
  end if;
  perform 1 from public.orders where id=any(ids) order by id for update;
 end if;
 foreach selected in array ids loop
  select * into order_row from public.orders where id=selected;
  if quartermaster79.history_route(order_row)<>'historical' then
   skips:=skips||jsonb_build_object('id',selected,'reference',order_row.reference,'reason','Existing packing or order is not eligible for historical assignment');
   continue;
  end if;
  select document into finance from public.order_financial_records where order_id=selected;
  if exists(select 1 from quartermaster79.historical_packaging where order_id=selected)
    or finance->>'fulfilmentSnapshot' is not null
    or (coalesce(finance#>>'{costs,packaging,state}','unknown')<>'unknown' and (jsonb_array_length(p_data->'materials')>0 or explicit_price is not null))
    or (postage is not null and (coalesce(finance#>>'{costs,shipping,state}','unknown')<>'unknown'
      or exists(select 1 from quartermaster79.postage_evidence where order_id=selected))) then
   skips:=skips||jsonb_build_object('id',selected,'reference',order_row.reference,'reason','Existing packing or protected financial evidence');
   continue;
  end if;
  rows:=rows||jsonb_build_object('id',selected,'reference',order_row.reference);
 end loop;
 eligible_count:=jsonb_array_length(rows);
 for item in select m->>'sku' sku,(m->>'quantity')::int qty,m->>'batch' batch_id
    from jsonb_array_elements(p_data->'materials') m order by m->>'sku' loop
  if p_action='apply' and treatment='adjust' then
   select * into material from quartermaster79.material where sku=item.sku for update;
  else
   select * into material from quartermaster79.material where sku=item.sku;
  end if;
  if not found then raise exception 'Unknown packaging material' using errcode='22023'; end if;
  allocated:=null;
  if treatment='adjust' then
   if p_action='apply' then
    select * into batch from quartermaster79.purchase where id=item.batch_id::uuid and sku=item.sku for update;
   else
    select * into batch from quartermaster79.purchase where id=item.batch_id::uuid and sku=item.sku;
   end if;
   if not found then raise exception 'Select a batch for the matching material' using errcode='22023';end if;
   available:=least(batch.remaining,material.quantity-(select count(*) from quartermaster79.packing k where k.sku=item.sku and k.state='reserved'));
   if available<item.qty*eligible_count then
    raise exception 'Insufficient unreserved stock for the selected orders' using errcode='23514';
   end if;
   allocated:=round(batch.total_minor::numeric*item.qty/batch.quantity);
  else
   select round(sum(p.remaining*p.total_minor::numeric/p.quantity)*item.qty/nullif(sum(p.remaining),0))
    into allocated from quartermaster79.purchase p where p.sku=item.sku and p.remaining>0;
  end if;
  estimate:=estimate+coalesce(allocated,0);
  estimated:=estimated and allocated is not null;
  materials:=materials||jsonb_build_object('sku',item.sku,'title',material.title,'quantity',item.qty,
     'batch',case when treatment='adjust' then batch.id end,'estimateMinor',allocated,
     'adjustment',case when treatment='adjust' then -item.qty*eligible_count else 0 end);
 end loop;
 price:=coalesce(explicit_price,case when estimated and jsonb_array_length(materials)>0 then estimate end);
 preview:=jsonb_build_object('orders',rows,'skipped',skips,'materials',materials,'packagingMinor',price,
    'costState',case when explicit_price is not null then 'confirmed' when price is not null then 'estimated' else 'unknown' end,
    'stock',treatment,'postageMinor',postage);
 if p_action='preview' then return preview; end if;
 if preview is distinct from p_data->'preview' then
  raise exception 'The packing preview has changed. Review a new preview.' using errcode='40001';
 end if;
 for order_row in select o.* from jsonb_array_elements(rows) j join public.orders o on o.id=(j->>'id')::uuid order by o.id loop
  if treatment='adjust' then
   for item in select j->>'sku' sku,(j->>'quantity')::int qty,(j->>'batch')::uuid batch_id
      from jsonb_array_elements(materials) j order by j->>'sku' loop
    update quartermaster79.purchase set remaining=remaining-item.qty where id=item.batch_id;
    update quartermaster79.material set quantity=quantity-item.qty where sku=item.sku returning quantity into available;
    insert into quartermaster79.movement(id,sku,quantity_delta,resulting,kind,purchase_id,order_id)
      values(gen_random_uuid(),item.sku,-item.qty,available,'historical_adjustment',item.batch_id,order_row.id);
   end loop;
  end if;
  insert into quartermaster79.historical_packaging(order_id,materials,packaging_minor,cost_state,stock_treatment,postage_minor,evidence,actor)
    values(order_row.id,materials,price,preview->>'costState',treatment,postage,evidence,member);
 end loop;
 preview:=preview||jsonb_build_object('applied',eligible_count);
 insert into quartermaster79.historical_requests values(request_id,member,payload,preview);
 return preview;
end
$$;
revoke all on function public.quartermaster116b_history(text,jsonb) from public,anon,authenticated;
grant execute on function public.quartermaster116b_history(text,jsonb) to authenticated;
