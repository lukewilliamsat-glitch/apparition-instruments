-- Ephemeral fixture. NEVER install fixture routines on hosted databases.
alter table ironclad69.batches alter id set default gen_random_uuid(),add line_id uuid, add lot text,add notes text,add evidence text,add received_at timestamptz default now();
alter table ironclad69.receipts alter id set default gen_random_uuid(),add actor uuid, add reference text, add notes text,add effective_date date;
alter table ironclad69.purchase_orders add revision int default 1,add reference text,add evidence text;
create table ironclad69.purchase_lines(id uuid primary key,po_id uuid,component_id text,quantity int,received int,merchandise_minor bigint,allocation_minor bigint);
create table ironclad69.requests(id uuid primary key,actor uuid,action text,body_hash bytea,result jsonb);
create table ironclad69.tracking(component_id text primary key,revision int default 0);
create table ironclad69.stock_context(component_id text primary key,kind text,reason text,actor uuid,source uuid,line_id uuid,cost_minor bigint,lot text,evidence text);
create table ironclad69.movements(component_id text,kind text,previous bigint,delta bigint,resulting bigint,reason text,actor uuid,source uuid);
create table ironclad69.measurements(id uuid,batch_id uuid,quality text,slot int);
create table ironclad69.sets(id uuid,component_id text,state text,released_at timestamptz);
create table ironclad69.set_members(unit_id uuid,set_id uuid,active boolean);
create table dominion79.hold_lines(order_id uuid,component_id text,quantity bigint,picked_units uuid[]);
create table dominion79.lifecycle_control(singleton boolean,mode text);
insert into dominion79.lifecycle_control values(true,'accepting');
create table dominion79.active_units(unit_id uuid primary key,order_id uuid);
create table dominion79.consuming(order_id uuid,transaction_id xid8);
create table dominion79.provider_events(provider_account text,event_key text,order_id uuid,fingerprint jsonb,outcome text,primary key(provider_account,event_key));
CREATE OR REPLACE FUNCTION ironclad69.clean(p text, lo integer, hi integer)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare s text:=trim(coalesce(p,''));
begin
 if length(s) not between lo and hi or s ~ '[[:cntrl:]]' then raise exception 'Invalid text length or characters';end if;
 return s;
end $function$;
CREATE OR REPLACE FUNCTION ironclad69.business_date(value text)
 RETURNS date
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare current_day date:=(now() at time zone 'Europe/London')::date; chosen date;
begin
 if value is null or value='' then return current_day;end if;
 if value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Enter a valid purchase or receipt date';end if;
 chosen:=value::date;
 if chosen<date '1900-01-01' or chosen>current_day then raise exception 'Date must not be in the future';end if;
 return chosen;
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
CREATE OR REPLACE FUNCTION dominion79.locks(wanted jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare c text; begin
 for c in select key from jsonb_each(wanted) order by key loop
  perform 1 from public.inventory i where i.component_id=c and i.stock_unit='item' for update;
  if not found then raise exception 'Unavailable stock identity' using errcode='23514';end if;
 end loop;
end $function$;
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
CREATE OR REPLACE FUNCTION ironclad69.enrol(c text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n bigint;
begin
 select quantity into strict n from public.inventory where component_id=c and stock_unit='item' for update;
 insert into ironclad69.tracking(component_id) values(c) on conflict do nothing;
 if not found then return;end if;
 if n>0 then insert into ironclad69.batches(component_id,origin,quantity,remaining) values(c,'opening',n,n);end if;
 insert into ironclad69.movements(component_id,kind,previous,delta,resulting,reason,actor)
 values(c,'opening',0,n,n,'Opening count; acquisition cost unknown',auth.uid());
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
CREATE OR REPLACE FUNCTION ironclad69.change_qty(c text, expected bigint, n bigint, kind text, why text, a uuid, src uuid, line uuid DEFAULT NULL::uuid, cost bigint DEFAULT NULL::bigint, lot text DEFAULT ''::text, evidence text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare current_quantity bigint;
begin
 perform ironclad69.enrol(c);
 select quantity into strict current_quantity from public.inventory where component_id=c for update;
 if expected is not null and current_quantity<>expected then raise exception 'Stock changed; refresh before adjusting' using errcode='40001';end if;
 if n<0 or n>9007199254740991 then raise exception 'Unsafe resulting stock quantity';end if;
 if n=current_quantity then return;end if;
 insert into ironclad69.stock_context values(c,kind,why,a,src,line,cost,lot,evidence);
 update public.inventory set quantity=n,updated_at=now() where component_id=c;
 if exists(select from ironclad69.stock_context where component_id=c) then raise exception 'No inventory receipt recorded';end if;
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
CREATE OR REPLACE FUNCTION dominion79.release_verified(p_order uuid, p_session text, p_provider_state text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o public.orders%rowtype;h dominion79.holds%rowtype; next_state text;
begin
 select * into strict o from public.orders where id=p_order for update;
 select * into strict h from dominion79.holds where order_id=p_order for update;
 if p_session is null or p_session is distinct from o.stripe_checkout_session_id or coalesce(p_provider_state,'') not in ('expired-unpaid','cancelled-unpaid')
 then raise exception 'Verified attached unpaid session required';end if;
 if h.state='consumed' or o.payment_status<>'unpaid' then raise exception 'Paid order cannot release stock';end if;
 next_state:=case when p_provider_state='expired-unpaid' then 'expired' else 'released' end;
 if h.state<>'held' then
  if h.state=next_state then return h.state;else raise exception 'Already resolved by another provider state';end if;
 end if;
 -- Signed/provider-verified unpaid expiry is authoritative, including early expiry.
 perform dominion79.locks(h.components);
 delete from dominion79.active_units where order_id=p_order;
 update dominion79.holds set state=next_state,resolved_at=clock_timestamp() where order_id=p_order;
 return next_state;
end $function$;
CREATE OR REPLACE FUNCTION dominion79.consume(p_order uuid, p_account text, p_event text, p_ref text, p_session text, p_intent text, p_amount bigint, p_currency text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o public.orders%rowtype; h dominion79.holds%rowtype; l record; b record; body jsonb; prior jsonb;
 previous jsonb:='{}'; old_units uuid[]; retired uuid[]; expected_total bigint; actual bigint;
 allocations jsonb; result text; s uuid;
begin
 if coalesce(p_account,'') !~ '^[A-Za-z0-9:_-]{1,96}$' or coalesce(p_event,'') !~ '^evt_[A-Za-z0-9_]{1,110}$'
    or coalesce(p_intent,'') !~ '^pi_[A-Za-z0-9_]{1,110}$' then raise exception 'Invalid provider correlation';end if;
 select * into strict o from public.orders where id=p_order for update;
 select * into strict h from dominion79.holds where order_id=p_order for update;
 body:=jsonb_build_array(p_order,p_ref,p_session,p_intent,p_amount,lower(p_currency));
 insert into dominion79.provider_events(provider_account,event_key,order_id,fingerprint)
 values(p_account,p_event,p_order,body) on conflict do nothing;
 if not found then
  select e.fingerprint into strict prior from dominion79.provider_events e where provider_account=p_account and event_key=p_event;
  if body<>prior then raise exception 'Conflicting provider event replay' using errcode='23505';end if;
  return 'duplicate';
 end if;
 if p_session is null or p_session is distinct from o.stripe_checkout_session_id or p_ref is distinct from o.reference
   or p_amount is distinct from o.total_pence or lower(p_currency) is distinct from lower(o.currency) then
   raise exception 'Provider does not match saved order' using errcode='23514';end if;
 if h.state='consumed' then
  if o.stripe_payment_intent_id is distinct from p_intent then raise exception 'Payment intent differs from consumed order' using errcode='23514';end if;
  update dominion79.provider_events set outcome='duplicate' where provider_account=p_account and event_key=p_event;
  return 'duplicate';
 end if;
 if h.state<>'held' or h.order_items_hash<>sha256(convert_to(o.items::text,'UTF8')) then raise exception 'Payment needs review: hold no longer usable' using errcode='23514';end if;
 perform dominion79.locks(h.components);
 insert into dominion79.consuming values(p_order,pg_current_xact_id());
 for l in select * from dominion79.hold_lines where order_id=p_order order by component_id loop
  select quantity into strict actual from public.inventory where component_id=l.component_id;
  if (select count(*) from ironclad69.batches b0 where b0.component_id=l.component_id and b0.remaining>0)>250
    then raise exception 'Batch history needs manual bounded review';end if;
  select coalesce(jsonb_object_agg(id,remaining),'{}'::jsonb) into allocations from ironclad69.batches where component_id=l.component_id and remaining>0;
  if (select count(*) from ironclad69.measurements m join ironclad69.batches b0 on b0.id=m.batch_id where b0.component_id=l.component_id and m.quality='accepted')>1000 then
   raise exception 'Measurement history needs manual bounded review';end if;
  select coalesce(array_agg(m.id order by m.id),'{}'::uuid[]) into old_units from ironclad69.measurements m
   join ironclad69.batches b0 on b0.id=m.batch_id where b0.component_id=l.component_id and m.quality='accepted';
  previous:=jsonb_set(previous,array[l.component_id],jsonb_build_object('physical',actual,'batches',allocations,'units',to_jsonb(old_units)));
  if cardinality(l.picked_units)>0 then
   s:=(h.selection#>>array[l.component_id,'set'])::uuid;
   -- Never consume a changed set or accept an inferred physical pick as matched evidence.
   if array(select m.id from ironclad69.set_members sm join ironclad69.measurements m on m.id=sm.unit_id
    where sm.set_id=s and sm.active and m.quality='accepted' order by m.id)<>l.picked_units
    or not exists(select from ironclad69.sets where id=s and state='allocated') then raise exception 'Reserved set changed';end if;
   update ironclad69.set_members set active=false where set_id=s and active;
   update ironclad69.sets set state='released',released_at=clock_timestamp() where id=s;
  end if;
 end loop;
 select public.fulfil_paid_stripe_checkout(p_event,'checkout.session.completed',p_order,p_ref,p_session,p_intent,p_amount,p_currency) into result;
 if result is distinct from 'paid' then raise exception 'Legacy fulfilment did not commit the reserved order';end if;
 for l in select * from dominion79.hold_lines where order_id=p_order order by component_id loop
  select quantity into strict actual from public.inventory where component_id=l.component_id;
  if (previous#>>array[l.component_id,'physical'])::bigint-actual<>l.quantity then raise exception 'Physical stock deduction differs';end if;
  select coalesce(jsonb_agg(jsonb_build_object('batch',b0.id,'quantity',a.value::bigint-b0.remaining,
    'basis',case when b0.cost_minor is null then 'unknown' else 'estimated-batch' end,
    'batchCostMinor',b0.cost_minor,'batchUnits',b0.quantity) order by b0.id),'[]'::jsonb) into allocations
   from jsonb_each_text(previous#>array[l.component_id,'batches']) a join ironclad69.batches b0 on b0.id=a.key::uuid
   where a.value::bigint>b0.remaining;
  retired:=array(select m.id from jsonb_array_elements_text(previous#>array[l.component_id,'units']) prior_unit
    join ironclad69.measurements m on m.id=prior_unit.value::uuid where m.quality='retired' order by m.id);
  if cardinality(l.picked_units)>0 and retired<>l.picked_units then
   raise exception 'The legacy batch selection does not prove the measured pick' using errcode='23514';
  end if;
  if exists(select from ironclad69.tracking t where t.component_id=l.component_id) then
   select coalesce(sum((v->>'quantity')::bigint),0) into expected_total from jsonb_array_elements(allocations) v;
   if expected_total<>l.quantity then raise exception 'IRONCLAD batch movement does not reconcile with stock' using errcode='23514';end if;
  end if;
  insert into dominion79.provenance(order_id,component_id,quantity,batches,measured_units)
   values(p_order,l.component_id,l.quantity,allocations,l.picked_units);
 end loop;
 delete from dominion79.consuming where order_id=p_order;
 delete from dominion79.active_units where order_id=p_order;
 update dominion79.holds set state='consumed',resolved_at=clock_timestamp() where order_id=p_order;
 update dominion79.provider_events set outcome='paid' where provider_account=p_account and event_key=p_event;
 return 'paid';
end $function$;
CREATE OR REPLACE FUNCTION public.ironclad69_weighted(p_components text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform ironclad69.actor();
 if cardinality(p_components)>100 then raise exception 'Select at most 100 components' using errcode='22023';end if;
 return (select coalesce(jsonb_object_agg(id,ironclad69.weighted_pool(id)),'{}') from
   (select distinct id from unnest(p_components) id where length(id) between 1 and 100) selected);
end $function$;
CREATE OR REPLACE FUNCTION public.ironclad69_write(p_id uuid, p_action text, p_body jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
<<draft_work>>
declare a uuid:=ironclad69.actor(); old_req ironclad69.requests%rowtype; h bytea; o ironclad69.purchase_orders%rowtype;
 l ironclad69.purchase_lines%rowtype; b ironclad69.batches%rowtype; s ironclad69.sets%rowtype; x jsonb; y jsonb;
 id uuid; supplier uuid; rid uuid; sid uuid; c text; why text; currency_code text; method text; part text;
 n bigint; prev bigint; expected bigint; total bigint:=0; weights bigint:=0; cumulative bigint:=0; assigned bigint:=0; nw bigint;
 qty int; price bigint; merch bigint; alloc bigint; count_lines int:=0; seq int:=0; live_count int;
 chosen uuid[]; incoming jsonb; items jsonb:='[]'; response jsonb; r record; quick_ref text; quick_lines jsonb; quick_order uuid; quick_receipt jsonb;
begin
 if p_id is null or jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>25000 then raise exception 'Invalid request size or type';end if;
 h:=sha256(convert_to(p_body::text,'UTF8'));
 insert into ironclad69.requests(id,actor,action,body_hash) values(p_id,a,p_action,h) on conflict do nothing;
 if not found then
  select * into strict old_req from ironclad69.requests where ironclad69.requests.id=p_id;
  if old_req.actor<>a or old_req.action<>p_action or old_req.body_hash<>h then raise exception 'Request already used for different inputs' using errcode='23505';end if;
  return old_req.result||jsonb_build_object('replayed',true);
 end if;
 case p_action
 when 'recordCost' then
  response:=ironclad69.capture_cost(a,p_body);
 when 'supplier' then
  if coalesce(p_body->>'site','')<>'' and p_body->>'site' !~ '^https?://[^[:space:]]+$' then raise exception 'Enter an HTTP(S) supplier URL';end if;
  insert into ironclad69.suppliers(name,reference,site,contact,location,currency,notes)
  values(ironclad69.clean(p_body->>'name',1,120),ironclad69.clean(p_body->>'reference',0,100),ironclad69.clean(p_body->>'site',0,250),
   ironclad69.clean(p_body->>'contact',0,200),ironclad69.clean(p_body->>'location',0,120),
   upper(ironclad69.clean(p_body->>'currency',3,3)),ironclad69.clean(p_body->>'notes',0,600)) returning ironclad69.suppliers.id into id;
  response:=jsonb_build_object('id',id);
 when 'supplierArchive' then
  update ironclad69.suppliers set active=false where ironclad69.suppliers.id=(p_body->>'id')::uuid returning ironclad69.suppliers.id into strict id;
  response:=jsonb_build_object('id',id,'active',false);
 when 'openingEvidence' then
  select * into strict b from ironclad69.batches q where q.id=(p_body->>'batchId')::uuid for update;
  if b.origin<>'opening' or b.cost_minor is not null then raise exception 'Only a previously unknown opening batch can be evidenced';end if;
  n:=ironclad69.integer(p_body->'totalMinor',0,1000000000000);
  why:=ironclad69.clean(p_body->>'evidence',8,300);
  insert into ironclad69.opening_evidence(batch_id,total_minor,effective_date,evidence,actor)
   values(b.id,n,ironclad69.business_date(p_body->>'date'),why,a);
  update ironclad69.batches q set cost_minor=n,evidence=why,cost_evidence_date=ironclad69.business_date(p_body->>'date') where q.id=b.id;
  response:=jsonb_build_object('id',b.id,'costMinor',n);
 when 'quickPurchase' then
  if nullif(p_body->>'date','') is null then raise exception 'Choose the actual purchase or receipt date';end if;
  quick_ref:=nullif(ironclad69.clean(p_body->>'reference',0,100),'');
  if quick_ref is null then
    -- No second stock increment for a duplicate unreferenced purchase.
    quick_ref:='QS-'||left(md5((p_body-'notes'-'reference')::text),24);
  end if;
  quick_order:=(public.ironclad69_write(md5(p_id::text||':draft')::uuid,'purchase',
   p_body||jsonb_build_object('reference',quick_ref))->>'id')::uuid;
  perform public.ironclad69_write(md5(p_id::text||':order')::uuid,'purchaseState',jsonb_build_object('id',quick_order,'state','ordered'));
  select jsonb_agg(jsonb_build_object('lineId',pl.id,'quantity',pl.quantity) order by pl.seq)
   into quick_lines from ironclad69.purchase_lines pl where pl.po_id=quick_order;
  quick_receipt:=public.ironclad69_write(md5(p_id::text||':receive')::uuid,'receive',
   jsonb_build_object('id',quick_order,'reference',quick_ref,'date',p_body->>'date','notes',p_body->>'notes','lines',quick_lines));
  response:=quick_receipt||jsonb_build_object('purchaseId',quick_order,'reference',quick_ref);
 when 'purchase','purchaseEdit' then
  supplier:=(p_body->>'supplierId')::uuid;
  select currency into strict currency_code from ironclad69.suppliers where ironclad69.suppliers.id=supplier and active for share;
  currency_code:=upper(ironclad69.clean(coalesce(p_body->>'currency',currency_code),3,3));
  why:=ironclad69.clean(p_body->>'evidence',0,300);
  method:=p_body->>'method';
  if method is null or method not in('quantity','value','manual') then raise exception 'Choose an allocation method';end if;
  y:=coalesce(p_body->'charges','{}');if jsonb_typeof(y)<>'object' or exists(select key from jsonb_object_keys(y) key where key not in('freight','duty','nonRecoverableTax','extra','credit')) then raise exception 'Invalid charge classification';end if;
  for x in select value from jsonb_each(y) loop perform ironclad69.integer(x,0,1000000000);end loop;
  select coalesce(sum(case when key='credit' then -(value::text)::bigint else (value::text)::bigint end),0) into total from jsonb_each(y);
  incoming:=p_body->'lines';
  if jsonb_typeof(incoming) is distinct from 'array' or jsonb_array_length(incoming) not between 1 and 30 then raise exception 'Enter one to 30 purchase lines';end if;
  for x in select value from jsonb_array_elements(incoming) loop
   qty:=ironclad69.integer(x->'quantity',1,100000);price:=case when currency_code<>'GBP' and coalesce(jsonb_typeof(x->'unitMinor'),'null')='null'
    then null else ironclad69.integer(x->'unitMinor',0,100000000) end;
   merch:=case
     when currency_code='GBP' and coalesce(jsonb_typeof(x->'gbpMinor'),'null')='null' then qty*price
     else ironclad69.integer(x->'gbpMinor',0,1000000000000) end;
   weights:=weights+case when method='quantity' then qty when method='value' then merch else 0 end;
  end loop;
  if method='value' and weights=0 and total<>0 then raise exception 'Value allocation requires positive merchandise';end if;
  if p_action='purchaseEdit' then
   select * into strict o from ironclad69.purchase_orders q where q.id=(p_body->>'id')::uuid for update;
   if o.state<>'draft' or exists(select from ironclad69.purchase_lines where po_id=o.id and received<>0) then
    raise exception 'Only unreceived drafts can be edited';
   end if;
   if o.revision<>ironclad69.integer(p_body->'revision',0,9007199254740991) then
    raise exception 'Purchase draft changed; reload before saving' using errcode='40001';
   end if;
   id:=o.id;
   update ironclad69.purchase_orders q set supplier_id=supplier,reference=ironclad69.clean(p_body->>'reference',1,100),
    currency=currency_code,method=draft_work.method,charges=y,evidence=why,
    purchase_date=ironclad69.business_date(p_body->>'date'),notes=ironclad69.clean(p_body->>'notes',0,300),revision=o.revision+1 where q.id=draft_work.id;
   delete from ironclad69.purchase_lines pl where pl.po_id=draft_work.id;
  else
   insert into ironclad69.purchase_orders(supplier_id,reference,currency,method,charges,evidence,actor,purchase_date,notes)
   values(supplier,ironclad69.clean(p_body->>'reference',1,100),currency_code,method,y,why,a,
    ironclad69.business_date(p_body->>'date'),ironclad69.clean(p_body->>'notes',0,300)) returning ironclad69.purchase_orders.id into id;
  end if;
  for x in select value from jsonb_array_elements(incoming) loop
   seq:=seq+1;c:=ironclad69.clean(x->>'componentId',1,120);part:=ironclad69.clean(x->>'partNo',0,100);
   if not exists(select from public.inventory where component_id=c and stock_unit='item') then raise exception 'Component requires existing item inventory';end if;
   qty:=ironclad69.integer(x->'quantity',1,100000);price:=case when currency_code<>'GBP' and coalesce(jsonb_typeof(x->'unitMinor'),'null')='null'
    then null else ironclad69.integer(x->'unitMinor',0,100000000) end;
   merch:=case
     when currency_code='GBP' and coalesce(jsonb_typeof(x->'gbpMinor'),'null')='null' then qty*price
     else ironclad69.integer(x->'gbpMinor',0,1000000000000) end;
   if method='manual' then alloc:=ironclad69.integer(x->'allocationMinor',-10000000000,10000000000);
   elsif weights=0 then alloc:=0;
   else
    cumulative:=cumulative+case when method='quantity' then qty else merch end;
    nw:=trunc(total::numeric*cumulative/weights)::bigint;alloc:=nw-assigned;
   end if;
   assigned:=assigned+alloc;
   insert into ironclad69.purchase_lines(po_id,seq,component_id,part_no,quantity,supplier_unit_minor,merchandise_minor,allocation_minor)
   values(id,seq,c,part,qty,price,merch,alloc);
   if part<>'' then insert into ironclad69.supplier_parts values(supplier,c,part) on conflict do nothing;end if;
  end loop;
  if assigned<>total then raise exception 'Shared costs must reconcile to the purchase total';end if;
  response:=jsonb_build_object('id',id,'state','draft','allocatedMinor',assigned);
 when 'purchaseState' then
  select * into strict o from ironclad69.purchase_orders q where q.id=(p_body->>'id')::uuid for update;
  why:=p_body->>'state';
  if why is null or not ((o.state='draft' and why in('ordered','cancelled')) or (o.state='ordered' and why='cancelled')) then raise exception 'Purchase state cannot be changed';end if;
  update ironclad69.purchase_orders q set state=why,revision=q.revision+1 where q.id=o.id;response:=jsonb_build_object('id',o.id,'state',why);
 when 'receive' then
  select * into strict o from ironclad69.purchase_orders q where q.id=(p_body->>'id')::uuid for update;
  if o.state not in('ordered','partial') then raise exception 'Only an outstanding purchase can be received';end if;
  incoming:=p_body->'lines';
  if jsonb_typeof(incoming) is distinct from 'array' or jsonb_array_length(incoming) not between 1 and 30 then raise exception 'Enter one to 30 receipt lines';end if;
  if (select count(distinct v->>'lineId') from jsonb_array_elements(incoming) v)<>jsonb_array_length(incoming) then raise exception 'Duplicate receipt line';end if;
  -- Global lock order: purchase header then component_id across all receipts.
  perform 1 from public.inventory i where i.component_id in(select pl.component_id from ironclad69.purchase_lines pl where pl.po_id=o.id)
   order by i.component_id for update;
  why:=ironclad69.clean(p_body->>'notes',0,300);
  insert into ironclad69.receipts(po_id,actor,reference,notes,effective_date) values(o.id,a,ironclad69.clean(p_body->>'reference',1,100),why,ironclad69.business_date(p_body->>'date'))
  returning ironclad69.receipts.id into rid;
  for x in select value from jsonb_array_elements(incoming) loop
   select * into strict l from ironclad69.purchase_lines pl where pl.id=(x->>'lineId')::uuid and pl.po_id=o.id for update;
   qty:=ironclad69.integer(x->'quantity',1,100000);
   if qty>l.quantity-l.received then raise exception 'Receipt exceeds outstanding purchase quantity';end if;
   select quantity into strict prev from public.inventory where component_id=l.component_id;
   merch:=l.merchandise_minor+l.allocation_minor;
   alloc:=trunc(merch::numeric*(l.received+qty)/l.quantity)::bigint-trunc(merch::numeric*l.received/l.quantity)::bigint;
   perform ironclad69.change_qty(l.component_id,prev,prev+qty,'receipt','Purchase receipt: '||coalesce(nullif(why,''),'stock received'),a,rid,l.id,
    alloc,ironclad69.clean(x->>'lot',0,100),'Purchase '||o.reference||case when o.evidence<>'' then ' · '||o.evidence else '' end);
   update ironclad69.purchase_lines pl set received=received+qty where pl.id=l.id;
   select q.id into strict id from ironclad69.batches q where q.receipt_id=rid and q.line_id=l.id;
   items:=items||jsonb_build_array(jsonb_build_object('batchId',id,'quantity',qty,'costMinor',alloc));
  end loop;
  why:=case when exists(select from ironclad69.purchase_lines where po_id=o.id and received<quantity) then 'partial' else 'received' end;
  update ironclad69.purchase_orders q set state=why,revision=q.revision+1 where q.id=o.id;
  response:=jsonb_build_object('id',rid,'state',why,'batches',items);
 when 'adjust' then
  c:=p_body->>'componentId';n:=ironclad69.integer(p_body->'quantity',0,9007199254740991);
  expected:=ironclad69.integer(p_body->'expected',0,9007199254740991);why:=ironclad69.clean(p_body->>'reason',5,300);
  if p_body->>'kind' is null or p_body->>'kind' not in('adjustment','damage','return') then raise exception 'Invalid adjustment type';end if;
  if (p_body->>'kind'='damage' and n>=expected) or (p_body->>'kind'='return' and n<=expected) then raise exception 'Quantity direction does not match adjustment type';end if;
  perform 1 from public.inventory where component_id=c for update;
  select revision into prev from ironclad69.tracking t where t.component_id=c;
  if prev is not null and (not p_body?'expectedRevision' or p_body->'expectedRevision'='null' or
   ironclad69.integer(p_body->'expectedRevision',0,9007199254740991)<>prev) then
   raise exception 'Stock revision changed; refresh before adjusting' using errcode='40001';
  end if;
  perform ironclad69.change_qty(c,expected,n,p_body->>'kind',why,a,p_id);response:=jsonb_build_object('quantity',n);
 when 'threshold' then
  c:=p_body->>'componentId';perform ironclad69.enrol(c);
  qty:=ironclad69.integer(p_body->'low',0,1000000);n:=ironclad69.integer(p_body->'target',qty,1000000);
  update ironclad69.tracking set low=qty,target=n where component_id=c;
  response:=jsonb_build_object('componentId',c,'low',qty,'target',n);
 when 'measure' then
  select * into strict b from ironclad69.batches q where q.id=(p_body->>'batchId')::uuid;
  perform 1 from public.inventory where component_id=b.component_id for update;
  select * into strict b from ironclad69.batches q where q.id=b.id for update;
  if not exists(select from public.components q where q.id=b.component_id and lower(q.category) in('potentiometer','potentiometers')) then raise exception 'Precision measurements require a potentiometer';end if;
  incoming:=p_body->'units';if jsonb_typeof(incoming) is distinct from 'array' or jsonb_array_length(incoming) not between 1 and 100 then raise exception 'Enter one to 100 readings';end if;
  n:=ironclad69.integer(p_body->'nominalOhm',100,10000000);
  part:=ironclad69.clean(p_body->>'taper',1,40);why:=ironclad69.clean(p_body->>'shaft',1,60);
  for x in select value from jsonb_array_elements(incoming) loop
   qty:=ironclad69.integer(x->'slot',1,1000000);price:=ironclad69.integer(x->'ohm',100,10000000);
   y:=jsonb_build_object('quality',coalesce(x->>'quality','accepted'));
   if y->>'quality' not in ('accepted','quarantine','rejected') then raise exception 'Unknown measurement quality';end if;
   if y->>'quality'<>'accepted' then perform ironclad69.require_bench(b.component_id);end if;
   if exists(select from ironclad69.measurements m join ironclad69.set_members sm on sm.unit_id=m.id and sm.active where m.batch_id=b.id and m.slot=qty)
    or exists(select from ironclad69.measurements m where m.batch_id=b.id and m.slot=qty and m.quality='retired')
    then raise exception 'Allocated or retired readings cannot be changed';end if;
   insert into ironclad69.measurements(batch_id,slot,nominal_ohm,resistance_ohm,quality,taper,shaft,notes,actor)
   values(b.id,qty,n,price,y->>'quality',part,why,ironclad69.clean(x->>'notes',0,250),a)
   on conflict(batch_id,slot) do update set nominal_ohm=excluded.nominal_ohm,resistance_ohm=excluded.resistance_ohm,
    quality=excluded.quality,taper=excluded.taper,shaft=excluded.shaft,notes=excluded.notes,actor=excluded.actor,measured_at=now();
  end loop;
  select count(*) into live_count from ironclad69.measurements where batch_id=b.id and quality<>'retired';
  if live_count>b.remaining then raise exception 'Recorded readings would exceed remaining batch quantity';end if;
  update ironclad69.tracking set revision=revision+1 where component_id=b.component_id;
  response:=jsonb_build_object('batchId',b.id,'measured',live_count);
 when 'allocate' then
  c:=ironclad69.clean(p_body->>'componentId',1,120);qty:=ironclad69.integer(p_body->'toleranceBp',0,2000);
  perform 1 from public.inventory where component_id=c for update;
  -- Physical bench commitments are isolated from all current sales paths.
  perform ironclad69.require_bench(c);
  incoming:=p_body->'unitIds';
  if jsonb_typeof(incoming) is distinct from 'array' or jsonb_array_length(incoming) not in(2,4) then raise exception 'Select two or four units';end if;
  select array_agg(v::uuid order by v) into chosen from jsonb_array_elements_text(incoming) v;
  select count(*),count(distinct (m.nominal_ohm,lower(m.taper),lower(m.shaft))),min(m.resistance_ohm),max(m.resistance_ohm)
   into count_lines,live_count,prev,n
   from ironclad69.measurements m join ironclad69.batches q on q.id=m.batch_id
   where m.id=any(chosen) and q.component_id=c and m.quality='accepted'
   and not exists(select from ironclad69.set_members sm where sm.unit_id=m.id and sm.active);
  if count_lines<>cardinality(chosen) or live_count<>1 or (n-prev)*10000>prev*qty then raise exception 'Units are unavailable, incompatible, or exceed the tolerance';end if;
  insert into ironclad69.sets(component_id,tolerance_bp,state,actor) values(c,qty,'allocated',a) returning ironclad69.sets.id into id;
  insert into ironclad69.set_members(set_id,unit_id) select id,u from unnest(chosen) u;
  select quantity into strict n from public.inventory where component_id=c;
  update ironclad69.tracking set revision=revision+1 where component_id=c;
  insert into ironclad69.movements(component_id,kind,previous,delta,resulting,reason,actor,source)
  values(c,'set_allocation',n,0,n,'Bench set allocated; no physical deduction',a,id);
  response:=jsonb_build_object('id',id,'state','allocated','unitIds',chosen);
 when 'release' then
  select * into strict s from ironclad69.sets q where q.id=(p_body->>'id')::uuid;
  perform 1 from public.inventory where component_id=s.component_id for update;
  select * into strict s from ironclad69.sets q where q.id=s.id for update;
  why:=ironclad69.clean(p_body->>'reason',5,300);if s.state<>'allocated' then raise exception 'Set already released';end if;
  if ironclad69.reservations(s.component_id)>0 then raise exception 'Resolve the Commerce hold before releasing bench units';end if;
  update ironclad69.set_members set active=false where set_id=s.id;
  update ironclad69.sets q set state='released',released_at=now() where q.id=s.id;
  select quantity into strict n from public.inventory where component_id=s.component_id;
  update ironclad69.tracking set revision=revision+1 where component_id=s.component_id;
  insert into ironclad69.movements(component_id,kind,previous,delta,resulting,reason,actor,source)
  values(s.component_id,'set_release',n,0,n,why,a,s.id);response:=jsonb_build_object('id',s.id,'state','released');
 when 'stocktakeOpen' then
  incoming:=p_body->'componentIds';
  if jsonb_typeof(incoming) is distinct from 'array' or jsonb_array_length(incoming) not between 1 and 50
   or (select count(distinct v) from jsonb_array_elements_text(incoming) v)<>jsonb_array_length(incoming) then raise exception 'Select one to 50 distinct components';end if;
  insert into ironclad69.stocktakes(actor,reason) values(a,ironclad69.clean(p_body->>'reason',5,300)) returning ironclad69.stocktakes.id into sid;
  for c in select v from jsonb_array_elements_text(incoming) v order by v loop
   perform ironclad69.enrol(c);
   insert into ironclad69.stocktake_lines(stocktake_id,component_id,expected,revision)
   select sid,c,i.quantity,t.revision from public.inventory i join ironclad69.tracking t using(component_id) where i.component_id=c;
  end loop;
  response:=jsonb_build_object('id',sid,'state','open');
 when 'stocktakeApply' then
  sid:=(p_body->>'id')::uuid;perform 1 from ironclad69.stocktakes q where q.id=sid and state='open' for update;
  if not found then raise exception 'Stocktake is not open';end if;
  why:=ironclad69.clean(p_body->>'reason',5,300);
  incoming:=p_body->'counts';
  if p_body->'confirmed' is distinct from 'true'::jsonb or jsonb_typeof(incoming) is distinct from 'object'
   or (select count(*) from jsonb_object_keys(incoming))<>(select count(*) from ironclad69.stocktake_lines where stocktake_id=sid) then raise exception 'Review and confirm all counts';end if;
  for r in select * from ironclad69.stocktake_lines where stocktake_id=sid order by component_id loop
   perform 1 from public.inventory where component_id=r.component_id for update;
   if not exists(select from ironclad69.tracking where component_id=r.component_id and revision=r.revision) then raise exception 'Stock changed during the count; reopen the stocktake' using errcode='40001';end if;
   n:=ironclad69.integer(incoming->r.component_id,0,9007199254740991);
   perform ironclad69.change_qty(r.component_id,r.expected,n,'stocktake',why,a,sid);
   update ironclad69.stocktake_lines set counted=n where stocktake_id=sid and component_id=r.component_id;
  end loop;
  update ironclad69.stocktakes q set state='applied',applied_at=now() where q.id=sid;
  response:=jsonb_build_object('id',sid,'state','applied');
 else raise exception 'Unknown inventory operation';
 end case;
 update ironclad69.requests set result=response where ironclad69.requests.id=p_id;
 return response;
end $function$;
create trigger guard before update on public.inventory for each row execute function dominion79.guard_inventory();
create trigger track after update on public.inventory for each row execute function ironclad69.track_inventory();
-- Payment boundary double. No provider access.
create function public.fulfil_paid_stripe_checkout(text,text,uuid,text,text,text,bigint,text) returns text language plpgsql as $$
begin
 update public.inventory i set quantity=i.quantity-l.quantity from dominion79.hold_lines l where l.order_id=$3 and i.component_id=l.component_id;
 update public.orders set stripe_payment_intent_id=$6,payment_status='paid' where id=$3;
 return case when $6='pi_fail' then 'error' else 'paid' end;
end $$;
