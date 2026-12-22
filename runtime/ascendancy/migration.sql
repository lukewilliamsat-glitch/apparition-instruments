-- ASCENDANCY. Add the optional standard-method list, keeping legacy pricing identical.
-- Nullable order evidence does not backfill or rewrite existing order records.
alter table public.orders add column delivery_service jsonb;
alter table public.orders add constraint checkout_delivery_service_shape check (
 delivery_service is null or (
   jsonb_typeof(delivery_service)='object' and coalesce(delivery_service->>'id','') ~ '^[a-z][a-z0-9-]{1,20}$'
   and coalesce(length(btrim(delivery_service->>'name')),0) between 1 and 60
   and coalesce(jsonb_typeof(delivery_service->'price'),'')='number'
   and coalesce(delivery_service->>'price','')=delivery_pence::text
 )
);

CREATE OR REPLACE FUNCTION overseer_delivery.validate(c jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare m jsonb; r jsonb; seen text[]:=array[]::text[]; key text; b timestamptz; e timestamptz; standards jsonb; n integer;
begin
 if jsonb_typeof(c) is distinct from 'object' or octet_length(c::text)>12000
 or c-array['methods','freeEnabled','freeThreshold','promo','overrides','standardIds']<>'{}'
 or jsonb_typeof(c->'freeEnabled') is distinct from 'boolean'
 or jsonb_typeof(c->'methods') is distinct from 'array'
 or jsonb_typeof(c->'overrides') is distinct from 'array' then
  raise exception 'Invalid delivery configuration' using errcode='22023';
 end if;
 if jsonb_array_length(c->'methods') not between 1 and 5 or jsonb_array_length(c->'overrides')>30 then
  raise exception 'Configure one to five methods and at most thirty product rules.' using errcode='22023';
 end if;
 if overseer_delivery.number(c->'freeThreshold',1000000)<1 then
  raise exception 'Free delivery threshold must be positive.' using errcode='22023';
 end if;
 standards:=coalesce(c->'standardIds',jsonb_build_array(c#>>'{methods,0,id}'));
 if jsonb_typeof(standards) is distinct from 'array' then
  raise exception 'Standard delivery options must be a list' using errcode='22023';
 end if;
 n:=jsonb_array_length(standards);
 if n not between 1 and jsonb_array_length(c->'methods') or standards is distinct from
  (select jsonb_agg(to_jsonb(meth->>'id') order by ord) from jsonb_array_elements(c->'methods') with ordinality as x(meth,ord) where ord<=n) then
  raise exception 'Keep at least one standard option and list all standard options first, in order' using errcode='22023';
 end if;
 for m in select value from jsonb_array_elements(c->'methods') loop
  key:=m->>'id';
  if jsonb_typeof(m) is distinct from 'object' or m-array['id','name','description','price','dispatchDays','deliveryDays','minOrder','minUnits']<>'{}'
   or coalesce(key,'') !~ '^[a-z][a-z0-9-]{1,20}$' or key=any(seen)
   or coalesce(length(btrim(m->>'name')),0) not between 1 and 60
   or coalesce(length(btrim(m->>'description')),0) not between 1 and 180
   or m->>'name' ~ '[[:cntrl:]]' or m->>'description' ~ '[[:cntrl:]]'
   then raise exception 'Invalid delivery method, name or description' using errcode='22023'; end if;
  seen:=array_append(seen,key);
  perform overseer_delivery.number(m->'price',99999),overseer_delivery.number(m->'minOrder',1000000),overseer_delivery.number(m->'minUnits',600);
  if m->'dispatchDays' is distinct from 'null'::jsonb then perform overseer_delivery.number(m->'dispatchDays',60);end if;
  if m->'deliveryDays' is distinct from 'null'::jsonb then perform overseer_delivery.number(m->'deliveryDays',60);end if;
  if cardinality(seen)<=n and (m->>'minOrder'<>'0' or m->>'minUnits'<>'0') then
   raise exception 'Every standard delivery option must always be available.' using errcode='22023';
  end if;
 end loop;
 seen:=array[]::text[];
 for r in select value from jsonb_array_elements(c->'overrides') loop
  key:=r->>'productId';
  if jsonb_typeof(r) is distinct from 'object' or r-array['productId','minUnits','price']<>'{}'
   or coalesce(key,'') !~ '^[A-Za-z0-9_-]{1,120}$' or key=any(seen)
   or not (exists(select from public.components where id=key) or exists(select from public.assemblies where id=key))
   then raise exception 'Unknown or repeated product in delivery override' using errcode='22023'; end if;
  seen:=array_append(seen,key);
  if overseer_delivery.number(r->'minUnits',600)<1 then raise exception 'Override quantity must be positive' using errcode='22023'; end if;
  perform overseer_delivery.number(r->'price',99999);
 end loop;
 if c->'promo' is not null and c->'promo'<>'null' then
  if jsonb_typeof(c->'promo') is distinct from 'object' or (c->'promo')-array['start','end']<>'{}'
   or coalesce(c#>>'{promo,start}','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$'
   or coalesce(c#>>'{promo,end}','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$' then
   raise exception 'Promotion requires a valid start and end.' using errcode='22023'; end if;
  b:=(c#>>'{promo,start}')::timestamptz;e:=(c#>>'{promo,end}')::timestamptz;
  if e<=b or e-b>interval '90 days' then raise exception 'Promotion must end after it starts and within 90 days.' using errcode='22023'; end if;
 end if;
end $function$;

CREATE OR REPLACE FUNCTION overseer_delivery.quote(c jsonb, subtotal bigint, items jsonb, at_time timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare units bigint; required_price bigint; result jsonb; free boolean;
begin
 if c is null then raise exception 'UK shipping is unavailable' using errcode='22023'; end if;
 if subtotal is null or subtotal not between 0 and 1000000000 or jsonb_typeof(items) is distinct from 'array'
   or jsonb_array_length(items)>60 or octet_length(items::text)>800000 then
   raise exception 'Invalid delivery basket' using errcode='22023';
 end if;
 if exists(select from jsonb_array_elements(items) i where coalesce(i->>'productId','') !~ '^[A-Za-z0-9_-]{1,120}$'
    or coalesce(i->>'quantity','') !~ '^[1-9][0-9]{0,2}$') then
   raise exception 'Invalid product or quantity' using errcode='22023'; end if;
 select coalesce(sum((i->>'quantity')::int),0) into units from jsonb_array_elements(items) i;
 select max((r->>'price')::int) into required_price from jsonb_array_elements(c->'overrides') r
 where (select coalesce(sum((i->>'quantity')::int),0) from jsonb_array_elements(items) i where i->>'productId'=r->>'productId') >= (r->>'minUnits')::int;
 free:=((c->>'freeEnabled')::boolean and subtotal>=(c->>'freeThreshold')::int)
  or coalesce(at_time >= (c#>>'{promo,start}')::timestamptz and at_time < (c#>>'{promo,end}')::timestamptz,false);
 select jsonb_agg(jsonb_build_object('id',m->>'id','name',m->>'name','description',m->>'description',
  'dispatchDays',m->'dispatchDays','deliveryDays',m->'deliveryDays',
  'price',greatest(coalesce(required_price,0),case when free and (coalesce(c->'standardIds',jsonb_build_array(c#>>'{methods,0,id}')) ? (m->>'id')) then 0 else (m->>'price')::int end)) order by n)
 into result from jsonb_array_elements(c->'methods') with ordinality x(m,n)
 where subtotal >= (m->>'minOrder')::int and units >= (m->>'minUnits')::int;
 return result;
end $function$;

CREATE OR REPLACE FUNCTION public.overseer_delivery_admin_read()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 perform overseer_delivery.admin();
 return (select jsonb_build_object('multipleStandard',true,'revision',revision,'active',active,'draft',draft,'legacy',overseer_delivery.legacy(),'history',
  coalesce((select jsonb_agg(to_jsonb(h) order by h.revision desc) from (select revision,action,changed_at from overseer_delivery.history order by revision desc limit 15) h),'[]'::jsonb))
 from overseer_delivery.settings where id);
end $function$;

CREATE OR REPLACE FUNCTION public.coronation122b_checkout(p_request jsonb, p_owner text, p_expiration bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare oid uuid; req uuid; owner uuid; request_hash_value text; quote jsonb; shipping bigint; code_id uuid;
 row public.orders%rowtype; quoted text; subtotal bigint; plan jsonb; service jsonb;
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
  select v into service from jsonb_array_elements(quote->'delivery') v where v->>'id'=p_request->>'deliveryMethod';
  shipping:=(service->>'price')::bigint;
  if shipping is null or shipping<0 or shipping is distinct from (p_request->>'expectedDeliveryPence')::bigint then raise exception 'Delivery quote changed';end if;
  subtotal:=(quote->>'subtotalMinor')::bigint;
  insert into public.orders(request_id,request_hash,subtotal_pence,delivery_pence,total_pence,customer,delivery,items,owner_user_id,delivery_service)
   values(req,request_hash_value,subtotal,shipping,subtotal+shipping,'{}',jsonb_build_object('country','GB'),quote->'items',owner,service)
   returning * into row;
  oid:=row.id;
  insert into coronation122b.checkout_quotes values(oid,quoted,(quote->>'originalMinor')::bigint,
    (quote->>'discountMinor')::bigint,quote->'offers');
  code_id:=(quote->>'codeRuleId')::uuid;
  perform coronation122b.claim_code(oid,code_id,(select (v->>'revision')::int from jsonb_array_elements(quote->'offers') v where v->>'id'=code_id::text));
 end if;
 -- A retry uses frozen sale evidence, never current catalogue prices.
 perform coronation122b.nexus_validate_saved_quote(row.id,p_request->>'quoteId');
 plan:=public.convergence92_prepare(row.id,p_owner,p_expiration);
 if not exists(select 1 from dominion79.holds where order_id=row.id and state='held') then raise exception 'Checkout reservation is closed';end if;
 return jsonb_build_object('id',row.id,'reference',row.reference,'totalPence',row.total_pence,'plan',plan,'deliveryService',row.delivery_service);
end $function$;

CREATE OR REPLACE FUNCTION public.create_guest_kit_order(p_request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  order_data public.orders%rowtype;
  kit public.kit_definitions%rowtype;
  assembly public.assemblies%rowtype;
  input_item jsonb; snapshot jsonb; choice jsonb; part jsonb; requirement jsonb;
  component public.components%rowtype;
  item_index int; role_index int; role_name text; selected_id text;
  physical_quantity int; unit_price bigint; contribution bigint;
  baseline_price bigint; base_id text; expected_price bigint; subtotal bigint:=0;
  option_group jsonb; option_value jsonb; mapping_id text;
  saved_mapping boolean;
  expected_stock jsonb; supplied_stock jsonb;
  expected_lines jsonb; line jsonb; line_key text; line_price bigint;
  customer_name text; customer_email text; delivery_line text; postcode text; country text;
  safe_customer jsonb; safe_delivery jsonb; stored_items jsonb:='[]'::jsonb;
  request_uuid uuid; request_hash_value text;
  price_parts jsonb; shipping_price bigint; shipping_threshold bigint; service jsonb;
  part_stock bigint;
begin
 perform public.assert_store_accepting_orders();
 if p_request is null or jsonb_typeof(p_request)<>'object' or length(p_request::text)>250000
    or jsonb_typeof(p_request->'items')<>'array' or jsonb_array_length(p_request->'items') not between 1 and 10 then
  raise exception 'Order must contain between 1 and 10 items' using errcode='22023';
 end if;
 if (p_request->>'requestId') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
  raise exception 'Invalid order request identifier' using errcode='22023';
 end if;
 request_uuid:=(p_request->>'requestId')::uuid;
 request_hash_value:=md5((p_request-'requestId')::text);
 select * into order_data from public.orders where request_id=request_uuid;
 if found then
  if order_data.request_hash<>request_hash_value then raise exception 'Order request identifier already used' using errcode='22023'; end if;
  return jsonb_build_object('id',order_data.id,'reference',order_data.reference,'totalPence',order_data.total_pence,'paymentStatus',order_data.payment_status,'deliveryService',order_data.delivery_service);
 end if;
 customer_name:=btrim(p_request->'customer'->>'name');customer_email:=btrim(p_request->'customer'->>'email');
 delivery_line:=btrim(p_request->'delivery'->>'line1');postcode:=btrim(p_request->'delivery'->>'postcode');country:=btrim(p_request->'delivery'->>'country');
 if p_request->>'checkoutMode'='stripe' then
  safe_customer:='{}'::jsonb;safe_delivery:=jsonb_build_object('country','GB');
 elsif coalesce(length(customer_name),0) not between 1 and 150 or coalesce(length(customer_email),0) not between 3 and 254
    or customer_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or coalesce(length(delivery_line),0) not between 1 and 200 or coalesce(length(postcode),0) not between 1 and 32
    or coalesce(length(country),0) not between 1 and 100 then
  raise exception 'Customer name, email and delivery address are required' using errcode='22023';
 else
  safe_customer:=jsonb_build_object('name',customer_name,'email',customer_email);
  safe_delivery:=jsonb_build_object('line1',delivery_line,'postcode',postcode,'country',country);
 end if;
 for item_index in 0..jsonb_array_length(p_request->'items')-1 loop
  input_item:=p_request->'items'->item_index;snapshot:=input_item->'record';choice:=snapshot->'configuration';
  if input_item->>'product'='component' then
   if (input_item->>'quantity') !~ '^[1-9][0-9]?$' or (input_item->>'quantity')::int>99
      or coalesce(length(input_item->>'sku'),0) not between 1 and 80 then
    raise exception 'Invalid Component selection or quantity' using errcode='22023'; end if;
   select * into component from public.components
    where sku=input_item->>'sku' and active and individually and sale_price is not null and sale_price>0 for share;
   if not found then raise exception 'Selected Component is unavailable' using errcode='22023'; end if;
   select quantity into part_stock from public.inventory where component_id=component.id;
  if part_stock is null or part_stock<(input_item->>'quantity')::int then
    raise exception 'Selected Component stock is unavailable' using errcode='22023'; end if;
   unit_price:=component.sale_price;
   subtotal:=subtotal+unit_price*(input_item->>'quantity')::int;
   stored_items:=stored_items || jsonb_build_array(jsonb_build_object('type','component',
    'productId',component.id,'sku',component.sku,'name',component.name,
    'quantity',(input_item->>'quantity')::int,'unitPrice',unit_price,
    'lineTotal',unit_price*(input_item->>'quantity')::int,'currency','GBP',
    'snapshot',jsonb_build_object('id',component.id,'sku',component.sku,'name',component.name,
      'manufacturer',component.manufacturer,'specification',component.specs,'salePrice',unit_price)));
   continue;
  end if;
  if input_item->>'product'<>'les-paul' or jsonb_typeof(snapshot)<>'object' or jsonb_typeof(choice)<>'object'
    or snapshot->>'kitType'<>'les-paul' or snapshot->>'schemaVersion'<>'3'
    or jsonb_typeof(snapshot->'components')<>'array' or jsonb_array_length(snapshot->'components')<>6
    or jsonb_typeof(snapshot->'pricing'->'lines')<>'array' or jsonb_array_length(snapshot->'pricing'->'lines')<>9
    or jsonb_typeof(snapshot->'stockRequirements')<>'array'
    or jsonb_typeof(snapshot->'specification')<>'object'
    or (input_item->>'quantity') !~ '^[1-9][0-9]?$' or (input_item->>'quantity')::int>99 then
   raise exception 'Malformed configured kit snapshot' using errcode='22023';
  end if;
  select * into kit from public.kit_definitions where assembly_id=snapshot->>'kitDefinitionId' and family='les-paul' for share;
  select * into assembly from public.assemblies where id=kit.assembly_id for share;
  if kit.assembly_id is null or not (assembly.active and kit.builder_enabled) or snapshot->>'kitName'<>assembly.name
    or snapshot->'pricing'->>'currency'<>'GBP' then raise exception 'Kit is unavailable' using errcode='22023'; end if;
  if choice->>'wiring' not in ('modern','50s','60s') or choice->>'shaft' not in ('short','long')
    or choice->>'matching' not in ('standard','precision')
    or choice->>'caps' is null or choice->>'bleed' is null or choice->>'jack' is null or choice->>'selector' is null then
   raise exception 'Unsupported kit selection' using errcode='22023';
  end if;
  if choice->>'wiring'='50s' and choice->>'bleed'<>'none' then raise exception 'Treble bleed is unavailable with 50s wiring' using errcode='22023'; end if;
  for option_group in select value from jsonb_array_elements(kit.builder_options) loop
   if option_group->>'key' in ('pots','shaft') then
    select value into option_value from jsonb_array_elements(option_group->'values') where value->>'key'=choice->>(option_group->>'key') and value->>'enabled'='true';
    if option_value is null or option_group->>'enabled'<>'true' then raise exception 'Kit option is disabled' using errcode='22023'; end if;
   end if;
  end loop;
  select m->>'componentId' into base_id from jsonb_array_elements(kit.component_resolvers) r,
   lateral jsonb_array_elements(r->'mappings') m where r->>'key'='potentiometers'
   and m->'selection'->>'pots'=(select g->>'defaultValue' from jsonb_array_elements(kit.builder_options) g where g->>'key'='pots')
   and m->'selection'->>'shaft'=(select g->>'defaultValue' from jsonb_array_elements(kit.builder_options) g where g->>'key'='shaft') limit 1;
  select kit_price into baseline_price from public.components where id=base_id;
  if baseline_price is null then raise exception 'Kit baseline price is unavailable' using errcode='22023'; end if;
  price_parts:=jsonb_build_object('base',kit.base_price,'wiring',0,'shaft',0,'matching',nullif(kit.defaults->'configurationPricing'->'matching'->>(choice->>'matching'),'')::bigint);
  if price_parts->>'matching' is null or (price_parts->>'matching')::bigint<0 then raise exception 'Kit matching price is unavailable' using errcode='22023'; end if;
  for role_index in 0..5 loop
   requirement:=kit.defaults->'requirements'->role_index;
   role_name:=requirement->>'role';
   if role_name is distinct from (array['potentiometers','neckToneCapacitor','bridgeToneCapacitor','trebleBleeds','outputJack','selector'])[role_index+1]
      or (requirement->>'quantity') !~ '^[1-9][0-9]*$' then raise exception 'Invalid physical kit requirements' using errcode='22023'; end if;
   physical_quantity:=(requirement->>'quantity')::int;
   select value into part from jsonb_array_elements(snapshot->'components') where value->>'role'=role_name;
   if part is null or (select count(*) from jsonb_array_elements(snapshot->'components') where value->>'role'=role_name)<>1 then
    raise exception 'Incomplete physical kit configuration' using errcode='22023'; end if;
   if role_name='potentiometers' then
    select m->>'componentId' into mapping_id from jsonb_array_elements(kit.component_resolvers) r,
     lateral jsonb_array_elements(r->'mappings') m where r->>'key'='potentiometers'
     and m->'selection'->>'pots'=choice->>'pots' and m->'selection'->>'shaft'=choice->>'shaft' limit 1;
    saved_mapping:=found;
    selected_id:=part->>'componentId';
    if saved_mapping and mapping_id is distinct from selected_id then raise exception 'Potentiometer mapping does not match the kit' using errcode='22023'; end if;
   elsif role_name in ('neckToneCapacitor','bridgeToneCapacitor') then
    selected_id:=case when choice->>'caps'='mixed' then choice->>(case when role_name='neckToneCapacitor' then 'neckCap' else 'bridgeCap' end) else choice->>'caps' end;
   else
    selected_id:=choice->>(case role_name when 'trebleBleeds' then 'bleed' when 'outputJack' then 'jack' else 'selector' end);
    if selected_id='none' then selected_id:=null;physical_quantity:=0; end if;
   end if;
   if part->>'componentId' is distinct from selected_id or (part->>'quantity') !~ '^[0-9]+$'
     or (part->>'quantity')::int<>physical_quantity then raise exception 'Physical part or quantity differs from kit selection' using errcode='22023'; end if;
   if selected_id is not null then
    select * into component from public.components where id=selected_id and active and in_kits;
    if not found or not exists(select 1 from public.kit_permitted_components where assembly_id=kit.assembly_id and component_id=selected_id)
       or component.kit_price is null then raise exception 'Selected Component is unavailable' using errcode='22023'; end if;
    if component.category<>(case role_name when 'potentiometers' then 'potentiometers' when 'neckToneCapacitor' then 'capacitors' when 'bridgeToneCapacitor' then 'capacitors' when 'trebleBleeds' then 'treble-bleeds' when 'outputJack' then 'jacks' else 'switches' end) then
     raise exception 'Component category does not match its physical role' using errcode='22023'; end if;
    if role_name='potentiometers' and (component.manufacturer<>(choice->>'pots') or (component.specs->>'Shaft') !~* ('^' || (choice->>'shaft') || '( shaft)?$')
       or (component.specs->>'Resistance') !~* '^(500[[:space:]]*k(Ω|ohms?)?|500000[[:space:]]*(Ω|ohms?))$' or (component.specs->>'Taper') !~* 'audio|^a' or (component.specs->>'Type') !~* '^standard$') then
      raise exception 'Physical potentiometer does not match the selection' using errcode='22023'; end if;
    if role_name='potentiometers' and not saved_mapping and (select count(*) from public.components c join public.kit_permitted_components p on p.component_id=c.id and p.assembly_id=kit.assembly_id
      where c.active and c.in_kits and c.category='potentiometers' and c.manufacturer=choice->>'pots'
      and (c.specs->>'Shaft') ~* ('^' || (choice->>'shaft') || '( shaft)?$')
      and (c.specs->>'Resistance') ~* '^(500[[:space:]]*k(Ω|ohms?)?|500000[[:space:]]*(Ω|ohms?))$'
      and (c.specs->>'Taper') ~* 'audio|^a' and (c.specs->>'Type') ~* '^standard$')<>1 then
      raise exception 'Ambiguous physical potentiometer selection' using errcode='22023'; end if;
    if part->'component'->>'id'<>component.id or part->'component'->>'sku'<>component.sku
      or part->'component'->>'name'<>component.name or part->'component'->>'manufacturer'<>component.manufacturer
      or part->'component'->'specification'<>component.specs
      or part->'component'->>'kitPrice'<>component.kit_price::text then
     raise exception 'Component snapshot differs from current catalogue' using errcode='22023'; end if;
    unit_price:=component.kit_price;
   else unit_price:=null;end if;
   contribution:=case when physical_quantity=0 then 0 when role_name='potentiometers' then physical_quantity*(unit_price-baseline_price) else physical_quantity*unit_price end;
   if part->>'unitKitPrice' is distinct from unit_price::text or part->>'priceContribution' is distinct from contribution::text then
    raise exception 'Physical Component price was altered' using errcode='22023'; end if;
   price_parts:=price_parts || jsonb_build_object(role_name,contribution);
  end loop;
  -- Compare aggregate stock to the P06B snapshot. No stock is reserved or changed.
  select coalesce(jsonb_object_agg(component_id,quantity),'{}'::jsonb) into expected_stock from (
   select value->>'componentId' component_id,sum((value->>'quantity')::int) quantity
   from jsonb_array_elements(snapshot->'components') where value->>'componentId' is not null group by value->>'componentId'
  ) totals;
  select coalesce(jsonb_object_agg(component_id,quantity),'{}'::jsonb) into supplied_stock from (
   select value->>'componentId' component_id,sum((value->>'quantity')::int) quantity
   from jsonb_array_elements(snapshot->'stockRequirements') group by value->>'componentId'
  ) totals;
  if expected_stock<>supplied_stock or exists(select 1 from jsonb_array_elements(snapshot->'stockRequirements') v
    where v->>'componentId' is null or (v->>'quantity') !~ '^[1-9][0-9]*$') then
   raise exception 'Aggregate physical stock requirements are inconsistent' using errcode='22023'; end if;
  expected_lines:=jsonb_build_array('base','wiring','pots','shaft','matching','capacitors','bleed','jack','selector');
  expected_price:=kit.base_price;
  for role_index in 0..8 loop
   line:=snapshot->'pricing'->'lines'->role_index;line_key:=expected_lines->>role_index;
   line_price:=case line_key when 'pots' then (price_parts->>'potentiometers')::bigint
    when 'capacitors' then (price_parts->>'neckToneCapacitor')::bigint+(price_parts->>'bridgeToneCapacitor')::bigint
    when 'bleed' then (price_parts->>'trebleBleeds')::bigint
    when 'jack' then (price_parts->>'outputJack')::bigint
    when 'selector' then (price_parts->>'selector')::bigint
    else (price_parts->>line_key)::bigint end;
   if line->>'key'<>line_key or line->>'price' is distinct from line_price::text then raise exception 'Kit price breakdown differs from current prices' using errcode='22023'; end if;
   if line_key<>'base' then expected_price:=expected_price+line_price; end if;
  end loop;
  if snapshot->'pricing'->>'total' is distinct from expected_price::text or snapshot->'pricing'->>'basePrice' is distinct from kit.base_price::text
    or expected_price<0 or expected_price>1000000000 then raise exception 'Kit total differs from validated price' using errcode='22023'; end if;
  subtotal:=subtotal+expected_price*(input_item->>'quantity')::int;
  stored_items:=stored_items || jsonb_build_array(jsonb_build_object('type','kit','productId',assembly.id,'sku',assembly.sku,
    'name',assembly.name,'quantity',(input_item->>'quantity')::int,'unitPrice',expected_price,
    'lineTotal',expected_price*(input_item->>'quantity')::int,'currency','GBP','snapshot',snapshot));
 end loop;
 -- A forged request can repeat the same SKU on multiple lines; validate their combined stock.
 if exists(select 1 from (
   select value->>'productId' component_id,sum((value->>'quantity')::bigint) required
   from jsonb_array_elements(stored_items) where value->>'type'='component'
   group by value->>'productId'
  ) wanted left join public.inventory i on i.component_id=wanted.component_id
  where i.quantity is null or wanted.required>i.quantity) then
  raise exception 'Selected Component stock is unavailable' using errcode='22023'; end if;
 if subtotal>1000000000 then raise exception 'Order amount exceeds supported range' using errcode='22023'; end if;
 select standard_delivery_pence,free_delivery_threshold_pence into shipping_price,shipping_threshold
 from public.commerce_shipping shipping where shipping.country='GB';
 if shipping_price is null or shipping_threshold is null then raise exception 'UK shipping is unavailable' using errcode='22023'; end if;
 select m into service from jsonb_array_elements(public.overseer_delivery_options(subtotal,stored_items)) with ordinality x(m,n)
 where m->>'id'=p_request->>'deliveryMethod' or (p_request->>'deliveryMethod' is null and n=1);
 if service is null then raise exception 'Selected UK shipping method is unavailable' using errcode='22023';end if;
 shipping_price:=(service->>'price')::bigint;
 insert into public.orders(request_id,request_hash,subtotal_pence,delivery_pence,total_pence,customer,delivery,items,owner_user_id,delivery_service)
 values(request_uuid,request_hash_value,subtotal,shipping_price,subtotal+shipping_price,safe_customer,safe_delivery,stored_items,case when p_request->>'checkoutMode'='stripe' then nullif(p_request->>'ownerUserId','')::uuid else null end,service)
 returning * into order_data;
 return jsonb_build_object('id',order_data.id,'reference',order_data.reference,'totalPence',order_data.total_pence,'paymentStatus',order_data.payment_status,'deliveryService',order_data.delivery_service);
end;
$function$;
