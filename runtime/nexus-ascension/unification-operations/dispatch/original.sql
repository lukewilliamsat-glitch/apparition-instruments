CREATE OR REPLACE FUNCTION public.record_order_dispatch_details(p_order_id uuid, p_carrier text DEFAULT NULL::text, p_tracking_reference text DEFAULT NULL::text, p_tracking_url text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o public.orders%rowtype; actor uuid:=auth.uid(); carrier text:=nullif(btrim(p_carrier),''); tracking text:=nullif(btrim(p_tracking_reference),''); url text:=nullif(btrim(p_tracking_url),'');
begin
 if actor is null or not exists(select 1 from public.admin_members where user_id=actor) then
  raise exception 'Admin membership required' using errcode='42501';
 end if;
 select * into o from public.orders where id=p_order_id for update;
 if not found or o.payment_status not in ('paid','partially_refunded') or o.status not in ('ready_to_dispatch','dispatched') then
  raise exception 'Dispatch details require an eligible Order' using errcode='22023';
 end if;
 if (carrier is not null and (length(carrier)>100 or carrier~'[\r\n]'))
    or (tracking is not null and (length(tracking)>150 or tracking~'[\r\n]'))
    or (url is not null and (length(url)>500 or url !~* '^https://[^[:space:]@/]+(/[^[:space:]]*)?$')) then
  raise exception 'Invalid dispatch detail' using errcode='22023';
 end if;
 update public.orders set dispatch_details=jsonb_strip_nulls(jsonb_build_object('carrier',carrier,'tracking_reference',tracking,'tracking_url',url)),updated_at=now(),
  status_history=status_history||jsonb_build_array(jsonb_build_object('type','dispatch_details','at',now(),'source','admin','actor',actor))
 where id=p_order_id;
 return true;
end;
$function$;

CREATE OR REPLACE FUNCTION public.request_external_dispatch(p_order_id uuid, p_dispatch boolean, p_send boolean, p_expected_email text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o public.orders%rowtype; actor uuid:=auth.uid(); delivery_id uuid; email text;
begin
 if actor is null or not exists(select 1 from public.admin_members where user_id=actor) then
  raise exception 'Admin membership required' using errcode='42501'; end if;
 if p_dispatch is null or p_send is null then raise exception 'Explicit dispatch choice required' using errcode='22023';end if;
 select * into o from public.orders where id=p_order_id for update;
 if not found or o.sales_channel='WEBSITE' then raise exception 'External Order required' using errcode='22023';end if;
 email:=lower(btrim(coalesce(o.customer->>'email','')));
 if p_send and (not public.external_dispatch_recipient_allowed(email,o.sales_channel)
  or email is distinct from lower(btrim(p_expected_email))) then
  raise exception 'Recipient must match this Order; only exact members.ebay.com relay addresses on EBAY orders are supported' using errcode='22023';end if;
 if p_dispatch and o.status='ready_to_dispatch' then
  perform public.advance_order_fulfilment(p_order_id,'dispatched');
  select * into o from public.orders where id=p_order_id;
 elsif o.status not in ('dispatched','completed') then
  raise exception 'Order must be ready to dispatch or already dispatched' using errcode='22023';end if;
 if not p_send then
  update public.orders set updated_at=clock_timestamp(),status_history=status_history||jsonb_build_array(jsonb_build_object('type','external_dispatch_no_email','at',clock_timestamp(),'source','admin','actor',actor)) where id=p_order_id;
  return null;end if;
 if o.payment_status not in ('paid','partially_refunded') or o.paid_at is null or o.fulfillment_applied_at is null
  or (o.payment_status='partially_refunded' and not exists(select 1 from public.partial_refund_reviews
   where order_id=o.id and refunded_pence=o.refunded_pence and refund_at=o.latest_refund_at)) then
  raise exception 'Eligible paid Order required' using errcode='22023';end if;
 insert into public.order_email_deliveries(order_id,kind,source_event_id,external_requested_by,recipient_email,order_snapshot)
 values(o.id,'dispatched','external-dispatch:'||o.id,actor,email,to_jsonb(o)) on conflict(order_id,kind) where resend_of is null do nothing;
 select id into delivery_id from public.order_email_deliveries where order_id=o.id and kind='dispatched' and resend_of is null;
 return delivery_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.claim_external_dispatch(p_delivery_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d public.order_email_deliveries%rowtype; claim uuid;
begin
 select * into d from public.order_email_deliveries where id=p_delivery_id for update;
 if not found or d.kind<>'dispatched' or d.external_requested_by is null or d.state<>'pending'
  or d.automatic_delivery_eligible or (d.order_snapshot->>'sales_channel'='WEBSITE' and d.resend_of is null) then return null;end if;
 claim:=gen_random_uuid();
 update public.order_email_deliveries set state='claimed',claim_id=claim,claimed_at=clock_timestamp() where id=d.id;
 return jsonb_build_object('claim',claim,'order',d.order_snapshot,'recipient',d.recipient_email,'orderId',d.order_id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.dispatch_preview_state(p_order_id uuid, p_resend boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o public.orders%rowtype; latest public.order_email_deliveries%rowtype; deliveries jsonb; email text;
begin
 if p_resend is null then raise exception 'Explicit notification mode required' using errcode='22023';end if;
 select * into o from public.orders where id=p_order_id;
 if not found then raise exception 'Order unavailable' using errcode='22023';end if;
 email:=lower(btrim(coalesce(o.customer->>'email','')));
 if o.payment_status not in ('paid','partially_refunded') or o.paid_at is null or o.fulfillment_applied_at is null
  or (o.payment_status='partially_refunded' and not exists(select 1 from public.partial_refund_reviews where order_id=o.id and refunded_pence=o.refunded_pence and refund_at=o.latest_refund_at))
  or not public.external_dispatch_recipient_allowed(email,o.sales_channel)
  or (p_resend and o.status<>'dispatched') or (not p_resend and o.status not in ('dispatched','completed')) then
  raise exception 'Eligible dispatched order and saved recipient required' using errcode='22023';end if;
 select * into latest from public.order_email_deliveries where order_id=o.id and kind='dispatched' order by created_at desc,id desc limit 1;
 if p_resend then
  if latest.id is null or latest.state<>'sent' then raise exception 'Current successful dispatch required' using errcode='40001';end if;
 else
  if latest.id is not null and (latest.state<>'pending' or latest.resend_of is not null or latest.automatic_delivery_eligible) then raise exception 'First send unavailable' using errcode='40001';end if;
  -- A native first send must have its real dispatch transition record; never invent one.
  if o.sales_channel='WEBSITE' and latest.id is null then raise exception 'Native dispatch record required' using errcode='40001';end if;
 end if;
 select coalesce(jsonb_agg(to_jsonb(d) order by d.created_at,d.id),'[]'::jsonb) into deliveries from public.order_email_deliveries d where order_id=o.id and kind='dispatched';
 return jsonb_build_object('order',to_jsonb(o),'deliveries',deliveries,'resend',p_resend,'recipientPolicy','exact-ebay-relay-v1');
end;
$function$;

CREATE OR REPLACE FUNCTION public.confirm_dispatch_preview(p_order_id uuid, p_actor uuid, p_resend boolean, p_context jsonb, p_operation_id uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare current_context jsonb; o public.orders%rowtype; d public.order_email_deliveries%rowtype; latest public.order_email_deliveries%rowtype; claim uuid:=gen_random_uuid(); email text; reason text:=btrim(p_reason);
begin
 if p_actor is null or not exists(select 1 from public.admin_members where user_id=p_actor) then raise exception 'Admin membership required' using errcode='42501';end if;
 if p_operation_id is null or p_resend is null or p_context is null then raise exception 'Prepared identity required' using errcode='22023';end if;
 if p_resend and (reason is null or length(reason) not between 5 and 1000 or reason~'[[:cntrl:]]') then raise exception 'Resend reason required' using errcode='22023';end if;
 select * into o from public.orders where id=p_order_id for update;
 if not found then raise exception 'Order unavailable' using errcode='22023';end if;
 perform id from public.order_email_deliveries where order_id=o.id and kind='dispatched' order by id for update;
 current_context:=public.dispatch_preview_state(o.id,p_resend);
 if current_context is distinct from p_context then raise exception 'Preview out of date' using errcode='40001';end if;
 if exists(select 1 from public.order_email_deliveries where operation_id=p_operation_id) then raise exception 'Preview already confirmed' using errcode='40001';end if;
 email:=lower(btrim(o.customer->>'email'));
 if p_resend then
  select * into latest from public.order_email_deliveries where order_id=o.id and kind='dispatched' order by created_at desc,id desc limit 1;
  insert into public.order_email_deliveries(order_id,kind,source_event_id,external_requested_by,recipient_email,order_snapshot,resend_of,operation_id,resend_reason)
  values(o.id,'dispatched','resend:'||p_operation_id,p_actor,email,to_jsonb(o),latest.id,p_operation_id,reason) returning * into d;
 else
  select * into d from public.order_email_deliveries where order_id=o.id and kind='dispatched' and resend_of is null;
  if d.id is null then
   insert into public.order_email_deliveries(order_id,kind,source_event_id,external_requested_by,recipient_email,order_snapshot,operation_id)
   values(o.id,'dispatched','external-dispatch:'||o.id,p_actor,email,to_jsonb(o),p_operation_id) returning * into d;
  else
   -- Freeze the current reviewed data, rather than sending a historic pending snapshot.
   update public.order_email_deliveries set external_requested_by=p_actor,recipient_email=email,order_snapshot=to_jsonb(o),operation_id=p_operation_id where id=d.id;
  end if;
 end if;
 update public.order_email_deliveries set state='claimed',claim_id=claim,claimed_at=clock_timestamp() where id=d.id and state='pending';
 if not found then raise exception 'Notification already claimed' using errcode='40001';end if;
 return jsonb_build_object('claim',claim,'deliveryId',d.id,'orderId',o.id);
end;
$function$;

CREATE OR REPLACE FUNCTION public.request_dispatch_resend(p_order_id uuid, p_operation_id uuid, p_previous_delivery uuid, p_expected_updated_at timestamp with time zone, p_expected_email text, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o public.orders%rowtype; d public.order_email_deliveries%rowtype; existing public.order_email_deliveries%rowtype; actor uuid:=auth.uid(); email text; reason text:=btrim(p_reason); result uuid;
begin
 if actor is null or not exists(select 1 from public.admin_members where user_id=actor) then raise exception 'Admin membership required' using errcode='42501';end if;
 if p_operation_id is null or p_previous_delivery is null or reason is null or length(reason) not between 5 and 1000 or reason~'[[:cntrl:]]' then raise exception 'Explicit resend identity and reason required' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('dispatch-resend:'||p_operation_id::text,0));
 select * into o from public.orders where id=p_order_id for update;
 if not found then raise exception 'Order unavailable' using errcode='22023';end if;
 select * into existing from public.order_email_deliveries where operation_id=p_operation_id;
 if found then
  if existing.order_id<>p_order_id or existing.resend_of<>p_previous_delivery or existing.recipient_email is distinct from lower(btrim(p_expected_email)) or existing.resend_reason<>reason or existing.external_requested_by<>actor then raise exception 'Resend identity reused with different details' using errcode='23505';end if;
  return existing.id;
 end if;
 email:=lower(btrim(coalesce(o.customer->>'email','')));
 if p_expected_updated_at is null or o.updated_at is distinct from p_expected_updated_at then raise exception 'Order changed; refresh before resend' using errcode='40001';end if;
 if o.status<>'dispatched' or o.payment_status not in ('paid','partially_refunded') or o.paid_at is null or o.fulfillment_applied_at is null
  or (o.payment_status='partially_refunded' and not exists(select 1 from public.partial_refund_reviews where order_id=o.id and refunded_pence=o.refunded_pence and refund_at=o.latest_refund_at))
  or not public.external_dispatch_recipient_allowed(email,o.sales_channel) or email is distinct from lower(btrim(p_expected_email)) then raise exception 'Current dispatched Order and matching eligible recipient required' using errcode='22023';end if;
 select * into d from public.order_email_deliveries where order_id=o.id and kind='dispatched' order by created_at desc,id desc limit 1;
 if not found or d.id<>p_previous_delivery or d.state<>'sent' then raise exception 'A current successful dispatch notification is required; pending or uncertain attempts must be reviewed' using errcode='40001';end if;
 insert into public.order_email_deliveries(order_id,kind,source_event_id,external_requested_by,recipient_email,order_snapshot,resend_of,operation_id,resend_reason)
 values(o.id,'dispatched','resend:'||p_operation_id,actor,email,to_jsonb(o),d.id,p_operation_id,reason) returning id into result;
 return result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.external_dispatch_recipient_allowed(p_email text, p_channel text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select coalesce(length(p_email)<=254
  and p_email ~ '^[^[:space:]@<>]+@[^[:space:]@<>]+[.][^[:space:]@<>]+$'
  and case when lower(split_part(p_email,'@',2))='members.ebay.com' then p_channel='EBAY'
   else lower(split_part(p_email,'@',2)) !~ '(members[.-]ebay|(^|[.])ebay[.])' end,false)
$function$;

CREATE OR REPLACE FUNCTION public.get_dispatch_preview_context(p_order_id uuid, p_resend boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not exists(select 1 from public.admin_members where user_id=auth.uid()) then raise exception 'Admin membership required' using errcode='42501';end if;
 return public.dispatch_preview_state(p_order_id,p_resend);
end;
$function$;
