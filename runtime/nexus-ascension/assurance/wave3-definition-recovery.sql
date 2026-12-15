-- REVIEW ONLY: exact original operational function definitions; not a full business-data recovery.
-- Do not execute outside approved rollback; current live operations and dependencies must first be checked.
-- public.marketplace116b_commit_commercial source 656ec40c5766f0f1433779dd1897e5065f3b2559
CREATE OR REPLACE FUNCTION public.marketplace116b_commit_commercial(p_id uuid, p_stock text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '12s'
AS $function$
declare v_actor uuid:=auth.uid(); t marketplace116a.commercial_tickets%rowtype; o public.orders%rowtype;
 result jsonb; proof jsonb; doc jsonb; costs jsonb; lines jsonb; keyset text[];
begin
 if v_actor is null or not exists(select 1 from public.admin_members where user_id=v_actor) then
  raise exception 'Admin required' using errcode='42501';end if;
 select * into t from marketplace116a.commercial_tickets where id=p_id and commercial_tickets.actor=v_actor for update;
 if not found or not exists(select 1 from marketplace116.connection where env='production' and subject=t.subject and expires_at>now()) then
  raise exception 'Verified seller and original review required' using errcode='42501';end if;
 if t.receipt is not null then
  if t.stock_decision is distinct from p_stock then raise exception 'The original import stock decision already applied' using errcode='22023';end if;
  return t.receipt;
 end if;
 if t.created_at<now()-interval '15 minutes' or p_stock not in ('accounted','deduct') then
  raise exception 'Refresh the review and confirm the stock treatment' using errcode='22023';end if;
 proof:=t.proof;
 perform pg_advisory_xact_lock(hashtextextended('marketplace116b:external-identity',0));
 perform pg_advisory_xact_lock(hashtextextended('external-sale:EBAY:'||lower(t.provider_ref),0));
 if coalesce(proof->>'legacy','')<>'' and lower(proof->>'legacy')<>lower(t.provider_ref) then
  perform pg_advisory_xact_lock(hashtextextended('external-sale:EBAY:'||lower(proof->>'legacy'),0));
 end if;
 select o2.* into o from public.orders o2
 where o2.sales_channel='EBAY' and (o2.external_reference_key in (lower(t.provider_ref),lower(proof->>'legacy')) or exists(
  select 1 from marketplace116.link l where l.env='production' and l.subject=t.subject and l.ref=t.provider_ref and l.order_id=o2.id
 )) limit 1;
 if found then
  result:=jsonb_build_object('id',o.id,'reference',o.reference,'duplicate',true);
 else
  keyset:=array(select value from jsonb_array_elements_text(proof->'keys') where value~'^[a-f0-9]{64}$');
  lock table marketplace116a.privacy_events in share row exclusive mode;
  if exists(select 1 from marketplace116a.privacy_events e where e.identity_keys && keyset) then
   raise exception 'Review the account privacy case before importing this order' using errcode='22023';end if;
  if exists(select 1 from jsonb_array_elements(proof->'lines') x where x#>>'{mapping,allocation}'='marketplace-only') then
   if exists(select 1 from jsonb_array_elements(proof->'lines') x where x#>>'{mapping,allocation}'='marketplace-only' and
       (x->>'listing'<>'128091459184' or upper(x->>'sku')<>'AI-POT-ALPHA-A500K-MINI-S01' or x#>>'{mapping,id}'<>'AI-Pot-SS-AlphaMini-A500K')) then
    raise exception 'Verified Alpha mini listing required' using errcode='22023';end if;
   insert into marketplace116a.alpha_context(transaction_id,actor,external_ref,request_id)
    values(pg_current_xact_id(),v_actor,t.provider_ref,(proof#>>'{order,requestId}')::uuid);
  end if;
  result:=marketplace116a.create_commercial_order(proof->'order',proof,p_stock);
  select * into o from public.orders where id=(result->>'id')::uuid;
  if result->>'duplicate'='false' then
   insert into marketplace116.link values('production',t.subject,t.provider_ref,o.id,proof->'lines');
   insert into marketplace116a.buyer_links(order_id,identity_key)
    select o.id,k from unnest(keyset) k on conflict do nothing;
   doc:=proof->'document';
   costs:=case when proof->>'mode'='new' then ironclad69.average_order_lines(o.items,pg_current_xact_id(),false)
        else ironclad69.average_order_lines(o.items,null,true) end;
   select jsonb_agg(l.value||jsonb_build_object('label',i.value->>'name')||
    case when c.value is null then '{}'::jsonb else jsonb_build_object('unitCostMicro',(c.value->>'unit_micro')::numeric,
     'costState',case when proof->>'mode'='new' then 'confirmed' else 'estimated' end,
     'costSource',case when proof->>'mode'='new' then 'IRONCLAD recorded order acquisition snapshot'
     else 'IRONCLAD current weighted average estimate, not sale-time evidence' end) end order by l.ordinality)
    into lines from jsonb_array_elements(doc->'lines') with ordinality l
      join jsonb_array_elements(o.items) with ordinality i on i.ordinality=l.ordinality
      left join lateral (select value from jsonb_array_elements(costs) where (value->>'line_index')::int=l.ordinality-1
       and value->>'component_id'=i.value->>'productId' limit 1)c on true;
   doc:=jsonb_set(doc,'{lines}',lines);
   perform public.command63_financial_save(o.id,0,public.command63_finance_basis(o),p_id,doc);
   insert into marketplace116.activity(actor,env,action,data) values(v_actor,'production','manual-commercial-order-import',
    jsonb_build_object('orderId',o.id,'source',t.provider_ref,'mode',proof->>'mode','stock',p_stock));
  end if;
  delete from marketplace116a.alpha_context where transaction_id=pg_current_xact_id();
 end if;
 update marketplace116a.commercial_tickets set proof=null,receipt=result,stock_decision=p_stock where id=p_id;
 return result;
end $function$;

-- marketplace116a.create_commercial_order source 77d5214a07837875bc808928b3a33d7565b60e86
CREATE OR REPLACE FUNCTION marketplace116a.create_commercial_order(p_request jsonb, p_proof jsonb, p_stock text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 actor uuid:=auth.uid(); existing public.orders%rowtype; saved public.orders%rowtype;
 historic boolean:=p_proof->>'mode'='historical'; line_total bigint; refund_minor bigint;
 request_uuid uuid; request_hash_value text; channel text; external_ref text; sale_date date;
 customer_name text; notes text; postage bigint; subtotal bigint:=0;
 input_item jsonb; stored_items jsonb:='[]'::jsonb; parts jsonb; requirements jsonb;
 component public.components%rowtype; assembly public.assemblies%rowtype;
 product_id text; item_type text; item_quantity int; unit_price bigint; product_name text; product_sku text; snapshot jsonb;
begin
 if actor is null or not exists(select 1 from public.admin_members where user_id=actor) then
  raise exception 'Admin membership required' using errcode='42501';
 end if;
 if p_request is null or jsonb_typeof(p_request)<>'object' or length(p_request::text)>30000
  or jsonb_typeof(p_request->'items') is distinct from 'array'
  or jsonb_array_length(p_request->'items') not between 1 and 10 then
  raise exception 'Add between 1 and 10 existing products' using errcode='22023';
 end if;
 if coalesce(p_request->>'requestId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
  raise exception 'Invalid external order request identifier' using errcode='22023';
 end if;
 request_uuid:=(p_request->>'requestId')::uuid;
 channel:=p_request->>'channel';external_ref:=btrim(p_request->>'externalReference');
 if channel is null or channel not in ('EBAY','DIRECT','OTHER') or coalesce(length(external_ref),0) not between 1 and 150 then
  raise exception 'Choose an external sales channel and enter its order reference' using errcode='22023';
 end if;
 if coalesce(p_request->>'orderDate','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
  raise exception 'Enter the order date' using errcode='22023';
 end if;
 sale_date:=(p_request->>'orderDate')::date;
 if sale_date not between date '1900-01-01' and date '2100-12-31' then raise exception 'Invalid order date' using errcode='22023';end if;
 customer_name:=btrim(p_request->>'customerName');notes:=coalesce(btrim(p_request->>'notes'),'');
 if coalesce(length(customer_name),0) not between 1 and 150 or length(notes)>2000
  or coalesce(p_request->>'postagePence','') !~ '^[0-9]{1,10}$' then
  raise exception 'Enter the customer name and valid postage in pence' using errcode='22023';
 end if;
 postage:=(p_request->>'postagePence')::bigint;
 if postage>1000000000 then raise exception 'Postage exceeds the supported range' using errcode='22023';end if;
 request_hash_value:=md5(jsonb_build_object('order',p_request-'requestId','stock',p_stock)::text);
 -- Serialize both retry identities before any catalogue reads or stock movements.
 perform pg_advisory_xact_lock(hashtextextended('external-request:'||request_uuid::text,0));
 perform pg_advisory_xact_lock(hashtextextended('external-sale:'||channel||':'||lower(external_ref),0));
 select * into existing from public.orders where request_id=request_uuid;
 if found then
  if existing.sales_channel<>channel or existing.external_reference_key<>lower(external_ref) or existing.request_hash<>request_hash_value then
   raise exception 'Order request identifier already used with different details' using errcode='23505';
  end if;
  return jsonb_build_object('id',existing.id,'reference',existing.reference,'duplicate',true);
 end if;
 select * into existing from public.orders where sales_channel=channel and external_reference_key=lower(external_ref);
 if found then raise exception 'An order already exists for this sales channel and external reference: %',existing.reference using errcode='23505';end if;
 for input_item in select value from jsonb_array_elements(p_request->'items') loop
  item_type:=input_item->>'type';product_id:=input_item->>'productId';
  if item_type is null or item_type not in ('component','assembly') or coalesce(length(product_id),0) not between 1 and 120
   or coalesce(input_item->>'quantity','') !~ '^[1-9][0-9]?$'
   or coalesce(input_item->>'unitPricePence','') !~ '^[0-9]{1,10}$' then
   raise exception 'Choose an existing product, quantity 1–99 and a valid agreed unit price' using errcode='22023';
  end if;
  item_quantity:=(input_item->>'quantity')::int;unit_price:=(input_item->>'unitPricePence')::bigint;
  line_total:=(input_item->>'lineTotal')::bigint;
  if line_total<0 or unit_price*item_quantity-line_total not between 0 and item_quantity-1 then
   raise exception 'Verified eBay line totals required' using errcode='22023';end if;
  if unit_price>1000000000 then raise exception 'Unit price exceeds the supported range' using errcode='22023';end if;
  if item_type='component' then
   select * into component from public.components where id=product_id and active and (individually or
   marketplace116a.alpha_allowed(product_id,channel,external_ref,actor,request_uuid)) for share;
   if not found then raise exception 'Selected product is unavailable' using errcode='22023';end if;
   product_name:=coalesce(nullif(component.product_content->>'title',''),component.name);product_sku:=component.sku;
   snapshot:=jsonb_build_object('componentId',component.id,'sku',component.sku,'name',product_name,
    'manufacturer',component.manufacturer,'specification',component.specs,'description',component.description);
  else
   select * into assembly from public.assemblies where id=product_id and active for share;
   if not found then raise exception 'Selected assembly is unavailable' using errcode='22023';end if;
   -- Fixed BOM only: customer-configured kits are never inferred from a default.
   if assembly.kind='wiring-kit' then raise exception 'Configured wiring kits require their saved configuration and are not supported by manual External Orders V1' using errcode='22023';end if;
   perform 1 from public.assembly_bom where assembly_id=product_id order by component_id for share;
   perform 1 from public.components c join public.assembly_bom b on b.component_id=c.id where b.assembly_id=product_id order by c.id for share of c;
   if not exists(select 1 from public.assembly_bom where assembly_id=product_id)
    or exists(select 1 from public.assembly_bom b join public.components c on c.id=b.component_id where b.assembly_id=product_id and not c.active) then
    raise exception 'Assembly has no available fixed BOM' using errcode='22023';end if;
   select jsonb_agg(jsonb_build_object('componentId',b.component_id,'quantity',b.quantity) order by b.component_id),
    jsonb_agg(jsonb_build_object('componentId',b.component_id,'sku',c.sku,'name',c.name,'quantity',b.quantity) order by b.component_id)
    into requirements,parts from public.assembly_bom b join public.components c on c.id=b.component_id where b.assembly_id=product_id;
   product_name:=assembly.name;product_sku:=assembly.sku;
   snapshot:=jsonb_build_object('assemblyId',assembly.id,'sku',assembly.sku,'name',assembly.name,'stockRequirements',requirements,'components',parts);
  end if;
  subtotal:=subtotal+line_total;
  stored_items:=stored_items||jsonb_build_array(jsonb_build_object('type',item_type,'productId',product_id,'sku',product_sku,
   'name',product_name,'quantity',item_quantity,'unitPrice',unit_price,'lineTotal',line_total,'currency','GBP','snapshot',snapshot));
 end loop;
 if subtotal+postage>1000000000 then raise exception 'Order total exceeds the supported range' using errcode='22023';end if;
 refund_minor:=coalesce((p_proof->>'refund')::bigint,0);
 if channel<>'EBAY' or subtotal+postage<>(p_proof->>'total')::bigint or refund_minor not between 0 and subtotal+postage or
    p_stock not in ('deduct','accounted') or (not historic and p_stock <> 'deduct') then
  raise exception 'Order evidence or stock treatment changed' using errcode='22023';end if;
 insert into public.orders(request_id,request_hash,sales_channel,external_reference,order_date,internal_notes,
  subtotal_pence,delivery_pence,total_pence,customer,delivery,items,payment_status,paid_at,fulfillment_applied_at,
  confirmation_email_status,status_history,status,refunded_pence,dispatch_details)
 values(request_uuid,request_hash_value,channel,external_ref,sale_date,notes,subtotal,postage,subtotal+postage,
  jsonb_build_object('name',customer_name),case when historic then '{}'::jsonb else p_proof->'delivery' end,stored_items,
  case when refund_minor=0 then 'paid' when refund_minor=subtotal+postage then 'refunded' else 'partially_refunded' end,
  coalesce(nullif(p_proof->>'paidAt','')::timestamptz,case when not historic then now() end),case when not historic then now() end,'legacy',
  jsonb_build_array(jsonb_build_object('status',case when historic then 'completed' else 'pending' end,'at',now(),
    'source','marketplace','actor',actor,'stock',p_stock)),case when historic then 'completed' else 'pending' end,
  refund_minor,coalesce(p_proof->'dispatch','{}'::jsonb)) returning * into saved;
 if p_stock='deduct' then perform public.apply_order_inventory(stored_items);end if;
 return jsonb_build_object('id',saved.id,'reference',saved.reference,'duplicate',false);
end;
$function$;

-- public.request_dispatch_resend source bb92cd68ab35e6056891a1ddd3715a4aefe8e66d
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

-- public.confirm_dispatch_preview source bb92cd68ab35e6056891a1ddd3715a4aefe8e66d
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

-- public.dispatch_preview_state source bb92cd68ab35e6056891a1ddd3715a4aefe8e66d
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

-- public.request_external_dispatch source bb92cd68ab35e6056891a1ddd3715a4aefe8e66d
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

-- public.record_order_dispatch_details source bb92cd68ab35e6056891a1ddd3715a4aefe8e66d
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

-- ironclad69.track_inventory source ee058ec2f82908fde05285748a83272848aadd29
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

-- public.coronation122b_checkout source 4ce026f4ef2a9a0d34a346675b4fe36ed21dce60
CREATE OR REPLACE FUNCTION public.coronation122b_checkout(p_request jsonb, p_owner text, p_expiration bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare oid uuid; req uuid; owner uuid; request_hash_value text; quote jsonb; shipping bigint; code_id uuid;
 row public.orders%rowtype; quoted text; subtotal bigint; plan jsonb;
begin
 perform public.assert_store_accepting_orders();
 if coalesce(p_request->>'requestId','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
  or coalesce(p_request->>'quoteId','') !~ '^[0-9a-f]{64}$'
  or coalesce(p_request->>'deliveryMethod','') !~ '^[a-z][a-z0-9-]{1,20}$'
 then raise exception 'Invalid checkout request';end if;
 req:=(p_request->>'requestId')::uuid;
 owner:=(p_request->>'ownerUserId')::uuid;
 if p_owner is distinct from coalesce('account:'||owner::text,'guest:checkout') then raise exception 'Invalid checkout owner';end if;
 request_hash_value:=md5((p_request-'requestId')::text);
 perform pg_advisory_xact_lock(122067);
 select * into row from public.orders where request_id=req;
 if found then
  if row.request_hash is distinct from request_hash_value or row.owner_user_id is distinct from owner
   or row.payment_status<>'unpaid' or not exists(select from coronation122b.checkout_quotes where order_id=row.id)
  then raise exception 'Checkout request differs from the saved order';end if;
 else
  quote:=coronation122b.quote(p_request->'items',p_request->>'code');
  quoted:=coronation122b.fingerprint(quote);
  if quoted<>p_request->>'quoteId' then raise exception 'Basket quote changed';end if;
  select (v->>'price')::bigint into shipping from jsonb_array_elements(quote->'delivery') v where v->>'id'=p_request->>'deliveryMethod';
  if shipping is null or shipping<0 or shipping is distinct from (p_request->>'expectedDeliveryPence')::bigint then raise exception 'Delivery quote changed';end if;
  subtotal:=(quote->>'subtotalMinor')::bigint;
  insert into public.orders(request_id,request_hash,subtotal_pence,delivery_pence,total_pence,customer,delivery,items,owner_user_id)
   values(req,request_hash_value,subtotal,shipping,subtotal+shipping,'{}',jsonb_build_object('country','GB'),quote->'items',owner)
   returning * into row;
  oid:=row.id;
  insert into coronation122b.checkout_quotes values(oid,quoted,(quote->>'originalMinor')::bigint,
    (quote->>'discountMinor')::bigint,quote->'offers');
  code_id:=(quote->>'codeRuleId')::uuid;
  perform coronation122b.claim_code(oid,code_id,(select (v->>'revision')::int from jsonb_array_elements(quote->'offers') v where v->>'id'=code_id::text));
 end if;
 plan:=public.convergence92_prepare(row.id,p_owner,p_expiration);
 if not exists(select 1 from dominion79.holds where order_id=row.id and state='held') then raise exception 'Checkout reservation is closed';end if;
 return jsonb_build_object('id',row.id,'reference',row.reference,'totalPence',row.total_pence,'plan',plan);
end $function$;

-- public.record_verified_stripe_refund source 591582e1e6c74ac646627ccef3ab41da9c88ae61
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

-- public.nocturne91_advance_order source 591582e1e6c74ac646627ccef3ab41da9c88ae61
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

-- public.fulfil_paid_stripe_checkout source 591582e1e6c74ac646627ccef3ab41da9c88ae61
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

-- public.correct_order_fulfilment source 591582e1e6c74ac646627ccef3ab41da9c88ae61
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
-- Quote helper may be retained private and unused after restoring the original checkout; do not drop automatically.
