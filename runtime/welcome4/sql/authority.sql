-- For disposable regression tests only. Function definitions from the released website.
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

CREATE OR REPLACE FUNCTION coronation122b.admin_actor()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid();
begin
 if actor is null or not exists(select from public.admin_members where user_id=actor)
 then raise exception 'Commerce Admin membership required' using errcode='42501'; end if;
 return actor;
end $function$;

CREATE OR REPLACE FUNCTION public.coronation122b_save_rule(p_id uuid, p_expected integer, p_rule jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid:=coronation122b.admin_actor(); previous coronation122b.rules; saved coronation122b.rules;
 k text:=p_rule->>'kind'; s text:=p_rule->>'state'; d jsonb:=p_rule->'data';
 id_value uuid:=coalesce(p_id,gen_random_uuid()); v jsonb; b jsonb; key text;
begin
 if jsonb_typeof(p_rule) is distinct from 'object' or octet_length(p_rule::text)>16000
  or jsonb_typeof(d) is distinct from 'object' or k is null
  or s is null or jsonb_typeof(d->'products') is distinct from 'array'
  or jsonb_typeof(d->'categories') is distinct from 'array'
  or jsonb_typeof(d->'exclude') is distinct from 'array'
  or jsonb_array_length(d->'products')>40 or jsonb_array_length(d->'categories')>20
  or jsonb_array_length(d->'exclude')>40 then
  raise exception 'Invalid commercial definition' using errcode='22023';
 end if;
 if exists(select 1 from jsonb_array_elements_text((d->'products')||(d->'exclude')) x(id)
   where not exists(select from public.components c where c.id=x.id))
 then raise exception 'Unknown product or variant' using errcode='22023'; end if;
 if exists(select 1 from jsonb_array_elements_text(d->'categories') x(category)
   where x.category not in ('potentiometers','capacitors','treble-bleeds','switches','jacks','other'))
 then raise exception 'Unknown category' using errcode='22023'; end if;
 if k='offer' then
  if coalesce(d->>'stacking','') not in ('exclusive','stackable')
    or jsonb_typeof(d->'tiers') is distinct from 'array' or jsonb_array_length(d->'tiers') not between 1 and 8
    or (jsonb_array_length(d->'products')=0 and jsonb_array_length(d->'categories')=0 and d->'all' is distinct from 'true'::jsonb)
  then raise exception 'Invalid eligibility or stacking' using errcode='22023'; end if;
  if d ? 'maximumRedemptions' then
   perform coronation122b.require_int(d->'maximumRedemptions',1,1000000);
   if nullif(btrim(p_rule->>'code'),'') is null then raise exception 'A redemption limit requires a code';end if;
  end if;
  if d ? 'minimumSpendMinor' then
   perform coronation122b.require_int(d->'minimumSpendMinor',1,100000000);
  end if;
  for v in select value from jsonb_array_elements(d->'tiers') loop
   perform coronation122b.require_int(v->'minimum',1,99);
   if coalesce(v->>'type','') not in ('percent','fixed','package') then raise exception 'Invalid tier type'; end if;
   perform coronation122b.require_int(v->'value',1,
    case when v->>'type'='percent' then 10000 else 100000000 end);
  end loop;
  if (select count(distinct value->>'minimum') from jsonb_array_elements(d->'tiers'))<>jsonb_array_length(d->'tiers')
  then raise exception 'Duplicate quantity thresholds' using errcode='22023'; end if;
 elsif k in ('bundle','addon') then
  if jsonb_typeof(d->'parts') is distinct from 'array' or jsonb_array_length(d->'parts') not between 1 and 10
    or (k='addon' and (jsonb_array_length(d->'products')=0 or length(btrim(coalesce(d->>'instructions',''))) not between 1 and 500))
    or (k='bundle' and coalesce(d->>'pricing','') not in ('fixed','discount','percent','sum'))
  then raise exception 'Invalid bundle or add-on' using errcode='22023'; end if;
  perform coronation122b.require_int(d->'priceMinor',case when k='addon' or d->>'pricing'='sum' then 0 else 1 end,case when d->>'pricing'='percent' then 9999 else 100000000 end);
  for b in select value from jsonb_array_elements(d->'parts') loop
   if not exists(select from public.components where id=b->>'componentId') then raise exception 'Unknown constituent'; end if;
   perform coronation122b.require_int(b->'quantity',1,99);
  end loop;
  if (select count(distinct value->>'componentId') from jsonb_array_elements(d->'parts'))<>jsonb_array_length(d->'parts')
  then raise exception 'Duplicate constituents' using errcode='22023'; end if;
  if k='bundle' and (select sum((value->>'quantity')::int) from jsonb_array_elements(d->'parts'))<2
  then raise exception 'A bundle must contain at least two units'; end if;
 else raise exception 'Unknown commercial definition';
 end if;
 -- Serialize rule changes against quotes, including new rules and schedule changes.
 perform pg_advisory_xact_lock(122067);
 select * into previous from coronation122b.rules where id=id_value;
 if p_expected is distinct from coalesce(previous.revision,0) then raise exception 'Commerce revision changed' using errcode='40001'; end if;
 if previous.state='archived' or (previous.kind is not null and previous.kind<>k) or (previous.id is null and s<>'draft') then
  raise exception 'Invalid commercial lifecycle transition' using errcode='22023';
 end if;
 if previous.id is null and (select count(*) from coronation122b.rules where state<>'archived')>=100
 then raise exception 'Too many retained commercial definitions'; end if;
 if k='bundle' and (d ? 'sku' or previous.data ? 'sku') then
  if coalesce(d->>'sku','') !~ '^[A-Z0-9][A-Z0-9_.-]{1,79}$' or jsonb_typeof(d->'website') is distinct from 'boolean' or
    exists(select from public.components c where lower(c.sku)=lower(d->>'sku')) or
    exists(select from public.assemblies a where lower(a.sku)=lower(d->>'sku') and a.id<>id_value::text)
  then raise exception 'Choose a unique bundle SKU and website visibility';end if;
  if previous.id is null and exists(select from public.assemblies where id=id_value::text) then raise exception 'Existing assembly identity';end if;
  if previous.id is not null and (previous.data->>'sku' is null or previous.data->>'sku'<>d->>'sku' and previous.state<>'draft') then raise exception 'Duplicate the configuration to change a released SKU';end if;
  if exists(select from marketplace116.mapping m where m.kind='assembly' and m.target=id_value::text and m.active)
   and (s<>'active' or previous.data->'parts' is distinct from d->'parts') then raise exception 'Disable active eBay mappings before changing contents or retiring this bundle';end if;
  if s='scheduled' or nullif(p_rule->>'startsAt','') is not null or nullif(p_rule->>'endsAt','') is not null then raise exception 'Use explicit activation for a linked assembly';end if;
  if s='active' and exists(select from jsonb_array_elements(d->'parts') x join public.components c on c.id=x->>'componentId'
    where c.active is not true or (d->>'website'='true' and (c.individually is not true or coalesce(c.sale_price,0)<1))) then raise exception 'Choose available components';end if;
  insert into public.assemblies(id,sku,name,category,kind,active) values(id_value::text,d->>'sku',btrim(p_rule->>'name'),'Bundle','assembly',s='active')
  on conflict(id) do update set name=excluded.name,sku=excluded.sku,active=excluded.active,updated_at=now()
   where assemblies.kind='assembly' and assemblies.category='Bundle';
  if not found then raise exception 'Assembly identity conflict';end if;
  delete from public.assembly_bom where assembly_id=id_value::text;
  if s<>'archived' then
   insert into public.assembly_bom(assembly_id,component_id,quantity,position)
   select id_value::text,x->>'componentId',(x->>'quantity')::int,ordinality-1 from jsonb_array_elements(d->'parts') with ordinality t(x,ordinality);
  end if;
 end if;
 insert into coronation122b.rules values(id_value,coalesce(previous.revision,0)+1,k,s,btrim(p_rule->>'name'),
  coalesce(p_rule->>'description',''),nullif(p_rule->>'startsAt','')::timestamptz,nullif(p_rule->>'endsAt','')::timestamptz,
  nullif(upper(btrim(p_rule->>'code')),''),coronation122b.require_int(p_rule->'priority',0,999),d)
 on conflict(id) do update set revision=excluded.revision,state=excluded.state,name=excluded.name,
  description=excluded.description,starts_at=excluded.starts_at,ends_at=excluded.ends_at,
  code=excluded.code,priority=excluded.priority,data=excluded.data returning * into saved;
 insert into coronation122b.rule_versions(id,revision,actor,body) values(saved.id,saved.revision,actor,to_jsonb(saved));
 if k='bundle' and s='active' and d->>'website'='true' then perform coronation122b.resolve_pack(id_value,1,null);end if;
 return to_jsonb(saved);
end $function$;

CREATE OR REPLACE FUNCTION public.welcome_campaign_config(p_state text, p_expected integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
END $function$;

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
end $function$;
