CREATE OR REPLACE FUNCTION dominion79.requirements(items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare item jsonb; part jsonb; wanted jsonb:='{}'; component text; q bigint; n bigint; k text;
begin
 if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 100 then raise exception 'Invalid saved BOM'; end if;
 for item in select value from jsonb_array_elements(items) loop
  if jsonb_typeof(item->'quantity') is distinct from 'number' or coalesce(item->>'quantity','') !~ '^[1-9][0-9]{0,3}$' then raise exception 'Invalid saved quantity'; end if;
  q:=(item->>'quantity')::bigint;k:=item->>'type';
  if k='component' then
   component:=item->>'productId';if coalesce(component,'') !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$' then raise exception 'Invalid component identity';end if;
   wanted:=jsonb_set(wanted,array[component],to_jsonb(coalesce((wanted->>component)::bigint,0)+q));
  elsif k in ('kit','assembly') then
   if jsonb_typeof(item#>'{snapshot,stockRequirements}') is distinct from 'array' or jsonb_array_length(item#>'{snapshot,stockRequirements}') not between 1 and 100 then raise exception 'Invalid saved kit BOM';end if;
   for part in select value from jsonb_array_elements(item#>'{snapshot,stockRequirements}') loop
    component:=part->>'componentId';
    if coalesce(component,'') !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$' or jsonb_typeof(part->'quantity') is distinct from 'number' or coalesce(part->>'quantity','') !~ '^[1-9][0-9]{0,3}$' then raise exception 'Invalid saved component requirement'; end if;
    n:=(part->>'quantity')::bigint*q;
    wanted:=jsonb_set(wanted,array[component],to_jsonb(coalesce((wanted->>component)::bigint,0)+n));
   end loop;
  else raise exception 'Unsupported saved order item';end if;
 end loop;
 if (select count(*) from jsonb_object_keys(wanted))>100 or exists(select from jsonb_each_text(wanted) where value::bigint>10000) then raise exception 'Saved BOM exceeds limits';end if;
 return wanted;
end $function$;

CREATE OR REPLACE FUNCTION dominion79.reserve(p_order uuid, p_owner text, p_until timestamp with time zone)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o public.orders%rowtype; h dominion79.holds%rowtype; bom jsonb; selections jsonb:='{}';
 item jsonb; s uuid; c text; q bigint; ids uuid[]; n bigint; stock bigint;
begin
 if coalesce(p_owner,'') !~ '^[A-Za-z0-9:_-]{1,96}$' or p_until is null then raise exception 'Invalid reservation owner or deadline';end if;
 select * into strict o from public.orders where id=p_order for update;
 select * into h from dominion79.holds where order_id=p_order;
 if found then
  if h.owner_key<>p_owner or h.ends_at<>p_until or h.order_items_hash<>sha256(convert_to(o.items::text,'UTF8')) then raise exception 'Reservation replay differs' using errcode='23505'; end if;
  return h.state;
 end if;
 if (select mode from dominion79.lifecycle_control where singleton for share) is distinct from 'accepting' then
  raise exception 'New reservations are paused' using errcode='55000';end if;
 if o.sales_channel<>'WEBSITE' or o.payment_status<>'unpaid' or p_until<=clock_timestamp() or p_until>clock_timestamp()+interval '2 hours'
   or ironclad69.commerce_enabled() then raise exception 'Order is not eligible for a reservation'; end if;
 -- Serialise checks by stable owner; two browser requests cannot create concurrent owner holds past the cap.
 perform pg_advisory_xact_lock(hashtextextended('dominion79/owner/'||p_owner,0));
 if (select count(*) from dominion79.holds where owner_key=p_owner and state='held')>=3 then raise exception 'Too many open reservations';end if;
 bom:=dominion79.requirements(o.items);
 perform dominion79.locks(bom);
 for item in select value from jsonb_array_elements(o.items) where value#>'{snapshot,dominionSetId}' is not null loop
  if item->>'type'<>'component' then raise exception 'Explicit set must be an identified component line';end if;
  c:=item->>'productId';s:=(item#>>'{snapshot,dominionSetId}')::uuid;s:=coalesce(s,'00000000-0000-0000-0000-000000000000');
  if selections?c or (bom->>c)<>(item->>'quantity') then raise exception 'Mixed selection for a component needs review';end if;
  perform 1 from ironclad69.sets z where z.id=s and z.component_id=c and z.state='allocated' for update;
  if not found then raise exception 'Allocated set not available' using errcode='23514';end if;
  perform 1 from ironclad69.set_members sm join ironclad69.measurements m on m.id=sm.unit_id
  where sm.set_id=s and sm.active order by m.id for update of sm,m;
  select array_agg(m.id order by m.id),count(*) into ids,n from ironclad69.set_members sm
  join ironclad69.measurements m on m.id=sm.unit_id join ironclad69.batches b on b.id=m.batch_id
  where sm.set_id=s and sm.active and m.quality='accepted' and b.component_id=c;
  if n<>(bom->>c)::bigint or exists (select 1 from dominion79.active_units a where a.unit_id=any(ids)) then
   raise exception 'Measured units missing, protected or already reserved' using errcode='23514';
  end if;
  selections:=jsonb_set(selections,array[c],jsonb_build_object('set',s,'units',to_jsonb(ids)));
 end loop;
 for c,q in select key,value::bigint from jsonb_each_text(bom) order by key loop
  select quantity into strict stock from public.inventory where component_id=c;
  n:=coalesce(jsonb_array_length(selections#>array[c,'units']),0);
  if stock<dominion79.unavailable(c)+q-n then raise exception 'Insufficient unreserved stock' using errcode='23514';end if;
 end loop;
 insert into dominion79.holds(order_id,owner_key,components,selection,order_items_hash,ends_at) values(p_order,p_owner,bom,selections,sha256(convert_to(o.items::text,'UTF8')),p_until);
 for c,q in select key,value::bigint from jsonb_each_text(bom) order by key loop
  ids:=array(select jsonb_array_elements_text(selections#>array[c,'units'])::uuid);
  insert into dominion79.hold_lines values(p_order,c,q,ids);
  insert into dominion79.active_units select u,p_order from unnest(ids) u;
 end loop;
 return 'held';
end $function$;

CREATE OR REPLACE FUNCTION dominion79.unavailable(c text, own uuid DEFAULT NULL::uuid)
 RETURNS bigint
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select
  (select count(*) from ironclad69.measurements m join ironclad69.batches b on b.id=m.batch_id where b.component_id=c and
   (m.quality in ('quarantine','rejected') or exists(select 1 from ironclad69.set_members sm join ironclad69.sets s on s.id=sm.set_id where sm.unit_id=m.id and sm.active and s.state='allocated')))
  + (select coalesce(sum(l.quantity-cardinality(l.picked_units)),0)::bigint from dominion79.hold_lines l join dominion79.holds h using(order_id)
     where l.component_id=c and h.state='held' and h.order_id is distinct from own)
  + (case when to_regnamespace('commerce67') is not null then ironclad69.reservations(c) else 0 end);
$function$;

CREATE OR REPLACE FUNCTION dominion79.guard_inventory()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare own uuid; begin
 if new.quantity>=old.quantity then return new;end if;
 select h.order_id into own from dominion79.consuming h join dominion79.hold_lines l using(order_id)
  where h.transaction_id=pg_current_xact_id_if_assigned() and l.component_id=old.component_id;
 if new.quantity<dominion79.unavailable(old.component_id,own) then
   raise exception 'Count would breach reserved or protected stock' using errcode='23514';
 end if;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION ironclad69.track_inventory()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ctx ironclad69.stock_context%rowtype; delta bigint:=new.quantity-old.quantity; needed bigint; retired bigint; b record;
begin
 if not exists(select from ironclad69.tracking where component_id=new.component_id) then return new;end if;
 if new.stock_unit is distinct from old.stock_unit then raise exception 'Tracked inventory must retain its stock unit';end if;
 if delta=0 then return new;end if;
 delete from ironclad69.stock_context where component_id=new.component_id returning * into ctx;
 if delta>0 then
  insert into ironclad69.batches(component_id,origin,receipt_id,line_id,lot,notes,quantity,remaining,cost_minor,evidence)
  values(new.component_id,case when ctx.kind='receipt' then 'receipt' else 'adjustment' end,
   case when ctx.kind='receipt' then ctx.source end,ctx.line_id,coalesce(ctx.lot,''),coalesce(ctx.reason,''),delta,delta,ctx.cost_minor,coalesce(ctx.evidence,''));
 else
  needed:=-delta;
  for b in
   select q.id,q.remaining,count(m.id) filter(where m.quality<>'retired') live,
    count(m.id) filter(where m.quality not in('retired','accepted') or sm.unit_id is not null) protected
   from ironclad69.batches q left join ironclad69.measurements m on m.batch_id=q.id
   left join ironclad69.set_members sm on sm.unit_id=m.id and sm.active
   where q.component_id=new.component_id and q.remaining>0
   group by q.id
   order by case q.origin when 'opening' then 0 when 'adjustment' then 1 else 2 end,q.received_at,q.id
  loop
   delta:=least(b.remaining-b.protected,needed);
   if delta<=0 then continue;end if;
   retired:=greatest(0,delta-(b.remaining-b.live));
   if retired>0 then
    update ironclad69.measurements m set quality='retired' where m.id in(
     select s.id from ironclad69.measurements s where s.batch_id=b.id and s.quality='accepted'
     and not exists(select from ironclad69.set_members sm where sm.unit_id=s.id and sm.active)
     order by s.slot,s.id limit retired);
   end if;
   update ironclad69.batches set remaining=remaining-delta where id=b.id;
   needed:=needed-delta;exit when needed=0;
  end loop;
  if needed>0 then raise exception 'Count would consume allocated or quality-held stock' using errcode='23514';end if;
 end if;
 update ironclad69.tracking set revision=revision+1 where component_id=new.component_id;
 insert into ironclad69.movements(component_id,kind,previous,delta,resulting,reason,actor,source)
 values(new.component_id,coalesce(ctx.kind,'upstream'),old.quantity,new.quantity-old.quantity,new.quantity,
  coalesce(ctx.reason,'Authoritative stock change from existing inventory path; allocation inferred, not physical lot proof'),
  coalesce(ctx.actor,auth.uid()),ctx.source);
 return new;
end $function$;

CREATE OR REPLACE FUNCTION ironclad69.commerce_enabled()
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare enabled boolean;
begin
 if to_regnamespace('commerce67') is null then return false;end if;
 execute 'select enabled from commerce67.control' into strict enabled;
 return enabled is distinct from false;
end $function$;

CREATE OR REPLACE FUNCTION ironclad69.reservations(c text)
 RETURNS bigint
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare n bigint; begin
 if to_regnamespace('commerce67') is not null then raise exception 'Two reservation authorities cannot operate together';end if;
 select coalesce(sum(l.quantity-cardinality(l.picked_units)),0)::bigint into n
 from dominion79.hold_lines l join dominion79.holds h using(order_id) where l.component_id=c and h.state='held';
 return n;
end $function$;

CREATE OR REPLACE FUNCTION public.convergence92_prepare(p_order uuid, p_owner text, p_expiration bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
declare
 o public.orders%rowtype;
 saved convergence87.checkout_plans%rowtype;
 fingerprint text;
begin
 select * into strict o from public.orders where id=p_order for update;
 select * into saved from convergence87.checkout_plans where order_id=p_order for update;
 if found then
  if saved.account<>'acct_1UJUR9I4E9fIeEmD' or saved.currency<>o.currency or saved.expected_minor<>o.total_pence then
   raise exception 'Existing checkout needs review' using errcode='23514';
  end if;
 else
  if p_expiration is null or p_expiration-extract(epoch from clock_timestamp()) not between 2100 and 7200
    or o.total_pence not between 1 and 100000000 or o.currency<>'GBP'
    or o.stripe_checkout_session_id is not null then
   raise exception 'A new checkout plan cannot be created' using errcode='22023';
  end if;
  fingerprint:=encode(sha256(convert_to(format('["%s","acct_1UJUR9I4E9fIeEmD","GBP",%s,%s]',
    o.id,o.total_pence,p_expiration),'UTF8')),'hex');
  insert into convergence87.checkout_plans(order_id,account,currency,expected_minor,expiration,binding)
   values(o.id,'acct_1UJUR9I4E9fIeEmD','GBP',o.total_pence,p_expiration,fingerprint)
   returning * into saved;
 end if;
 perform dominion79.reserve(o.id,p_owner,to_timestamp(saved.expiration));
 return jsonb_build_object('orderId',o.id,'reference',o.reference,'account',saved.account,'currency',saved.currency,
  'expectedMinor',saved.expected_minor,'expiration',saved.expiration,'binding',saved.binding,
  'idempotencyKey','apparition79/'||saved.binding,'sessionId',saved.session_id,'mode','live','intent',saved.intent);
end $function$;

CREATE OR REPLACE FUNCTION public.convergence92_attach(p_order uuid, p_binding text, p_session text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
declare o public.orders%rowtype; saved convergence87.checkout_plans%rowtype;
begin
 select * into strict o from public.orders where id=p_order for update;
 select * into strict saved from convergence87.checkout_plans where order_id=p_order for update;
 if p_binding is null or saved.binding<>p_binding or p_session is null
    or p_session !~ '^cs_live_[A-Za-z0-9]{8,128}$'
    or (saved.session_id is not null and saved.session_id<>p_session)
    or (o.stripe_checkout_session_id is not null and o.stripe_checkout_session_id<>p_session)
    or saved.expected_minor<>o.total_pence or saved.currency<>o.currency then
  raise exception 'Checkout attachment conflict' using errcode='23505';
 end if;
 update convergence87.checkout_plans set session_id=p_session where order_id=p_order;
 update public.orders set stripe_checkout_session_id=p_session,updated_at=clock_timestamp()
  where id=p_order and stripe_checkout_session_id is null;
 return true;
end $function$;
