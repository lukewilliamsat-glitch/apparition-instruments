-- Private valuation shared by the workshop, historical review and packaging cards.
create or replace function quartermaster79.pool(p_sku text)
returns table(units bigint, value_minor numeric)
language sql stable set search_path='' as $pool$
 select coalesce(sum(p.remaining),0)::bigint,
  case when count(p.total_minor)=count(*) then sum(p.remaining*p.total_minor::numeric/p.quantity) end
 from quartermaster79.purchase p where p.sku=p_sku and p.remaining>0
$pool$;
revoke all on function quartermaster79.pool(text) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.quartermaster116b_history(p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '12s'
AS $function$
declare
 access jsonb:=public.quartermaster84d_access();
 member uuid;
 ids uuid[];
 selected uuid;
 order_row public.orders%rowtype;
 history quartermaster79.historical_packaging%rowtype;
 old_request quartermaster79.historical_requests%rowtype;
 receipt quartermaster79.purchase%rowtype; needed integer; take_qty integer; pool_units bigint;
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
   from (select m.sku,m.title,greatest(0,least(m.quantity,p.units)-
    (select count(*) from quartermaster79.packing k where k.sku=m.sku and k.state='reserved')) as available
    from quartermaster79.material m cross join lateral quartermaster79.pool(m.sku) p order by m.title limit 80) m),
   'batches','[]'::jsonb);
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
     )
   or (select count(distinct m->>'sku') from jsonb_array_elements(p_data->'materials') m)<>jsonb_array_length(p_data->'materials') then
  raise exception 'Enter a quantity and distinct material on each line.' using errcode='22023';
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
 for item in select m->>'sku' sku,(m->>'quantity')::int qty
    from jsonb_array_elements(p_data->'materials') m order by m->>'sku' loop
  if p_action='apply' and treatment='adjust' then
   select * into material from quartermaster79.material where sku=item.sku for update;
  else
   select * into material from quartermaster79.material where sku=item.sku;
  end if;
  if not found then raise exception 'Unknown packaging material' using errcode='22023'; end if;
  if treatment='adjust' and p_action='apply' then
   perform 1 from quartermaster79.purchase p where p.sku=item.sku and p.remaining>0 order by p.received_at,p.id for update;
  end if;
  select p.units,round(p.value_minor*item.qty/nullif(p.units,0)) into pool_units,allocated from quartermaster79.pool(item.sku) p;
  if treatment='adjust' then
   available:=least(pool_units,material.quantity-(select count(*) from quartermaster79.packing k where k.sku=item.sku and k.state='reserved'));
   if available<item.qty*eligible_count then
    raise exception 'Insufficient unreserved stock for the selected orders' using errcode='23514';
   end if;
  end if;
  estimate:=estimate+coalesce(allocated,0);
  estimated:=estimated and allocated is not null;
  materials:=materials||jsonb_build_object('sku',item.sku,'title',material.title,'quantity',item.qty,
     'basis','pooled','estimateMinor',allocated,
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
   for item in select j->>'sku' sku,(j->>'quantity')::int qty from jsonb_array_elements(materials) j order by j->>'sku' loop
    needed:=item.qty;
    for receipt in select p.* from quartermaster79.purchase p where p.sku=item.sku and p.remaining>0 order by p.received_at,p.id for update loop
     take_qty:=least(needed,receipt.remaining);
     update quartermaster79.purchase set remaining=remaining-take_qty where id=receipt.id;
     update quartermaster79.material set quantity=quantity-take_qty where sku=item.sku returning quantity into available;
     insert into quartermaster79.movement(sku,quantity_delta,resulting,kind,purchase_id,order_id)
       values(item.sku,-take_qty,available,'historical_adjustment',receipt.id,order_row.id);
     needed:=needed-take_qty;
     exit when needed=0;
    end loop;
    if needed<>0 then raise exception 'Insufficient unreserved stock for the selected orders' using errcode='23514'; end if;
   end loop;
  end if;
  insert into quartermaster79.historical_packaging(order_id,materials,packaging_minor,cost_state,stock_treatment,postage_minor,evidence,actor)
    values(order_row.id,materials,price,preview->>'costState',treatment,postage,evidence,member);
 end loop;
 preview:=preview||jsonb_build_object('applied',eligible_count);
 insert into quartermaster79.historical_requests values(request_id,member,payload,preview);
 return preview;
end
$function$;
CREATE OR REPLACE FUNCTION quartermaster79.complete(p_order uuid, p_request uuid, p_purchase uuid, p_mm integer[], p_grams integer, p_service text, p_tracking text, p_estimate bigint)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k quartermaster79.packing%rowtype; m quartermaster79.material%rowtype; b quartermaster79.purchase%rowtype;
 n bigint; cost bigint; pool_units bigint; cap_mm integer[]; cap_grams integer; parcel integer[];
begin
 perform 1 from public.orders where id=p_order and payment_status in ('paid','partially_refunded') and fulfillment_applied_at is not null
    and status in ('pending','in_production','ready_to_dispatch') for share;
 if not found then raise exception 'Use an eligible paid unshipped order';end if;
 select * into strict k from quartermaster79.packing where order_id=p_order for update;
 if k.request_id<>p_request then raise exception 'Packing request mismatch';end if;
 if k.state='packed' then
  if (k.purchase_id,k.measured_mm,k.measured_grams,k.postal_class,k.tracking,k.estimated_postage_minor)
   is distinct from (coalesce(p_purchase,k.purchase_id),p_mm,p_grams,p_service,p_tracking,p_estimate) then raise exception 'Conflicting packing replay';end if;
  return k.state;
 end if;
 if k.state<>'reserved' or array_ndims(p_mm) is distinct from 1 or array_length(p_mm,1) is distinct from 3
   or exists(select 1 from unnest(p_mm) d where d is null or d not between 1 and 1500) or p_grams is null or p_grams not between 1 and 25000
   or coalesce(p_service,'') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$'
   or (p_tracking is not null and p_tracking !~ '^[A-Za-z0-9][A-Za-z0-9 -]{3,47}$') then raise exception 'Invalid measured parcel';end if;
 select * into strict m from quartermaster79.material where sku=k.sku for update;
 perform 1 from quartermaster79.purchase p where p.sku=k.sku and p.remaining>0 order by p.received_at,p.id for update;
 select p.units,round(p.value_minor/nullif(p.units,0)) into pool_units,cost from quartermaster79.pool(k.sku) p;
 if cost is null or pool_units<1 then raise exception 'No evidenced packaging stock';end if;
 select * into strict b from quartermaster79.purchase where sku=k.sku and remaining>0 and (p_purchase is null or id=p_purchase) order by received_at,id limit 1 for update;
 if m.quantity<1 then raise exception 'No physical packaging to consume';end if;
 if p_grams<m.tare_grams or exists(select 1 from generate_subscripts(p_mm,1) i where p_mm[i]<m.outer_mm[i]) then
  raise exception 'Measured parcel cannot be smaller than its material';end if;
 -- Initial eligible formats are the existing UK fixture only; estimates remain separate from purchased postage.
 case p_service
  when 'letter' then cap_mm:=array[240,165,5];cap_grams:=100;
  when 'large-letter' then cap_mm:=array[353,250,25];cap_grams:=750;
  when 'small-parcel' then cap_mm:=array[450,350,160];cap_grams:=2000;
  else raise exception 'Unreviewed postal class';
 end case;
 parcel:=array(select d from unnest(p_mm) d order by d desc);
 if p_grams>cap_grams or exists(select 1 from generate_subscripts(parcel,1) i where parcel[i]>cap_mm[i])
  then raise exception 'Measured parcel exceeds postal class';end if;
 -- Receipt references retain provenance. Valuation comes from the whole SKU.
 update quartermaster79.purchase set remaining=remaining-1 where id=b.id;
 update quartermaster79.material set quantity=quantity-1 where sku=k.sku returning quantity into n;
 insert into quartermaster79.movement(sku,quantity_delta,resulting,kind,purchase_id,order_id) values(k.sku,-1,n,'packed',b.id,p_order);
 update quartermaster79.packing set purchase_id=b.id,measured_mm=p_mm,measured_grams=p_grams,postal_class=p_service,tracking=p_tracking,
  estimated_postage_minor=p_estimate,actual_material_minor=cost,packed_at=clock_timestamp(),state='packed' where order_id=p_order;
 return 'packed'; -- Never update public.orders dispatch or send a communication here.
end $function$;
CREATE OR REPLACE FUNCTION public.quartermaster86_page(p_section text, p_query text DEFAULT ''::text, p_filter text DEFAULT 'all'::text, p_sort text DEFAULT 'newest'::text, p_page integer DEFAULT 0, p_sku text DEFAULT NULL::text, p_supplier uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor_id uuid := ironclad69.actor();
  rights quartermaster84w.staff%rowtype;
  mode_now text;
  query_text text := lower(trim(coalesce(p_query,'')));
  rows jsonb := '[]';
  totals jsonb;
  page_size constant integer := 25;
  matched_count integer;
  response jsonb;
begin
  select * into rights from quartermaster84w.staff where user_id=actor_id;
  if not found or not (rights.can_pack or rights.can_receive or rights.can_record_postage or rights.can_approve_finance) then
    raise exception 'QUARTERMASTER staff permission required' using errcode='42501';
  end if;
  if p_section is null or p_section not in ('overview','packaging','purchasing','queue','suppliers','activity','choices')
    or length(query_text)>80 or p_page is null or p_page not between 0 and 399
    or p_filter is null or p_filter not in ('all','low','archived','awaiting','packing','packed')
    or p_sort is null or p_sort not in ('newest','oldest','name')
    or (p_sku is not null and p_sku !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$') then
    raise exception 'Invalid QUARTERMASTER query' using errcode='22023';
  end if;
  if (p_section in ('purchasing','suppliers','choices') and not rights.can_receive)
    or (p_section='packaging' and not (rights.can_pack or rights.can_receive))
    or (p_section='queue' and not (rights.can_pack or rights.can_record_postage or rights.can_approve_finance)) then
    raise exception 'QUARTERMASTER section permission required' using errcode='42501';
  end if;
  select mode into strict mode_now from quartermaster84w.gate where singleton;

  if p_section='overview' then
    totals:=jsonb_build_object(
      'awaiting',case when rights.can_pack or rights.can_record_postage or rights.can_approve_finance then (select count(*) from quartermaster86.eligible_orders where stage='awaiting') end,
      'packing',case when rights.can_pack or rights.can_record_postage or rights.can_approve_finance then (select count(*) from quartermaster86.eligible_orders where stage='packing') end,
      'packed',case when rights.can_pack or rights.can_record_postage or rights.can_approve_finance then (select count(*) from quartermaster86.eligible_orders where stage='packed') end,
      'available',case when rights.can_pack or rights.can_receive then (select coalesce(sum(available),0) from quartermaster86.stock where not exists(select from quartermaster86.material_state a where a.sku=stock.sku and a.archived)) end,
      'reserved',case when rights.can_pack or rights.can_receive then (select coalesce(sum(reserved),0) from quartermaster86.stock where not exists(select from quartermaster86.material_state a where a.sku=stock.sku and a.archived)) end,
      'low',case when rights.can_pack or rights.can_receive then (select count(*) from quartermaster86.stock where available<=reorder_at and not exists(select from quartermaster86.material_state a where a.sku=stock.sku and a.archived)) end,
      'purchases',case when rights.can_receive then (
        select coalesce(jsonb_agg(to_jsonb(k) order by received_at desc,id desc),'[]')
        from (select p.id,p.sku,left(s.name,120) supplier,p.quantity,p.total_minor,p.received_at
          from quartermaster79.purchase p join ironclad69.suppliers s on s.id=p.supplier
          where exists(select from quartermaster79.movement mv where mv.purchase_id=p.id and mv.kind='purchase')
          order by p.received_at desc,p.id desc limit 5) k) end);
  end if;
  if p_section in ('packaging','choices') then
    select coalesce(jsonb_agg(x order by lower(x->>'title'),x->>'sku'),'[]'),count(*) into rows,matched_count
    from (select jsonb_build_object('sku',m.sku,'title',left(m.title,120),'inner_mm',m.inner_mm,
      'outer_mm',m.outer_mm,'tare_grams',m.tare_grams,'available',m.available,'reserved',m.reserved,
      'reorder_at',m.reorder_at,'low',m.available<=m.reorder_at,'description',d.description,
      'display_sku',coalesce(ms.display_sku,m.sku),'archived',coalesce(ms.archived,false),'pool_minor',round(b.value_minor),'pool_units',b.units,'pool_average',round(b.value_minor/nullif(b.units,0),4)) x
      from quartermaster86.stock m
      left join quartermaster86.descriptions d using(sku)
      left join quartermaster86.material_state ms using(sku)
      left join lateral (select * from quartermaster79.pool(m.sku)
        where rights.can_receive and p_section='packaging') b on true
      where (p_sku is null or m.sku=p_sku) and (p_filter<>'low' or m.available<=m.reorder_at and not coalesce(ms.archived,false))
        and (p_filter<>'archived' or coalesce(ms.archived,false))
        and (p_section<>'choices' or not coalesce(ms.archived,false))
        and (strpos(lower(m.sku||' '||m.title||' '||coalesce(ms.display_sku,'')),query_text)>0
          or exists(select from quartermaster86.sku_names a where a.sku=m.sku and strpos(lower(a.name),query_text)>0))
      order by lower(m.title),m.sku limit 26 offset p_page*page_size) page;
  elsif p_section='purchasing' then
    select coalesce(jsonb_agg(rowdata order by seq),'[]'),count(*) into rows,matched_count
    from (select row_number() over (order by
        case when p_sort='oldest' then p.received_at end, p.received_at desc,p.id desc) seq,
      jsonb_build_object('id',p.id,'sku',p.sku,'display_sku',coalesce(ms.display_sku,p.sku),
        'replacement',exists(select from quartermaster86.inventory_audit a where a.action='batch-cost' and a.after_state#>>'{replacement,id}'=p.id::text),
        'reversed',exists(select from quartermaster86.inventory_audit a where a.action='reverse-receipt' and a.purchase_id=p.id),'title',left(m.title,120),'supplier',left(s.name,120),'reference',p.reference,
        'quantity',p.quantity,'remaining',p.remaining,'total_minor',p.total_minor,'received_at',p.received_at) rowdata
      from quartermaster79.purchase p join ironclad69.suppliers s on s.id=p.supplier
      join quartermaster79.material m on m.sku=p.sku
      left join quartermaster86.material_state ms on ms.sku=p.sku
      where (p_sku is null or p.sku=p_sku) and (p_supplier is null or p.supplier=p_supplier)
      and (strpos(lower(p.reference||' '||p.sku||' '||coalesce(ms.display_sku,'')||' '||s.name),query_text)>0
          or exists(select from quartermaster86.purchase_names n where n.purchase_id=p.id and strpos(lower(n.reference),query_text)>0))
      order by seq limit 26 offset p_page*page_size) page;
  elsif p_section='suppliers' then
    select coalesce(jsonb_agg(x order by lower(x->>'name'),x->>'id'),'[]'),count(*) into rows,matched_count
    from (select jsonb_build_object('id',s.id,'name',left(s.name,120),'active',s.active,'currency',s.currency,
      'purchases',(select count(*) from quartermaster79.purchase p where p.supplier=s.id)) x
      from ironclad69.suppliers s where strpos(lower(s.name),query_text)>0
      order by lower(s.name),s.id limit 26 offset p_page*page_size) page;
  elsif p_section='queue' then
    with page as (
      select o.* from quartermaster86.eligible_orders o
      where (p_filter='all' or o.stage=p_filter)
        and strpos(lower(o.reference||' '||coalesce(o.sales_channel,'')),query_text)>0
      order by case when p_sort='oldest' then o.order_day end,o.order_day desc,o.reference desc,o.id
      limit 26 offset p_page*page_size
    )
    select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'reference',left(o.reference,64),'sales_channel',left(o.sales_channel,40),
      'order_day',o.order_day,'stage',o.stage,'pack_state',o.pack_state,'sku',o.sku,
      'postage_recorded',o.postage_id is not null,'picked',progress.picked,'required',progress.required,
      'finance',case when rights.can_approve_finance and o.stage='packed' then
        case when o.postage_id is null then 'needs-postage'
          when exists(select from quartermaster84w.finance_receipts fr join public.order_financial_records f on f.order_id=fr.order_id
            where fr.order_id=o.id and fr.result->>'outcome'='committed' and fr.result->>'revision'=f.revision::text) then 'approved'
          else 'review' end end)
      order by case when p_sort='oldest' then o.order_day end,o.order_day desc,o.reference desc,o.id),'[]'),count(*)
    into rows,matched_count from page o
    left join quartermaster79.packing pack on pack.order_id=o.id
    left join lateral (
      select sum(case when pack.state='packed' then wanted.value::int else coalesce(pp.picked,0) end) picked,
        sum(wanted.value::int) required
      from jsonb_each_text(case when pack.state in ('reserved','packed') then pack.picked else '{}'::jsonb end) wanted
      left join quartermaster79.pick_progress pp on pp.order_id=o.id and pp.component_id=wanted.key
    ) progress on true;
  elsif p_section in ('activity','overview') then
    with entries as (
      select 'receipt' kind,p.received_at happened,p.id::text key,null::text order_ref,p.sku,p.quantity,null::bigint amount
      from quartermaster79.purchase p where rights.can_receive
      union all
      select case l.action->>'kind' when 'reserve' then 'reservation' when 'release' then 'release' else 'pack' end,
        l.recorded_at,l.request_id::text,o.reference,null,null,null
      from quartermaster84w.command_log l join public.orders o on o.id=l.order_id
      where rights.can_pack and l.action->>'kind' in ('reserve','release','complete')
      union all
      select 'postage',e.at,e.id::text,o.reference,null,null,e.minor
      from quartermaster79.postage_evidence e join public.orders o on o.id=e.order_id where rights.can_record_postage
      union all
      select 'finance',r.recorded_at,f.request_id::text,o.reference,null,null,null
      from quartermaster84w.finance_receipts f join public.orders o on o.id=f.order_id
      join public.order_financial_revisions r on r.order_id=f.order_id and r.revision::text=f.result->>'revision'
      where rights.can_approve_finance and f.result->>'outcome'='committed'
      union all
      select 'adjustment',a.recorded_at,a.request_id::text,null,a.sku,null,null
      from quartermaster86.inventory_audit a where rights.can_receive
    ), page as (
      select * from entries
      where strpos(lower(kind||' '||coalesce(order_ref,'')||' '||coalesce(sku,'')),query_text)>0
      order by happened desc,kind,key limit case when p_section='overview' then 5 else 26 end
      offset case when p_section='overview' then 0 else p_page*page_size end
    )
    select coalesce(jsonb_agg(to_jsonb(p)-'key' order by happened desc,kind,key),'[]'),count(*)
      into rows,matched_count from page p;
  end if;
  if matched_count>page_size then rows:=rows-page_size; end if;
  response:=jsonb_build_object('schema',1,'mode',mode_now,'totals',totals,'rows',rows,
    'has_more',coalesce(matched_count>page_size,false) and p_page<399,
    'capabilities',jsonb_build_object('pack',rights.can_pack,'receive',rights.can_receive,
      'postage',rights.can_record_postage,'finance',rights.can_approve_finance));
  if octet_length(response::text)>96000 then raise exception 'QUARTERMASTER page exceeds limit' using errcode='22023'; end if;
  return response;
end $function$;
