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
 if jsonb_typeof(p_proof) is distinct from 'object'
  or coalesce(p_proof->>'mode','') not in ('new','historical')
  or coalesce(p_proof->>'total','') !~ '^[0-9]{1,10}$'
  or (p_proof?'refund' and coalesce(p_proof->>'refund','') !~ '^[0-9]{1,10}$')
  or coalesce(p_stock,'') not in ('deduct','accounted')
 then raise exception 'Verified import proof and explicit stock treatment required' using errcode='22023';end if;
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
   or coalesce(input_item->>'unitPricePence','') !~ '^[0-9]{1,10}$'
   or coalesce(input_item->>'lineTotal','') !~ '^[0-9]{1,10}$' then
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
