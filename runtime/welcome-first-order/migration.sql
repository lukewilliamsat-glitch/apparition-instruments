-- Draft candidate. Install only with the protected commerce release; does not create or activate a code.
BEGIN;
ALTER TABLE coronation122b.claims ADD COLUMN welcome_email_sha256 bytea;
ALTER TABLE coronation122b.claims ADD COLUMN welcome_owner uuid;
ALTER TABLE coronation122b.claims ADD CONSTRAINT welcome_identity_pair CHECK (
 (welcome_email_sha256 IS NULL AND welcome_owner IS NULL) OR
 (welcome_email_sha256 IS NOT NULL AND octet_length(welcome_email_sha256)=32 AND welcome_owner IS NOT NULL));
CREATE UNIQUE INDEX welcome_one_live_email ON coronation122b.claims(welcome_email_sha256)
 WHERE welcome_email_sha256 IS NOT NULL AND released_at IS NULL;
CREATE UNIQUE INDEX welcome_one_live_owner ON coronation122b.claims(welcome_owner)
 WHERE welcome_owner IS NOT NULL AND released_at IS NULL;

CREATE FUNCTION public.welcome_first_order_eligible(p_owner uuid) RETURNS boolean
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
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
END $$;
REVOKE ALL ON FUNCTION public.welcome_first_order_eligible(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.welcome_first_order_eligible(uuid) TO service_role;

CREATE FUNCTION coronation122b.welcome_guard() RETURNS trigger
 LANGUAGE plpgsql SET search_path TO '' AS $$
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
END $$;
REVOKE ALL ON FUNCTION coronation122b.welcome_guard() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER welcome_guard BEFORE INSERT ON coronation122b.claims
 FOR EACH ROW EXECUTE FUNCTION coronation122b.welcome_guard();

CREATE FUNCTION public.welcome_campaign_summary(p_from date,p_to date) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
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
END $$;
REVOKE ALL ON FUNCTION public.welcome_campaign_summary(date,date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.welcome_campaign_summary(date,date) TO authenticated;
CREATE FUNCTION public.welcome_campaign_config(p_state text,p_expected integer) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE r coronation122b.rules%rowtype; saved jsonb;
BEGIN
 PERFORM coronation122b.admin_actor();
 IF p_state IS NULL OR p_state NOT IN ('draft','active','paused') THEN RAISE EXCEPTION 'Unsupported welcome lifecycle'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(122067);
 SELECT * INTO r FROM coronation122b.rules WHERE code='APPARITION10' AND state<>'archived';
 IF p_expected IS DISTINCT FROM coalesce(r.revision,0) THEN RAISE EXCEPTION 'Refresh campaign state' USING ERRCODE='40001'; END IF;
 IF (r.id IS NULL AND p_state<>'draft') OR (r.id IS NOT NULL AND p_state='draft') THEN RAISE EXCEPTION 'Create a draft before activation'; END IF;
 saved:=public.coronation122b_save_rule(r.id,p_expected,jsonb_build_object(
  'kind','offer','state',p_state,'name','Apparition Welcome Offer','description','10% off eligible first direct order merchandise, verified email required. Cannot be combined with other offers.',
  'code','APPARITION10','priority',0,'data',jsonb_build_object('all',true,'products','[]'::jsonb,'categories','[]'::jsonb,
   'exclude','[]'::jsonb,'stacking','exclusive','tiers',jsonb_build_array(jsonb_build_object('minimum',1,'type','percent','value',1000)))));
 RETURN jsonb_build_object('state',saved->>'state','revision',saved->'revision');
END $$;
REVOKE ALL ON FUNCTION public.welcome_campaign_config(text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.welcome_campaign_config(text,integer) TO authenticated;

-- Existing production definitions; only welcome kit eligibility and preserving snapshot pricing are changed.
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
 where (v->>'type'='component' or (r.code='APPARITION10' and v->>'type'='kit'))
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
end $function$
;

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
end $function$
;

COMMIT;
