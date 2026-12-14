CREATE OR REPLACE FUNCTION public.save_stripe_order_contact(p_order_id uuid, p_reference text, p_session_id text, p_payment_intent_id text, p_customer jsonb, p_delivery jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare order_row public.orders%rowtype;
begin
 if p_session_id !~ '^cs_live_[A-Za-z0-9]{8,}$'
  or p_payment_intent_id !~ '^pi_[A-Za-z0-9]{8,}$'
  or p_reference !~ '^AI-[0-9]+$'
  or jsonb_typeof(p_customer)<>'object' or jsonb_typeof(p_delivery)<>'object'
  or not coalesce(length(trim(p_customer->>'name')) between 1 and 300,false)
  or not coalesce(length(trim(p_customer->>'email')) between 3 and 300,false)
  or not coalesce(position('@' in p_customer->>'email')>=2,false)
  or not coalesce(length(trim(p_delivery->>'recipient')) between 1 and 300,false)
  or not coalesce(length(trim(p_delivery->>'line1')) between 1 and 300,false)
  or not coalesce(length(trim(p_delivery->>'city')) between 1 and 300,false)
  or not coalesce(length(trim(p_delivery->>'postcode')) between 1 and 30,false)
  or p_delivery->>'country' is distinct from 'GB'
  or length(coalesce(p_delivery->>'line2',''))>300 then
  raise exception 'Invalid verified customer or delivery information' using errcode='22023';
 end if;
 select * into order_row from public.orders where id=p_order_id for update;
 if not found or order_row.reference<>p_reference
  or order_row.stripe_checkout_session_id<>p_session_id
  or order_row.payment_status not in ('paid','partially_refunded','refunded','unpaid')
  or (order_row.payment_status in ('paid','partially_refunded','refunded') and order_row.stripe_payment_intent_id<>p_payment_intent_id)
  or (order_row.payment_status='unpaid' and order_row.status<>'pending') then
  raise exception 'Verified Session does not match Order' using errcode='22023';
 end if;
 if order_row.customer<>'{}'::jsonb or order_row.delivery<>'{"country":"GB"}'::jsonb then
  if order_row.customer=p_customer and order_row.delivery=p_delivery then return 'already_saved'; end if;
  raise exception 'Order contact is already recorded' using errcode='22023';
 end if;
 update public.orders set customer=p_customer,delivery=p_delivery,updated_at=now() where id=p_order_id;
 return 'saved';
end;
$function$;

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

CREATE OR REPLACE FUNCTION public.convergence92_receive(p_raw text, p_signature text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '10s'
AS $function$
declare
 fields text[]; stamp text; candidate text; matched boolean:=false; secret text; expected text;
 event jsonb; object jsonb; plan convergence87.checkout_plans%rowtype;
 order_row public.orders%rowtype; previous convergence92.receipts%rowtype;
 outcome text; shipping jsonb; fingerprint bytea; checkout boolean; refund boolean; event_at timestamptz;
begin
 if p_raw is null or octet_length(p_raw) not between 1 and 98304
   or p_signature is null or length(p_signature)>4096 then
   raise exception 'Invalid webhook envelope' using errcode='22023';
 end if;
 fields:=string_to_array(p_signature,',');
 if (select count(*) from unnest(fields) f where btrim(f) like 't=%')<>1
   or (select count(*) from unnest(fields) f where btrim(f) like 'v1=%') not between 1 and 10 then
   raise exception 'Invalid signature' using errcode='28000';
 end if;
 select substring(btrim(f) from 3) into stamp from unnest(fields) f where btrim(f) like 't=%';
 if stamp !~ '^[0-9]{9,12}$' or abs(extract(epoch from clock_timestamp())-stamp::bigint)>300 then
   raise exception 'Expired signature' using errcode='28000';
 end if;
 select decrypted_secret into strict secret from vault.decrypted_secrets where name='convergence92_webhook';
 if secret !~ '^whsec_[A-Za-z0-9_]{8,200}$' then raise exception 'Webhook custody unavailable'; end if;
 expected:=encode(extensions.hmac(convert_to(stamp||'.'||p_raw,'UTF8'),convert_to(secret,'UTF8'),'sha256'),'hex');
 for candidate in select substring(btrim(f) from 4) from unnest(fields) f where btrim(f) like 'v1=%' loop
   if candidate ~ '^[a-fA-F0-9]{64}$' and lower(candidate)=expected then matched:=true; end if;
 end loop;
 if not matched then raise exception 'Invalid signature' using errcode='28000'; end if;
 event:=p_raw::jsonb;
 if event->>'object' is distinct from 'event' or event->'livemode' is distinct from 'true'::jsonb
   or coalesce(event->>'id','') !~ '^evt_[A-Za-z0-9]{8,128}$'
   or (event ? 'account' and event->>'account' is distinct from 'acct_1UJUR9I4E9fIeEmD')
   or coalesce(event->>'created','') !~ '^[0-9]{9,12}$' then
   raise exception 'Sandbox event required' using errcode='22023';
 end if;
 checkout:=event->>'type' in ('checkout.session.completed','checkout.session.async_payment_succeeded',
   'checkout.session.expired','checkout.session.async_payment_failed');
 refund:=event->>'type' in ('refund.created','refund.updated');
 if not checkout and not refund then return jsonb_build_object('outcome','ignored'); end if;
 object:=event#>'{data,object}';
 if (checkout and object->'livemode' is distinct from 'true'::jsonb)
   or (refund and object ? 'livemode' and object->'livemode' is distinct from 'true'::jsonb) then
  raise exception 'Sandbox object required' using errcode='22023';
 end if;
 if checkout then
   if object->>'object' is distinct from 'checkout.session' or coalesce(object->>'id','') !~ '^cs_live_[A-Za-z0-9]{8,128}$' then
    raise exception 'Invalid checkout event' using errcode='22023'; end if;
   select * into plan from convergence87.checkout_plans where session_id=object->>'id';
 else
   if object->>'object' is distinct from 'refund' or coalesce(object->>'payment_intent','') !~ '^pi_[A-Za-z0-9]{8,128}$' then
    raise exception 'Invalid refund event' using errcode='22023'; end if;
   select * into plan from convergence87.checkout_plans where intent=object->>'payment_intent';
 end if;
 if plan.order_id is null then
   if checkout and not(coalesce(object->'metadata','{}'::jsonb) ? 'dominion_binding') then
     return jsonb_build_object('outcome','legacy');
   elsif refund and exists(select from public.orders o where o.stripe_payment_intent_id=object->>'payment_intent'
       and not exists(select from convergence87.checkout_plans cp where cp.order_id=o.id)) then
     return jsonb_build_object('outcome','legacy');
   end if;
   return jsonb_build_object('outcome','unattached');
 end if;
 select * into strict order_row from public.orders where id=plan.order_id for update;
 select * into strict plan from convergence87.checkout_plans where order_id=order_row.id for update;
 if plan.account<>'acct_1UJUR9I4E9fIeEmD' or plan.currency<>'GBP'
   or plan.expected_minor<>order_row.total_pence or plan.session_id is distinct from order_row.stripe_checkout_session_id then
   raise exception 'Stored plan binding changed' using errcode='23514';
 end if;
 fingerprint:=sha256(convert_to(jsonb_build_array(
   event->'id',event->'type',event->'created',plan.order_id,plan.account,
   object->'object',object->'id',object->'client_reference_id',object#>'{metadata,dominion_binding}',
   object->'amount_total',object->'amount',object->'currency',object->'payment_status',
   object->'status',object->'payment_intent',object->'created'
 )::text,'UTF8'));
 select * into previous from convergence92.receipts where event_id=event->>'id';
 if found then
   if previous.fingerprint<>fingerprint or previous.order_id<>plan.order_id then
    raise exception 'Event identity conflict' using errcode='23505'; end if;
   return jsonb_build_object('outcome','duplicate');
 end if;
 event_at:=to_timestamp((event->>'created')::bigint);
 if checkout then
   if object->>'client_reference_id' is distinct from plan.order_id::text
    or object#>>'{metadata,dominion_binding}' is distinct from plan.binding
    or object->'amount_total' is distinct from to_jsonb(plan.expected_minor)
    or object->>'currency' is distinct from 'gbp' then
    raise exception 'Checkout does not match saved plan' using errcode='23514'; end if;
   if event->>'type'='checkout.session.async_payment_failed' then
     return jsonb_build_object('outcome','failed-awaiting-provider');
   elsif event->>'type'='checkout.session.expired' then
     if object->>'status' is distinct from 'expired' or object->>'payment_status' is distinct from 'unpaid' then
      raise exception 'Unpaid expiry required' using errcode='23514'; end if;
     outcome:=dominion79.release_verified(plan.order_id,plan.session_id,'expired-unpaid');
   elsif object->>'status'='complete' and object->>'payment_status'='paid' then
     if coalesce(object->>'payment_intent','') !~ '^pi_[A-Za-z0-9]{8,128}$'
       or plan.intent is not null and plan.intent is distinct from object->>'payment_intent' then
      raise exception 'Payment identity conflict' using errcode='23514'; end if;
     shipping:=coalesce(object#>'{collected_information,shipping_details}',object->'shipping_details');
     perform public.save_stripe_order_contact(plan.order_id,order_row.reference,plan.session_id,object->>'payment_intent',
       jsonb_build_object('name',btrim(object#>>'{customer_details,name}'),'email',btrim(object#>>'{customer_details,email}')),
       jsonb_strip_nulls(jsonb_build_object('recipient',btrim(shipping->>'name'),'line1',btrim(shipping#>>'{address,line1}'),
         'line2',nullif(btrim(shipping#>>'{address,line2}'),''),'city',btrim(shipping#>>'{address,city}'),
         'postcode',btrim(shipping#>>'{address,postal_code}'),'country',shipping#>>'{address,country}')));
     outcome:=dominion79.consume(plan.order_id,plan.account,event->>'id',order_row.reference,
       plan.session_id,object->>'payment_intent',plan.expected_minor,'gbp');
     update convergence87.checkout_plans set intent=object->>'payment_intent' where order_id=plan.order_id;
   else return jsonb_build_object('outcome','awaiting-payment');
   end if;
 else
   if object->>'status' is distinct from 'succeeded' then return jsonb_build_object('outcome','awaiting-refund'); end if;
   if object->>'currency' is distinct from 'gbp' or coalesce(object->>'amount','') !~ '^[0-9]{1,9}$'
     or (object->>'amount')::bigint not between 1 and plan.expected_minor
     or coalesce(object->>'created','') !~ '^[0-9]{9,12}$' then
     raise exception 'Refund does not match payment' using errcode='23514';
   end if;
   outcome:=public.record_verified_stripe_refund(event->>'id',event->>'type',object->>'id',
     plan.intent,(object->>'amount')::bigint,'gbp','succeeded',to_timestamp((object->>'created')::bigint),event_at);
 end if;
 insert into convergence92.receipts(event_id,event_type,order_id,fingerprint,outcome)
 values(event->>'id',event->>'type',plan.order_id,fingerprint,outcome);
 return jsonb_build_object('outcome',outcome);
end $function$;
