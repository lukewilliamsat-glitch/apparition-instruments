CREATE OR REPLACE FUNCTION public.apply_order_inventory(p_items jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare item jsonb; part jsonb; wanted record; quantity_needed bigint;
 required_stock jsonb:='{}'::jsonb; component_id text; item_quantity bigint;
begin
 for item in select value from jsonb_array_elements(p_items) loop
  if (item->>'quantity') !~ '^[1-9][0-9]*$' then
   raise exception 'Invalid saved Order quantity' using errcode='22023'; end if;
  item_quantity:=(item->>'quantity')::bigint;
  if item->>'type' in ('kit','assembly') then
   if jsonb_typeof(item->'snapshot'->'stockRequirements')<>'array' then
    raise exception 'Kit has no validated physical requirements' using errcode='22023'; end if;
   for part in select value from jsonb_array_elements(item->'snapshot'->'stockRequirements') loop
    component_id:=part->>'componentId';
    if component_id is null or (part->>'quantity') !~ '^[1-9][0-9]*$' then
     raise exception 'Invalid kit physical requirement' using errcode='22023'; end if;
    quantity_needed:=(part->>'quantity')::bigint*item_quantity;
    required_stock:=jsonb_set(required_stock,array[component_id],
     to_jsonb(coalesce((required_stock->>component_id)::bigint,0)+quantity_needed),true);
   end loop;
  elsif item->>'type'='component' then
   component_id:=item->>'productId';
   if component_id is null or component_id='' then
    raise exception 'Component identity is missing from Order' using errcode='22023'; end if;
   required_stock:=jsonb_set(required_stock,array[component_id],
    to_jsonb(coalesce((required_stock->>component_id)::bigint,0)+item_quantity),true);
  else
   raise exception 'Unsupported Order item' using errcode='22023';
  end if;
 end loop;
 if required_stock='{}'::jsonb then raise exception 'Order has no physical requirements' using errcode='22023'; end if;
 -- Conditional UPDATE locks each stock row. A failed update rolls back every prior deduction.
 for wanted in select key,value from jsonb_each_text(required_stock) order by key loop
  update public.inventory inventory_row set quantity=inventory_row.quantity-wanted.value::bigint,updated_at=now()
   where inventory_row.component_id=wanted.key and inventory_row.quantity>=wanted.value::bigint;
  if not found then raise exception 'Insufficient stock for paid Order; manual fulfilment required' using errcode='22023'; end if;
 end loop;
end;
$function$;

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

CREATE OR REPLACE FUNCTION dominion79.guard_measurement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid; begin
 if tg_table_name='measurements' then u:=old.id;
 else u:=old.unit_id;
 end if;
 if exists(select 1 from dominion79.active_units a where a.unit_id=u
   and not exists(select 1 from dominion79.consuming b where b.order_id=a.order_id and b.transaction_id=pg_current_xact_id_if_assigned()))
 then raise exception 'Measurement belongs to a reserved order' using errcode='23514';end if;
 return new;
end $function$;
