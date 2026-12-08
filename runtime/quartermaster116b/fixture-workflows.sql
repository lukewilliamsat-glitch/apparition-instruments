CREATE OR REPLACE FUNCTION public.quartermaster84d_access()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  member uuid := ironclad69.actor();
  seats quartermaster84w.staff%rowtype;
  gate text;
begin
  select mode into strict gate from quartermaster84w.gate where singleton;
  select * into seats from quartermaster84w.staff where user_id=member;
  return jsonb_build_object('mode',gate,
    'packing',coalesce(seats.can_pack or seats.can_receive or seats.can_record_postage,false),
    'receive',coalesce(seats.can_receive,false),'finance',coalesce(seats.can_approve_finance,false));
end $function$;

CREATE OR REPLACE FUNCTION public.quartermaster84w_pack(p_order uuid, p_request uuid, p_generation bigint, p_revision bigint, p_action jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  operation text := p_action ->> 'kind';
  member uuid := quartermaster84w.actor(case when operation = 'postage' then 'postage' else 'pack' end);
  order_record public.orders%rowtype;
  pack quartermaster79.packing%rowtype;
  current_rev quartermaster84w.revision%rowtype;
  replay quartermaster84w.command_log%rowtype;
  wanted jsonb;
  result jsonb;
  material_sku text;
  available bigint;
  component text;
  quantity integer;
  previous integer;
  measured integer[];
  next_generation bigint := p_generation;
  next_revision bigint;
  allowed_fields text[];
  next_state text;
begin
  if p_request is null or p_generation is null or p_generation not between 0 and 9007199254740990
     or p_revision is null or p_revision not between 0 and 9007199254740990
     or jsonb_typeof(p_action) is distinct from 'object' or octet_length(p_action::text) > 4096
     or operation is null or operation not in ('reserve','pick','complete','release','postage') then
    raise exception 'Invalid workshop request' using errcode = '22023';
  end if;
  allowed_fields := case operation
    when 'reserve' then array['kind','sku']
    when 'pick' then array['kind','component','quantity']
    when 'release' then array['kind']
    when 'complete' then array['kind','purchase','mm','grams','format','tracking','estimate']
    when 'postage' then array['kind','minor','receipt']
  end;
  if exists (select 1 from jsonb_object_keys(p_action) key where not (key = any(allowed_fields))) then
    raise exception 'Unrecognised workshop field' using errcode = '22023';
  end if;
  next_revision := p_revision + 1;
  perform quartermaster84w.check_mode(operation = 'release');

  -- Lock the authoritative order before packing and materials. Orders still
  -- owns its payment, refund and dispatch fields and is never updated here.
  select * into order_record from public.orders where id = p_order for update;
  if not found then
    raise exception 'No accessible order' using errcode = '22023';
  end if;
  select * into replay from quartermaster84w.command_log where request_id = p_request;
  if found then
    if (replay.order_id, replay.actor, replay.generation, replay.revision, replay.action)
       is distinct from (p_order, member, p_generation, p_revision, p_action) then
      raise exception 'Workshop request conflict' using errcode = '23505';
    end if;
    return replay.result;
  end if;

  select * into pack from quartermaster79.packing where order_id = p_order for update;
  select * into current_rev from quartermaster84w.revision where order_id = p_order for update;
  if (coalesce(current_rev.generation, 0),coalesce(current_rev.revision, 0))
     is distinct from (p_generation,p_revision) then
    raise exception 'Packing generation or revision changed' using errcode = '40001';
  end if;

  if operation in ('reserve','pick','complete') then
    if order_record.fulfillment_applied_at is null
       or order_record.status not in ('pending','in_production','ready_to_dispatch')
       or (order_record.payment_status = 'paid' or order_record.payment_status = 'partially_refunded'
           and exists(select 1 from public.partial_refund_reviews r where r.order_id = p_order
             and r.refunded_pence = order_record.refunded_pence and r.refund_at = order_record.latest_refund_at)) is not true then
      raise exception 'Review the current paid, undispatched order first' using errcode = '23514';
    end if;
    wanted := quartermaster79.saved_bom(order_record.items);
  end if;

  if operation = 'reserve' then
    if pack.state is not null and pack.state <> 'released' then
      raise exception 'Order already has an active or completed pack' using errcode = '23514';
    end if;
    material_sku := p_action ->> 'sku';
    perform 1 from quartermaster79.material where sku = material_sku for update;
    if not found then
      raise exception 'Unknown packaging SKU' using errcode = '22023';
    end if;
    select m.quantity - (select count(*) from quartermaster79.packing k where k.sku=m.sku and k.state='reserved')
      into available from quartermaster79.material m where m.sku=material_sku;
    if available < 1 then
      raise exception 'No available packaging' using errcode = '23514';
    end if;
    insert into quartermaster79.packing(order_id, request_id, sku, picked, state)
      values (p_order, p_request, material_sku, wanted, 'reserved')
      on conflict (order_id) do update set request_id = excluded.request_id,
        sku = excluded.sku, picked = excluded.picked, state = excluded.state;
    delete from quartermaster79.pick_progress where order_id = p_order;
    next_generation := p_generation + 1;
    next_revision := 0;
    next_state := 'reserved';

  elsif operation = 'postage' then
    if pack.state is distinct from 'packed' or jsonb_typeof(p_action->'minor') is distinct from 'number'
       or (p_action->>'minor') !~ '^[0-9]{1,7}$'
       or coalesce(p_action->>'receipt','') !~ '^[A-Za-z0-9][A-Za-z0-9_.-]{2,99}$' then
      raise exception 'A completed pack and bounded postage evidence are required' using errcode = '23514';
    end if;
    insert into quartermaster79.postage_evidence(id, order_id, minor, receipt, actor)
    values (p_request,p_order,(p_action->>'minor')::integer,p_action->>'receipt',member);
    next_state := 'packed';

  elsif pack.state is distinct from 'reserved' then
    raise exception 'An active packing reservation is required' using errcode = '23514';

  elsif operation = 'release' then
    perform 1 from quartermaster79.material where sku = pack.sku for update;
    update quartermaster79.packing set state = 'released' where order_id = p_order;
    delete from quartermaster79.pick_progress where order_id = p_order;
    next_state := 'released';

  elsif pack.picked is distinct from wanted then
    raise exception 'The saved BOM has changed' using errcode = '40001';

  elsif operation = 'pick' then
    component := p_action ->> 'component';
    if component is null or not (wanted ? component) or jsonb_typeof(p_action->'quantity') is distinct from 'number'
       or (p_action->>'quantity') !~ '^[0-9]{1,5}$' then
      raise exception 'Invalid saved-BOM pick' using errcode = '22023';
    end if;
    quantity := (p_action->>'quantity')::integer;
    if quantity > (wanted->>component)::integer then
      raise exception 'Pick exceeds saved BOM' using errcode = '22023';
    end if;
    select picked into previous from quartermaster79.pick_progress where order_id=p_order and component_id=component;
    insert into quartermaster79.pick_progress(order_id,component_id,picked) values (p_order,component,quantity)
      on conflict (order_id,component_id) do update set picked=excluded.picked;
    insert into quartermaster79.pick_events(id,order_id,component_id,previous,picked,actor)
      values (p_request,p_order,component,coalesce(previous,0),quantity,member);
    next_state := 'reserved';

  else
    if exists (
      select 1 from jsonb_each_text(wanted) item
      left join quartermaster79.pick_progress picks on picks.order_id=p_order and picks.component_id=item.key
      where picks.picked is distinct from item.value::integer
    ) then
      raise exception 'Complete all saved-BOM picks before packing' using errcode = '23514';
    end if;
    if jsonb_typeof(p_action->'mm') is distinct from 'array' then
      raise exception 'Measured outer dimensions are required' using errcode = '22023';
    end if;
    measured := array(select value::integer from jsonb_array_elements_text(p_action->'mm'));
    next_state := quartermaster79.complete(p_order,pack.request_id,(p_action->>'purchase')::uuid,measured,
      (p_action->>'grams')::integer,p_action->>'format',p_action->>'tracking',(p_action->>'estimate')::bigint);
  end if;

  insert into quartermaster84w.revision values (p_order,next_generation,next_revision)
    on conflict (order_id) do update set generation=excluded.generation,revision=excluded.revision;
  result := jsonb_build_object('generation', next_generation, 'revision', next_revision, 'state', next_state);
  insert into quartermaster84w.command_log(request_id,order_id,actor,generation,revision,action,result)
    values (p_request,p_order,member,p_generation,p_revision,p_action,result);
  return result;
end;
$function$;

CREATE OR REPLACE FUNCTION quartermaster79.complete(p_order uuid, p_request uuid, p_purchase uuid, p_mm integer[], p_grams integer, p_service text, p_tracking text, p_estimate bigint)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k quartermaster79.packing%rowtype; m quartermaster79.material%rowtype; b quartermaster79.purchase%rowtype;
 n bigint; cost bigint; used integer; cap_mm integer[]; cap_grams integer; parcel integer[];
begin
 perform 1 from public.orders where id=p_order and payment_status in ('paid','partially_refunded') and fulfillment_applied_at is not null
    and status in ('pending','in_production','ready_to_dispatch') for share;
 if not found then raise exception 'Use an eligible paid unshipped order';end if;
 select * into strict k from quartermaster79.packing where order_id=p_order for update;
 if k.request_id<>p_request then raise exception 'Packing request mismatch';end if;
 if k.state='packed' then
  if (k.purchase_id,k.measured_mm,k.measured_grams,k.postal_class,k.tracking,k.estimated_postage_minor)
   is distinct from (p_purchase,p_mm,p_grams,p_service,p_tracking,p_estimate) then raise exception 'Conflicting packing replay';end if;
  return k.state;
 end if;
 if k.state<>'reserved' or array_ndims(p_mm) is distinct from 1 or array_length(p_mm,1) is distinct from 3
   or exists(select 1 from unnest(p_mm) d where d is null or d not between 1 and 1500) or p_grams is null or p_grams not between 1 and 25000
   or coalesce(p_service,'') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$'
   or (p_tracking is not null and p_tracking !~ '^[A-Za-z0-9][A-Za-z0-9 -]{3,47}$') then raise exception 'Invalid measured parcel';end if;
 select * into strict m from quartermaster79.material where sku=k.sku for update;
 select * into strict b from quartermaster79.purchase where id=p_purchase and sku=k.sku and remaining>0 for update;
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
 used:=b.quantity-b.remaining;
 -- Explicit evidence of the actual packaging batch and deterministic minor-unit allocation over that batch.
 cost:=(b.total_minor*(used+1))/b.quantity-(b.total_minor*used)/b.quantity;
 update quartermaster79.purchase set remaining=remaining-1 where id=b.id;
 update quartermaster79.material set quantity=quantity-1 where sku=k.sku returning quantity into n;
 insert into quartermaster79.movement(sku,quantity_delta,resulting,kind,purchase_id,order_id) values(k.sku,-1,n,'packed',b.id,p_order);
 update quartermaster79.packing set purchase_id=b.id,measured_mm=p_mm,measured_grams=p_grams,postal_class=p_service,tracking=p_tracking,
  estimated_postage_minor=p_estimate,actual_material_minor=cost,packed_at=clock_timestamp(),state='packed' where order_id=p_order;
 return 'packed'; -- Never update public.orders dispatch or send a communication here.
end $function$;

CREATE OR REPLACE FUNCTION quartermaster84w.actor(required_capability text)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  member uuid := ironclad69.actor();
begin
  if not exists (
    select 1 from quartermaster84w.staff s where s.user_id = member and
      case required_capability
        when 'pack' then s.can_pack
        when 'receive' then s.can_receive
        when 'postage' then s.can_record_postage
        else false
      end
  ) then
    raise exception 'Workshop staff permission required' using errcode = '42501';
  end if;
  return member;
end;
$function$;

CREATE OR REPLACE FUNCTION quartermaster84w.check_mode(release_only boolean)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  current_mode text;
begin
  select mode into strict current_mode from quartermaster84w.gate where singleton for share;
  if current_mode <> 'workshop' and not (release_only and current_mode = 'drain') then
    raise exception 'Workshop operation unavailable' using errcode = '42501';
  end if;
end;
$function$;
