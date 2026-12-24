-- Disposable HERALD III regression only. Reviewed definitions from the released storefront.
-- No customer, order, payment or credential data. WELCOME IV supplies the existing
-- rule administration, arithmetic, availability and role checks.
DO $test$ BEGIN
 IF current_database() !~ '^herald3_offer_ci_[0-9]+$'
    OR to_regnamespace('fixture') IS NULL THEN RAISE EXCEPTION 'Disposable database required'; END IF;
END $test$;

CREATE OR REPLACE FUNCTION coronation122b.welcome_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE o public.orders%rowtype; r coronation122b.rules%rowtype; verified_email text; fingerprint bytea;
BEGIN
 SELECT * INTO STRICT r FROM coronation122b.rules WHERE id=NEW.rule_id;
 IF r.code IS DISTINCT FROM 'APPARITION10' THEN RETURN NEW; END IF;
 -- Share the current checkout/offer-claim lock. A concurrent second claim cannot pass.
 PERFORM pg_catalog.pg_advisory_xact_lock(122067);
 SELECT * INTO STRICT o FROM public.orders WHERE id=NEW.order_id;
 IF o.sales_channel IS DISTINCT FROM 'WEBSITE' OR o.owner_user_id IS NULL THEN
  RAISE EXCEPTION 'Welcome code requires a verified email identity' USING ERRCODE='PT409';
 END IF;
 SELECT pg_catalog.lower(pg_catalog.btrim(u.email)) INTO verified_email FROM auth.users u
 WHERE u.id=o.owner_user_id AND u.email_confirmed_at IS NOT NULL;
 IF verified_email IS NULL OR verified_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
  RAISE EXCEPTION 'Welcome code requires a verified email identity' USING ERRCODE='PT409';
 END IF;
 fingerprint:=pg_catalog.sha256(pg_catalog.convert_to(verified_email,'UTF8'));
 IF EXISTS(SELECT 1 FROM public.orders prev WHERE prev.id<>o.id AND prev.sales_channel='WEBSITE'
  AND prev.payment_status IN ('paid','partially_refunded','refunded')
  AND (prev.owner_user_id=o.owner_user_id OR pg_catalog.lower(pg_catalog.btrim(prev.customer->>'email'))=verified_email))
 OR EXISTS(SELECT 1 FROM coronation122b.claims c WHERE c.released_at IS NULL
  AND (c.welcome_owner=o.owner_user_id OR c.welcome_email_sha256=fingerprint)) THEN
  RAISE EXCEPTION 'Welcome code is not available for this customer' USING ERRCODE='PT409';
 END IF;
 -- Existing quote arithmetic and offer allocation remain authoritative, including delivery.
 -- Reject stacking with other offer or built-in pack savings; no double discount.
 IF NOT EXISTS(SELECT 1 FROM coronation122b.checkout_quotes q WHERE q.order_id=o.id
  AND jsonb_array_length(q.offers)=1 AND q.offers->0->>'id'=r.id::text
  AND (q.offers->0->>'discountMinor')::bigint=q.discount_minor) THEN
  RAISE EXCEPTION 'Welcome code cannot be combined with other offers' USING ERRCODE='PT409';
 END IF;
 NEW.welcome_owner:=o.owner_user_id; NEW.welcome_email_sha256:=fingerprint;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.welcome_campaign_summary(p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb;
BEGIN
 PERFORM coronation122b.admin_actor();
 IF p_from IS NULL OR p_to IS NULL OR p_to<p_from OR p_to-p_from>366 THEN
  RAISE EXCEPTION 'Invalid campaign report range' USING ERRCODE='22023';
 END IF;
 SELECT jsonb_build_object('redemptions',count(*),'discountMinor',coalesce(sum(q.discount_minor),0),
  'grossMinor',coalesce(sum(o.total_pence),0),'refundMinor',coalesce(sum(o.refunded_pence),0),
  'afterRefundsMinor',coalesce(sum(o.total_pence-coalesce(o.refunded_pence,0)),0)) INTO result
 FROM coronation122b.claims c JOIN coronation122b.checkout_quotes q ON q.order_id=c.order_id
 JOIN public.orders o ON o.id=c.order_id
 WHERE c.welcome_owner IS NOT NULL AND o.sales_channel='WEBSITE'
  AND o.payment_status IN ('paid','partially_refunded','refunded')
  AND (o.paid_at AT TIME ZONE 'Europe/London')::date BETWEEN p_from AND p_to;
 RETURN result||coalesce((SELECT jsonb_build_object('state',r.state,'revision',r.revision) FROM coronation122b.rules r WHERE r.code='APPARITION10' AND r.state<>'archived'),'{"state":"unconfigured","revision":0}'::jsonb);
END $function$;

CREATE OR REPLACE FUNCTION public.welcome_first_order_eligible(p_owner uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE verified_email text; fingerprint bytea;
BEGIN
 SELECT pg_catalog.lower(pg_catalog.btrim(u.email)) INTO verified_email FROM auth.users u
 WHERE u.id=p_owner AND u.email_confirmed_at IS NOT NULL;
 IF verified_email IS NULL OR verified_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RETURN false; END IF;
 fingerprint:=pg_catalog.sha256(pg_catalog.convert_to(verified_email,'UTF8'));
 RETURN NOT EXISTS(SELECT 1 FROM public.orders WHERE sales_channel='WEBSITE'
  AND payment_status IN ('paid','partially_refunded','refunded')
  AND (owner_user_id=p_owner OR pg_catalog.lower(pg_catalog.btrim(customer->>'email'))=verified_email))
 AND NOT EXISTS(SELECT 1 FROM coronation122b.claims WHERE released_at IS NULL
  AND (welcome_owner=p_owner OR welcome_email_sha256=fingerprint));
END $function$;

CREATE OR REPLACE FUNCTION coronation122b.claim_code(p_order uuid, p_rule uuid, p_revision integer)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare old coronation122b.claims; r coronation122b.rules;
begin
 if p_rule is null then return;end if;
 perform pg_advisory_xact_lock(122067);
 select * into old from coronation122b.claims where order_id=p_order;
 if found then
  if old.rule_id=p_rule and old.rule_revision=p_revision and old.released_at is null then return;end if;
  raise exception 'Checkout redemption terms changed';
 end if;
 select * into strict r from coronation122b.rules where id=p_rule and revision=p_revision and code is not null;
 if r.state not in ('active','scheduled') or r.starts_at>statement_timestamp() or r.ends_at<=statement_timestamp() or
  (r.data ? 'maximumRedemptions' and (select count(*) from coronation122b.claims where rule_id=p_rule and released_at is null)>=(r.data->>'maximumRedemptions')::int)
 then raise exception 'Code is unavailable for this basket';end if;
 insert into coronation122b.claims(order_id,rule_id,rule_revision) values(p_order,p_rule,p_revision);
end $function$;

CREATE OR REPLACE FUNCTION coronation122b.price(p_items jsonb, p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare r coronation122b.rules; item jsonb; category text; quantity integer; ordinal integer:=0;
 units jsonb:='[]'; stacked jsonb; chosen jsonb; applied jsonb:='[]'; best jsonb;
 attempt jsonb; tier_discount bigint:=0; original bigint; net bigint; code_id uuid;
 output jsonb; input_code text:=nullif(upper(btrim(p_code)),'');
begin
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 20
  or octet_length(p_items::text)>250000 or (input_code is not null and input_code !~ '^[A-Z0-9-]{3,32}$') then
  raise exception 'Invalid eligible basket';
 end if;
 for item in select value from jsonb_array_elements(p_items) loop
  quantity:=coronation122b.require_int(item->'quantity',1,99);
  if item->>'currency' is distinct from 'GBP' then raise exception 'Invalid checkout currency';end if;
  perform coronation122b.require_int(item->'unitPrice',1,100000000);
  if item->>'type'='component' then
   select c.category into category from public.components c where c.id=item->>'productId'
    and c.active and c.individually and c.sku=item->>'sku'
    and c.sale_price=(item->>'unitPrice')::bigint;
   if not found then raise exception 'Catalogue price changed';end if;
  else
   category:=null;
  end if;
  for i in 1..quantity loop
   units:=units||jsonb_build_array(jsonb_build_object('ordinal',ordinal,'productId',item->>'productId',
    'type',item->>'type','category',category,'gross',item->'unitPrice','remaining',item->'unitPrice'));
  end loop;
  ordinal:=ordinal+1;
 end loop;
 select sum((value->>'gross')::bigint) into original from jsonb_array_elements(units);
 if original>1000000000 then raise exception 'Basket total exceeds supported range';end if;
 if input_code is not null then
  select id into code_id from coronation122b.rules where rules.code=input_code and kind='offer'
   and state in ('active','scheduled') and (starts_at is null or starts_at<=statement_timestamp())
   and (ends_at is null or ends_at>statement_timestamp());
  if code_id is null then raise exception 'Code is unavailable for this basket';end if;
 end if;
 stacked:=units;
 for r in select * from coronation122b.rules where kind='offer' and state in ('active','scheduled')
   and (starts_at is null or starts_at<=statement_timestamp()) and (ends_at is null or ends_at>statement_timestamp())
   and (rules.code is null or id=code_id) and data->>'stacking'='stackable' order by priority,id loop
  attempt:=coronation122b.apply_offer(stacked,r);
  if attempt is null then continue;end if;
  stacked:=attempt->'units';applied:=applied||jsonb_build_array(attempt->'offer');
  tier_discount:=tier_discount+(attempt->>'discount')::bigint;
 end loop;
 best:=applied;chosen:=stacked;
 for r in select * from coronation122b.rules where kind='offer' and state in ('active','scheduled')
   and (starts_at is null or starts_at<=statement_timestamp()) and (ends_at is null or ends_at>statement_timestamp())
   and (rules.code is null or id=code_id) and data->>'stacking'='exclusive' order by priority,id loop
  attempt:=coronation122b.apply_offer(units,r);
  if (attempt->>'discount')::bigint>tier_discount then
   best:=jsonb_build_array(attempt->'offer');chosen:=attempt->'units';tier_discount:=(attempt->>'discount')::bigint;
  end if;
 end loop;
 if code_id is not null and not exists(select from jsonb_array_elements(best) a where a->>'id'=code_id::text) then
  raise exception 'Code is unavailable for this basket';
 end if;
 select jsonb_agg(p_items->(g.ordinal) || jsonb_build_object('quantity',g.quantity,'unitPrice',g.net,
  'lineTotal',g.net*g.quantity,'snapshot',coalesce(p_items->(g.ordinal)->'snapshot','{}'::jsonb)||
   case when g.net<(p_items->g.ordinal->>'unitPrice')::bigint then
    jsonb_build_object('pricing',coalesce(p_items->(g.ordinal)->'snapshot'->'pricing','{}'::jsonb)||jsonb_build_object('originalUnitPrice',p_items->g.ordinal->'unitPrice',
     'unitDiscount', (p_items->g.ordinal->>'unitPrice')::bigint-g.net,'offers',g.offers))
   else '{}'::jsonb end) order by g.ordinal,g.net,g.offers) into output
 from (select (v->>'ordinal')::int ordinal,(v->>'remaining')::bigint net,v->'offers' offers,count(*) quantity
  from jsonb_array_elements(chosen) v group by 1,2,3) g;
 select sum((value->>'lineTotal')::bigint) into net from jsonb_array_elements(output);
 if original-net<>tier_discount then raise exception 'Discount allocation does not reconcile';end if;
 return jsonb_build_object('originalMinor',original,'discountMinor',tier_discount,'subtotalMinor',net,
  'items',output,'offers',best,'codeRuleId',code_id);
end $function$;

CREATE OR REPLACE FUNCTION coronation122b.quote(p_items jsonb, p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare entry jsonb; regular jsonb:='[]'; all_lines jsonb:='[]'; priced jsonb; code_id uuid; stock record; pack_savings bigint;
begin
 perform public.assert_store_accepting_orders();
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 10
    or octet_length(p_items::text)>225000 then raise exception 'Invalid basket';end if;
 for entry in select value from jsonb_array_elements(p_items) loop
  if jsonb_typeof(entry) is distinct from 'object' or entry->>'product' not in ('component','les-paul','bundle','addon')
    or entry->>'product' is null then raise exception 'Invalid basket selection';end if;
  perform coronation122b.require_int(entry->'quantity',1,99);
  if entry->>'product' in ('component','les-paul') then
   regular:=regular||jsonb_build_array(entry);
  else
   if entry->>'product'='addon' and coalesce(entry->>'baseProductId','')='' then raise exception 'Invalid add-on';end if;
   all_lines:=all_lines||jsonb_build_array(coronation122b.resolve_pack(
    (entry->>'ruleId')::uuid,(entry->>'quantity')::int,
    case when entry->>'product'='addon' then entry->>'baseProductId' end));
  end if;
 end loop;
 if jsonb_array_length(regular)>0 then
  all_lines:=coronation122b.catalogue_lines(jsonb_build_object('items',regular))||all_lines;
 end if;
 priced:=coronation122b.price(all_lines,p_code);
 if jsonb_array_length(priced->'items')>10 then raise exception 'This price allocation requires fewer basket lines';end if;
 select coalesce(sum(((value#>>'{snapshot,originalUnitPrice}')::bigint-(value->>'unitPrice')::bigint)*
  (value->>'quantity')::bigint),0)
 into pack_savings from jsonb_array_elements(priced->'items') where value#>'{snapshot,commercialRule}' is not null;
 -- Pack prices are already net. Include the pack savings in the displayed evidence.
 priced:=priced||jsonb_build_object('originalMinor',(priced->>'originalMinor')::bigint+pack_savings,
  'discountMinor',(priced->>'discountMinor')::bigint+pack_savings);
 for stock in select key,value::bigint units from jsonb_each_text(dominion79.requirements(priced->'items')) loop
  if not exists(select from public.inventory where component_id=stock.key and quantity>=stock.units+dominion79.unavailable(stock.key))
   then raise exception 'Insufficient unreserved stock' using errcode='23514';end if;
 end loop;
 code_id:=(priced->>'codeRuleId')::uuid;
 if exists(select from coronation122b.rules r where r.id=code_id and r.data ? 'maximumRedemptions' and
   (select count(*) from coronation122b.claims c where c.rule_id=r.id and c.released_at is null)>=(r.data->>'maximumRedemptions')::int)
 then raise exception 'Code is unavailable for this basket';end if;
 return priced||jsonb_build_object('delivery',public.overseer_delivery_options((priced->>'subtotalMinor')::bigint,priced->'items'));
end $function$;

CREATE OR REPLACE FUNCTION coronation122b.release_redemption()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 update coronation122b.claims set released_at=clock_timestamp() where order_id=new.order_id and released_at is null;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION coronation122b.nexus_validate_saved_quote(p_order uuid, p_quote text)
 RETURNS void
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare o public.orders%rowtype;q coronation122b.checkout_quotes%rowtype;line jsonb;total bigint:=0;
begin
 select * into strict o from public.orders where id=p_order;
 select * into strict q from coronation122b.checkout_quotes where order_id=p_order;
 if q.quote_id is distinct from p_quote or o.currency is distinct from 'GBP' or o.sales_channel is distinct from 'WEBSITE'
 or o.subtotal_pence is null or o.delivery_pence is null or o.total_pence is null
 or o.subtotal_pence<0 or o.delivery_pence<0 or o.total_pence<>o.subtotal_pence+o.delivery_pence
 or q.original_minor is null or q.discount_minor is null or q.discount_minor<0
 or q.original_minor-q.discount_minor<>o.subtotal_pence
 or jsonb_typeof(o.items) is distinct from 'array' or jsonb_array_length(o.items) not between 1 and 10
 then raise exception 'Saved checkout quote does not reconcile' using errcode='PT409';end if;
 for line in select value from jsonb_array_elements(o.items) loop
  if line->>'currency' is distinct from 'GBP'
   or coalesce(line->>'quantity','')!~'^[1-9][0-9]?$'
   or coalesce(line->>'unitPrice','')!~'^[1-9][0-9]{0,8}$'
   or coalesce(line->>'lineTotal','')!~'^[1-9][0-9]{0,9}$'
   then raise exception 'Saved checkout line is invalid' using errcode='PT409';end if;
  if (line->>'quantity')::bigint*(line->>'unitPrice')::bigint<>(line->>'lineTotal')::bigint
   then raise exception 'Saved checkout line total differs' using errcode='PT409';end if;
  total:=total+(line->>'lineTotal')::bigint;
 end loop;
 if total<>o.subtotal_pence then raise exception 'Saved checkout subtotal differs' using errcode='PT409';end if;
end $function$;

CREATE OR REPLACE FUNCTION coronation122b.fingerprint(p_quote jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select encode(sha256(convert_to(p_quote::text,'UTF8')),'hex')
$function$;

CREATE OR REPLACE FUNCTION public.coronation122b_quote(p_items jsonb, p_code text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
declare quote jsonb;
begin
 quote:=coronation122b.quote(p_items,p_code);
 return jsonb_build_object('quoteId',coronation122b.fingerprint(quote),'subtotalMinor',quote->'subtotalMinor',
  'originalMinor',quote->'originalMinor','discountMinor',quote->'discountMinor','delivery',quote->'delivery',
  'lines',(select jsonb_agg(jsonb_build_object('name',v->'name','quantity',v->'quantity','unitMinor',v->'unitPrice',
   'lineMinor',v->'lineTotal')) from jsonb_array_elements(quote->'items') v));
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

CREATE UNIQUE INDEX claims_pkey ON coronation122b.claims USING btree (order_id);
CREATE INDEX coronation122b_claims_rule ON coronation122b.claims USING btree (rule_id) WHERE (released_at IS NULL);
CREATE UNIQUE INDEX welcome_one_live_email ON coronation122b.claims USING btree (welcome_email_sha256) WHERE ((welcome_email_sha256 IS NOT NULL) AND (released_at IS NULL));
CREATE UNIQUE INDEX welcome_one_live_owner ON coronation122b.claims USING btree (welcome_owner) WHERE ((welcome_owner IS NOT NULL) AND (released_at IS NULL));
CREATE TRIGGER welcome_guard BEFORE INSERT ON coronation122b.claims FOR EACH ROW EXECUTE FUNCTION coronation122b.welcome_guard();
CREATE TRIGGER coronation122b_release_redemption AFTER UPDATE OF state ON dominion79.holds FOR EACH ROW WHEN (((old.state = 'held'::text) AND (new.state = ANY (ARRAY['expired'::text, 'released'::text])))) EXECUTE FUNCTION coronation122b.release_redemption();

