CREATE OR REPLACE FUNCTION public.acknowledge_partial_refund(p_order_id uuid, p_expected_pence bigint, p_expected_refund_at timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare order_ public.orders%rowtype; actor uuid:=auth.uid();
begin
 if actor is null or not exists(select 1 from public.admin_members where user_id=actor) then
  raise exception 'Admin membership required' using errcode='42501';
 end if;
 select * into order_ from public.orders where id=p_order_id for update;
 if not found or order_.payment_status<>'partially_refunded' or order_.refunded_pence<=0
  or order_.latest_refund_at is null or order_.refunded_pence is distinct from p_expected_pence
  or order_.latest_refund_at is distinct from p_expected_refund_at then
  raise exception 'Partial refund changed; reload and review the current amount' using errcode='22023';
 end if;
 insert into public.partial_refund_reviews(order_id,refunded_pence,refund_at,admin_user_id)
 values(order_.id,order_.refunded_pence,order_.latest_refund_at,actor)
 on conflict(order_id,refunded_pence,refund_at) do nothing;
 return true;
end;
$function$;

CREATE OR REPLACE FUNCTION public.advance_order_fulfilment(p_order_id uuid, p_next_status text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare order_row public.orders%rowtype; actor uuid:=auth.uid(); transition_id uuid;
begin
 if actor is null or not exists(select 1 from public.admin_members where user_id=actor) then
  raise exception 'Admin membership required' using errcode='42501';
 end if;
 select * into order_row from public.orders where id=p_order_id for update;
 if not found or order_row.payment_status not in ('paid','partially_refunded')
  or order_row.paid_at is null or order_row.fulfillment_applied_at is null then
  raise exception 'Only verified paid Orders can enter fulfilment' using errcode='22023';
 end if;
 if order_row.payment_status='partially_refunded' and not exists(
  select 1 from public.partial_refund_reviews where order_id=p_order_id
   and refunded_pence=order_row.refunded_pence and refund_at=order_row.latest_refund_at
 ) then raise exception 'Partial refund requires Admin review' using errcode='22023'; end if;
 if not ((order_row.status='pending' and p_next_status='in_production')
  or (order_row.status='in_production' and p_next_status='ready_to_dispatch')
  or (order_row.status='ready_to_dispatch' and p_next_status='dispatched')
  or (order_row.status='dispatched' and p_next_status='completed')) then
  raise exception 'Invalid fulfilment transition' using errcode='22023';
 end if;
 transition_id:=gen_random_uuid();
 update public.orders set status=p_next_status,updated_at=now(),
  status_history=status_history||jsonb_build_array(jsonb_build_object(
   'event_id',transition_id,'status',p_next_status,'at',now(),'source','admin','actor',actor))
 where id=p_order_id;
 if order_row.sales_channel='WEBSITE' and p_next_status in ('in_production','ready_to_dispatch','dispatched') then
  insert into public.order_email_deliveries(order_id,kind,source_event_id)
  values(p_order_id,p_next_status,transition_id::text) on conflict(order_id,kind) where resend_of is null do nothing;
 end if;
 return p_next_status;
end;
$function$;

CREATE OR REPLACE FUNCTION public.correct_order_fulfilment(p_order_id uuid, p_expected_updated_at timestamp with time zone, p_previous text, p_target text, p_reason text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o public.orders%rowtype; actor uuid:=auth.uid(); stages text[]:=array['pending','in_production','ready_to_dispatch','dispatched']; reason text:=btrim(p_reason);
begin
 if actor is null or not exists(select 1 from public.admin_members where user_id=actor) then raise exception 'Admin membership required' using errcode='42501';end if;
 if reason is null or length(reason) not between 5 and 1000 or reason~'[[:cntrl:]]' then raise exception 'Correction reason must contain 5–1000 characters' using errcode='22023';end if;
 select * into o from public.orders where id=p_order_id for update;
 if not found or o.status is distinct from p_previous or p_expected_updated_at is null or o.updated_at is distinct from p_expected_updated_at then raise exception 'Order changed; refresh before correction' using errcode='40001';end if;
 if o.payment_status not in ('paid','partially_refunded') or o.paid_at is null or o.fulfillment_applied_at is null
  or (o.payment_status='partially_refunded' and not exists(select 1 from public.partial_refund_reviews where order_id=o.id and refunded_pence=o.refunded_pence and refund_at=o.latest_refund_at))
  or array_position(stages,p_previous) is null or array_position(stages,p_target) is null or array_position(stages,p_target)>=array_position(stages,p_previous) then
  raise exception 'Unsupported fulfilment correction' using errcode='22023';end if;
 if exists(select 1 from public.order_email_deliveries where order_id=o.id and state in ('pending','claimed') and (automatic_delivery_eligible or external_requested_by is not null)) then raise exception 'Pending or claimed notification requires review before correction' using errcode='40001';end if;
 -- Do not change dispatch metadata, payment, items, prices, inventory or notification rows.
 update public.orders set status=p_target,updated_at=clock_timestamp(),status_history=status_history||jsonb_build_array(jsonb_build_object(
  'type','fulfilment_correction','from_status',p_previous,'status',p_target,'reason',reason,'actor',actor,'source','admin','at',clock_timestamp())) where id=o.id;
 return true;
end;
$function$;

CREATE OR REPLACE FUNCTION public.fulfil_paid_stripe_checkout(p_event_id text, p_event_type text, p_order_id uuid, p_reference text, p_session_id text, p_payment_intent_id text, p_amount bigint, p_currency text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 order_row public.orders%rowtype;
 item jsonb; part jsonb; wanted record; quantity_needed bigint;
 required_stock jsonb:='{}'::jsonb; component_id text; item_quantity bigint;
begin
 if p_event_id !~ '^evt_[A-Za-z0-9]{8,}$'
   or p_event_type not in ('checkout.session.completed','checkout.session.async_payment_succeeded')
   or p_session_id !~ '^cs_live_[A-Za-z0-9]{8,}$'
   or p_payment_intent_id !~ '^pi_[A-Za-z0-9]{8,}$'
   or p_reference !~ '^AI-[0-9]+$' or p_currency<>'gbp'
   or p_amount is null or p_amount<=0 then
  raise exception 'Invalid verified payment reference' using errcode='22023';
 end if;
 select * into order_row from public.orders where id=p_order_id for update;
 if not found or order_row.reference<>p_reference or order_row.stripe_checkout_session_id<>p_session_id
    or order_row.total_pence<>p_amount or order_row.currency<>'GBP' then
  raise exception 'Verified payment differs from its Order' using errcode='22023';
 end if;
 if order_row.payment_status in ('paid','partially_refunded','refunded') then
  if order_row.stripe_payment_intent_id is distinct from p_payment_intent_id
    or order_row.fulfillment_applied_at is null then
   raise exception 'Existing paid Order has different payment details' using errcode='22023';
  end if;
  insert into public.stripe_webhook_events(event_id,order_id,event_type)
    values(p_event_id,p_order_id,p_event_type) on conflict (event_id) do nothing;
  if (select order_id from public.stripe_webhook_events where event_id=p_event_id)<>p_order_id then
   raise exception 'Stripe event belongs to another Order' using errcode='22023'; end if;
  return 'already_paid';
 end if;
 if order_row.payment_status<>'unpaid' or order_row.status<>'pending'
    or exists(select 1 from public.stripe_webhook_events where event_id=p_event_id) then
  raise exception 'Stripe payment event cannot be processed' using errcode='22023'; end if;

 perform public.apply_order_inventory(order_row.items);
 update public.orders set payment_status='paid',stripe_payment_intent_id=p_payment_intent_id,
  paid_at=now(),fulfillment_applied_at=now(),updated_at=now() where id=p_order_id;
 insert into public.stripe_webhook_events(event_id,order_id,event_type)
  values(p_event_id,p_order_id,p_event_type);
 return 'paid';
end;
$function$;

CREATE OR REPLACE FUNCTION public.nocturne91_advance_order(p_order_id uuid, p_expected_updated_at timestamp with time zone, p_previous text, p_target text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := auth.uid();
  current_order public.orders%rowtype;
begin
  if actor is null or not exists (select 1 from public.admin_members where user_id = actor) then
    raise exception 'Admin membership required' using errcode = '42501';
  end if;

  select * into current_order from public.orders where id = p_order_id for update;
  if not found or p_expected_updated_at is null or p_previous is null or p_target is null
    or current_order.updated_at is distinct from p_expected_updated_at
    or current_order.status is distinct from p_previous then
    raise exception 'Order changed. Refresh Orders and check the current stage.' using errcode = '40001';
  end if;

  if p_previous = 'ready_to_dispatch' and p_target = 'dispatched' and current_order.sales_channel <> 'WEBSITE' then
    perform public.request_external_dispatch(p_order_id, true, false, null);
  else
    perform public.advance_order_fulfilment(p_order_id, p_target);
  end if;
  select * into current_order from public.orders where id = p_order_id;
  return jsonb_build_object('status', current_order.status, 'updatedAt', current_order.updated_at);
end;
$function$;

CREATE OR REPLACE FUNCTION public.record_verified_stripe_refund(p_event_id text, p_event_type text, p_refund_id text, p_payment_intent_id text, p_amount bigint, p_currency text, p_status text, p_created_at timestamp with time zone, p_observed_at timestamp with time zone)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o public.orders%rowtype; existing public.stripe_refunds%rowtype; refunded bigint;
begin
 if p_event_id !~ '^evt_[A-Za-z0-9]{8,}$'
  or p_event_type not in ('refund.created','refund.updated','refund.failed')
  or p_refund_id !~ '^re_[A-Za-z0-9]{8,}$'
  or p_payment_intent_id !~ '^pi_[A-Za-z0-9]{8,}$'
  or p_amount is null or p_amount<1 or p_currency<>'gbp'
  or p_status not in ('pending','requires_action','succeeded','failed','canceled')
  or p_created_at is null or p_observed_at is null then
  raise exception 'Invalid verified refund' using errcode='22023';
 end if;
 select * into o from public.orders where stripe_payment_intent_id=p_payment_intent_id for update;
 if not found or o.payment_status not in ('paid','partially_refunded','refunded')
  or o.paid_at is null or o.fulfillment_applied_at is null or o.currency<>'GBP'
  or p_amount>o.total_pence then
  raise exception 'Refund does not match a paid Order' using errcode='22023';
 end if;
 select * into existing from public.stripe_refunds where refund_id=p_refund_id for update;
 if found and (existing.order_id<>o.id or existing.payment_intent_id<>p_payment_intent_id
  or existing.amount_pence<>p_amount or existing.refund_created_at<>p_created_at) then
  raise exception 'Refund identity differs from previously recorded Stripe data' using errcode='22023';
 end if;
 if not found then
  insert into public.stripe_refunds(refund_id,order_id,payment_intent_id,amount_pence,status,refund_created_at,observed_at,last_event_id)
   values(p_refund_id,o.id,p_payment_intent_id,p_amount,p_status,p_created_at,p_observed_at,p_event_id);
 elsif p_observed_at>existing.observed_at then
  update public.stripe_refunds set status=p_status,observed_at=p_observed_at,last_event_id=p_event_id
   where refund_id=p_refund_id;
 end if;
 insert into public.stripe_refund_events(event_id,refund_id,order_id,event_type)
  values(p_event_id,p_refund_id,o.id,p_event_type) on conflict(event_id) do nothing;
 if not exists(select 1 from public.stripe_refund_events where event_id=p_event_id
  and refund_id=p_refund_id and order_id=o.id and event_type=p_event_type) then
  raise exception 'Stripe event belongs to another refund' using errcode='22023';
 end if;
 select coalesce(sum(amount_pence),0) into refunded from public.stripe_refunds
  where order_id=o.id and status='succeeded';
 if refunded>o.total_pence then
  raise exception 'Refunds exceed the original payment' using errcode='22023';
 end if;
 update public.orders set refunded_pence=refunded,
  payment_status=case when refunded=0 then 'paid'
   when refunded=o.total_pence then 'refunded' else 'partially_refunded' end,
  latest_refund_at=(select max(refund_created_at) from public.stripe_refunds
   where order_id=o.id and status='succeeded'),
  updated_at=now()
 where id=o.id;
 if refunded=o.total_pence and o.payment_status<>'refunded' then  insert into public.order_email_deliveries(order_id,kind,source_event_id)  values(o.id,'full_refund',p_event_id) on conflict(order_id,kind) where resend_of is null do nothing;  end if; return case when refunded=0 then 'paid'
  when refunded=o.total_pence then 'refunded' else 'partially_refunded' end;
end;
$function$;
