CREATE OR REPLACE FUNCTION coronation122b.require_int(p jsonb, low integer, high integer)
 RETURNS integer
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
begin
 if jsonb_typeof(p) is distinct from 'number' or p::text !~ '^[0-9]{1,10}$'
 or p::text::bigint not between low and high then
  raise exception 'Invalid integer configuration' using errcode='22023';
 end if;
 return p::text::integer;
end $function$;

CREATE OR REPLACE FUNCTION coronation122b.apply_offer(p_units jsonb, r coronation122b.rules)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare tier jsonb; gross bigint; discount bigint; allocation bigint; balance bigint; allocated bigint:=0;
 ids integer[]; ix integer; groups integer; min_qty integer; unit jsonb; modified jsonb:=p_units;
begin
 select array_agg(n::integer-1 order by (v->>'remaining')::bigint desc,n) into ids
 from jsonb_array_elements(p_units) with ordinality as x(v,n)
 where v->>'type'='component'
 and not ((r.data->'exclude') ? (v->>'productId'))
 and (r.data->'all'='true'::jsonb or (r.data->'products') ? (v->>'productId') or (r.data->'categories') ? (v->>'category'));
 select value into tier from jsonb_array_elements(r.data->'tiers')
  where (value->>'minimum')::int<=coalesce(cardinality(ids),0) order by (value->>'minimum')::int desc limit 1;
 if tier is null then return null; end if;
 if coalesce((r.data->>'minimumSpendMinor')::bigint,0) >
    (select sum((p_units->k->>'gross')::bigint) from unnest(ids) k) then return null;end if;
 min_qty:=(tier->>'minimum')::int;
 if tier->>'type'='package' then
  ids:=array(select k from unnest(ids) k where not coalesce((p_units->k->>'packageUsed')::boolean,false));
  select value into tier from jsonb_array_elements(r.data->'tiers') where value->>'type'='package'
    and (value->>'minimum')::int<=cardinality(ids) order by (value->>'minimum')::int desc limit 1;
  if tier is null then return null; end if;
  min_qty:=(tier->>'minimum')::int;
 end if;
 groups:=cardinality(ids)/min_qty;
 if tier->>'type'='package' then ids:=ids[1:groups*min_qty]; end if;
 select sum((p_units->k->>'remaining')::bigint) into gross from unnest(ids) k;
 discount:=case tier->>'type' when 'percent' then (gross*(tier->>'value')::bigint+5000)/10000
  when 'fixed' then groups*(tier->>'value')::bigint
  else greatest(0,gross-groups*(tier->>'value')::bigint) end;
 -- A physical line is never rounded below one penny. Fixed-package groups
 -- occupy the highest-priced available eligible units, as in the draft studio.
 discount:=least(discount,gross-cardinality(ids));
 if discount<=0 then return null; end if;
 balance:=gross-cardinality(ids);
 foreach ix in array ids loop
  unit:=modified->ix;
  allocation:=((unit->>'remaining')::bigint-1)*discount/balance;
  modified:=jsonb_set(modified,array[ix::text],unit||jsonb_build_object('remaining',(unit->>'remaining')::bigint-allocation,
   'packageUsed',coalesce((unit->>'packageUsed')::boolean,false) or tier->>'type'='package',
   'offers',coalesce(unit->'offers','[]'::jsonb)||jsonb_build_array(r.id)),false);
  allocated:=allocated+allocation;
 end loop;
 foreach ix in array ids loop
  exit when allocated=discount;
  if (modified->ix->>'remaining')::bigint>1 then
   modified:=jsonb_set(modified,array[ix::text,'remaining'],to_jsonb((modified->ix->>'remaining')::bigint-1),false);
   allocated:=allocated+1;
  end if;
 end loop;
 if allocated<>discount then raise exception 'Discount allocation failed'; end if;
 return jsonb_build_object('units',modified,'discount',discount,
  'offer',jsonb_build_object('id',r.id,'revision',r.revision,'name',r.name,'discountMinor',discount,'minimum',min_qty));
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
    jsonb_build_object('pricing',jsonb_build_object('originalUnitPrice',p_items->g.ordinal->'unitPrice',
     'unitDiscount', (p_items->g.ordinal->>'unitPrice')::bigint-g.net,'offers',g.offers))
   else '{}'::jsonb end) order by g.ordinal,g.net,g.offers) into output
 from (select (v->>'ordinal')::int ordinal,(v->>'remaining')::bigint net,v->'offers' offers,count(*) quantity
  from jsonb_array_elements(chosen) v group by 1,2,3) g;
 select sum((value->>'lineTotal')::bigint) into net from jsonb_array_elements(output);
 if original-net<>tier_discount then raise exception 'Discount allocation does not reconcile';end if;
 return jsonb_build_object('originalMinor',original,'discountMinor',tier_discount,'subtotalMinor',net,
  'items',output,'offers',best,'codeRuleId',code_id);
end $function$;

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

CREATE OR REPLACE FUNCTION coronation122b.fingerprint(p_quote jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select encode(sha256(convert_to(p_quote::text,'UTF8')),'hex')
$function$;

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
