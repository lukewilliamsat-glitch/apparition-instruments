begin;
set local lock_timeout='3s';
create schema coronation122b;
revoke all on schema coronation122b from public,anon,authenticated,service_role;
create table coronation122b.rules (
 id uuid primary key, revision integer not null check(revision>0),
 kind text not null check(kind in ('offer','bundle','addon')),
 state text not null check(state in ('draft','scheduled','active','paused','archived')),
 name text not null check(length(btrim(name)) between 1 and 120),
 description text not null check(length(description)<=600),
 starts_at timestamptz, ends_at timestamptz,
 code text check(code ~ '^[A-Z0-9-]{3,32}$'),
 priority integer not null check(priority between 0 and 999),
 data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<=12000),
 check(ends_at is null or starts_at is null or ends_at>starts_at),
 check(state<>'scheduled' or starts_at is not null),
 check(kind='offer' or code is null)
);
create index coronation122b_rules_enabled on coronation122b.rules(priority,id)
 where state in ('active','scheduled');
create unique index coronation122b_unique_code on coronation122b.rules(code) where state<>'archived' and code is not null;
create table coronation122b.rule_versions (
 id uuid not null references coronation122b.rules(id),
 revision integer not null,
 actor uuid not null, changed_at timestamptz not null default now(), body jsonb not null,
 primary key(id,revision)
);

create function coronation122b.admin_actor() returns uuid language plpgsql stable set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or not exists(select from public.admin_members where user_id=actor)
 then raise exception 'Commerce Admin membership required' using errcode='42501'; end if;
 return actor;
end $$;

create function coronation122b.require_int(p jsonb, low integer, high integer)
returns integer language plpgsql immutable set search_path='' as $$
begin
 if jsonb_typeof(p) is distinct from 'number' or p::text !~ '^[0-9]{1,10}$'
 or p::text::bigint not between low and high then
  raise exception 'Invalid integer configuration' using errcode='22023';
 end if;
 return p::text::integer;
end $$;


create function public.coronation122b_save_rule(p_id uuid,p_expected integer,p_rule jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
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
    or (k='bundle' and coalesce(d->>'pricing','') not in ('fixed','discount'))
  then raise exception 'Invalid bundle or add-on' using errcode='22023'; end if;
  perform coronation122b.require_int(d->'priceMinor',case when k='addon' then 0 else 1 end,100000000);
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
 insert into coronation122b.rules values(id_value,coalesce(previous.revision,0)+1,k,s,btrim(p_rule->>'name'),
  coalesce(p_rule->>'description',''),nullif(p_rule->>'startsAt','')::timestamptz,nullif(p_rule->>'endsAt','')::timestamptz,
  nullif(upper(btrim(p_rule->>'code')),''),coronation122b.require_int(p_rule->'priority',0,999),d)
 on conflict(id) do update set revision=excluded.revision,state=excluded.state,name=excluded.name,
  description=excluded.description,starts_at=excluded.starts_at,ends_at=excluded.ends_at,
  code=excluded.code,priority=excluded.priority,data=excluded.data returning * into saved;
 insert into coronation122b.rule_versions(id,revision,actor,body) values(saved.id,saved.revision,actor,to_jsonb(saved));
 return to_jsonb(saved);
end $$;


create function coronation122b.apply_offer(p_units jsonb, r coronation122b.rules) returns jsonb
language plpgsql set search_path='' as $$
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
end $$;

-- A claim remains counted until UNITY has verified release. Refunds and paid
-- orders never restore usage. An unresolved provider handoff keeps its claim.
create table coronation122b.claims (
 order_id uuid primary key references public.orders(id),
 rule_id uuid not null references coronation122b.rules(id),
 rule_revision integer not null,
 claimed_at timestamptz not null default now(),
 released_at timestamptz,
 foreign key (rule_id,rule_revision) references coronation122b.rule_versions(id,revision)
);
create index coronation122b_claims_rule on coronation122b.claims(rule_id) where released_at is null;
alter table coronation122b.rules enable row level security;
alter table coronation122b.rule_versions enable row level security;
alter table coronation122b.claims enable row level security;

create function public.coronation122b_workspace() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform coronation122b.admin_actor();
 return coalesce((select jsonb_agg(to_jsonb(r) order by r.priority,r.id)
  from coronation122b.rules r where state<>'archived'),'[]'::jsonb);
end $$;

-- Input is the server-validated order lines, never a browser price. Keep the
-- original snapshot, even when rounding requires two unit amounts for a line.
create function coronation122b.price(p_items jsonb,p_code text) returns jsonb
language plpgsql stable set search_path='' as $$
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
end $$;

-- Called by the trusted checkout transaction after pricing, before commit.
-- The fixture calls it alongside the same stock reserve operation. It never
-- counts browser activity, local time or payment failures as a released use.
create function coronation122b.claim_code(p_order uuid,p_rule uuid,p_revision integer) returns void
language plpgsql set search_path='' as $$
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
end $$;

-- Resolve owner-approved catalogue bundles or a named add-on under its eligible
-- base product. UNITY receives a single assembly line and the canonical BOM.
create function coronation122b.resolve_pack(p_rule uuid,p_quantity integer,p_base text default null)
returns jsonb language plpgsql stable set search_path='' as $$
declare r coronation122b.rules; components jsonb; amount bigint;
 original bigint; base_price bigint:=0; pack_sku text; pack_name text;
begin
 if p_quantity is null or p_quantity not between 1 and 99 then raise exception 'Invalid quantity';end if;
 select * into r from coronation122b.rules where id=p_rule and kind in ('bundle','addon')
  and state in ('active','scheduled') and (starts_at is null or starts_at<=statement_timestamp())
  and (ends_at is null or ends_at>statement_timestamp());
 if not found or (r.kind='bundle' and p_base is not null) or (r.kind='addon' and p_base is null) then
  raise exception 'Bundle or add-on is unavailable';end if;
 components:=r.data->'parts';pack_name:=r.name;
 if r.kind='addon' then
  if not ((r.data->'products') ? p_base) or (r.data->'exclude') ? p_base or
   exists(select from jsonb_array_elements(components) x where x->>'componentId'=p_base) then
   raise exception 'Add-on is unavailable for that product';end if;
  select sale_price,name||' + '||r.name into base_price,pack_name from public.components where id=p_base;
  components:=components||jsonb_build_array(jsonb_build_object('componentId',p_base,'quantity',1));
 end if;
 -- S01 SKUs are established ordinary component units. Broader mappings and
 -- precision-matched products remain outside this limited candidate.
 if exists(select from jsonb_array_elements(components) part left join public.components c
  on c.id=part->>'componentId' where c.active is not true or c.individually is not true
  or coalesce(c.sale_price,0)<1 or coalesce(c.sku,'') !~ '^AI-[A-Z0-9-]+-S01$') then
  raise exception 'A constituent is unavailable for ordinary purchase';end if;
 select sum(c.sale_price::bigint*(p->>'quantity')::int) into original from jsonb_array_elements(components) p
  join public.components c on c.id=p->>'componentId';
 amount:=case when r.kind='addon' then base_price+(r.data->>'priceMinor')::bigint
  when r.data->>'pricing'='fixed' then (r.data->>'priceMinor')::bigint
  else original-(r.data->>'priceMinor')::bigint end;
 if amount not between 1 and original then raise exception 'Bundle or add-on price is invalid';end if;
 pack_sku:=upper(r.kind)||'-'||r.id;
 return jsonb_build_object('type','assembly','productId',r.id,'sku',pack_sku,'name',pack_name,'currency','GBP',
  'quantity',p_quantity,'unitPrice',amount,'lineTotal',p_quantity*amount,
  'snapshot',jsonb_build_object('stockRequirements',components,'commercialRule',jsonb_build_object('id',r.id,'revision',r.revision,
   'baseProductId',p_base,'instructions',r.data->>'instructions'),'originalUnitPrice',original));
end $$;

revoke all on all tables in schema coronation122b from public,anon,authenticated,service_role;
revoke all on all functions in schema coronation122b from public,anon,authenticated,service_role;
revoke all on function public.coronation122b_save_rule(uuid,integer,jsonb), public.coronation122b_workspace()
 from public,anon,authenticated,service_role;
grant execute on function public.coronation122b_save_rule(uuid,integer,jsonb),public.coronation122b_workspace() to authenticated;

CREATE FUNCTION coronation122b.catalogue_lines(p_request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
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
  stored_items jsonb:='[]'::jsonb;
  price_parts jsonb;
  part_stock bigint;
begin
 perform public.assert_store_accepting_orders();
 if p_request is null or jsonb_typeof(p_request)<>'object' or length(p_request::text)>250000
    or jsonb_typeof(p_request->'items')<>'array' or jsonb_array_length(p_request->'items') not between 1 and 10 then
  raise exception 'Order must contain between 1 and 10 items' using errcode='22023';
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
    or choice->>'matching' is distinct from 'standard' or snapshot->>'kitType'<>'les-paul' or snapshot->>'schemaVersion'<>'3'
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
 return stored_items;
end;
$function$;
create table coronation122b.checkout_quotes (
 order_id uuid primary key references public.orders(id),
 quote_id text not null check(quote_id ~ '^[0-9a-f]{64}$'),
 original_minor bigint not null check(original_minor>0),
 discount_minor bigint not null check(discount_minor>=0 and discount_minor<original_minor),
 offers jsonb not null
);
alter table coronation122b.checkout_quotes enable row level security;
revoke all on coronation122b.checkout_quotes from public,anon,authenticated,service_role;

create function coronation122b.quote(p_items jsonb,p_code text)
returns jsonb language plpgsql set search_path='' as $$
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
end $$;

create function coronation122b.fingerprint(p_quote jsonb)
returns text language sql immutable set search_path='' as $$
 select encode(sha256(convert_to(p_quote::text,'UTF8')),'hex')
$$;

create function public.coronation122b_quote(p_items jsonb,p_code text default null)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='5s' as $$
declare quote jsonb;
begin
 quote:=coronation122b.quote(p_items,p_code);
 return jsonb_build_object('quoteId',coronation122b.fingerprint(quote),'subtotalMinor',quote->'subtotalMinor',
  'originalMinor',quote->'originalMinor','discountMinor',quote->'discountMinor','delivery',quote->'delivery',
  'lines',(select jsonb_agg(jsonb_build_object('name',v->'name','quantity',v->'quantity','unitMinor',v->'unitPrice',
   'lineMinor',v->'lineTotal')) from jsonb_array_elements(quote->'items') v));
end $$;

-- Storefront can discover only active, named packs. Codes and draft rules stay private.
create function public.coronation122b_packs()
returns jsonb language sql stable security definer set search_path='' set statement_timeout='5s' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'kind',kind,'name',name,'description',description,
  'products',data->'products','excluded',data->'exclude') order by priority,id),'[]'::jsonb)
 from coronation122b.rules where kind in ('addon','bundle') and state in ('active','scheduled') and
 (starts_at is null or starts_at<=statement_timestamp()) and (ends_at is null or ends_at>statement_timestamp())
$$;

create function public.coronation122b_has_active()
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from coronation122b.rules where state in ('active','scheduled') and
 (starts_at is null or starts_at<=statement_timestamp()) and (ends_at is null or ends_at>statement_timestamp()))
$$;

create function public.coronation122b_checkout(p_request jsonb,p_owner text,p_expiration bigint)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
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
end $$;

-- Run inside the existing provider-authorised hold disposition transaction.
create function coronation122b.release_redemption() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update coronation122b.claims set released_at=clock_timestamp() where order_id=new.order_id and released_at is null;
 return new;
end $$;
create trigger coronation122b_release_redemption after update of state on dominion79.holds
 for each row when (old.state='held' and new.state in ('expired','released')) execute function coronation122b.release_redemption();

revoke all on all functions in schema coronation122b from public,anon,authenticated,service_role;
revoke all on function public.coronation122b_quote(jsonb,text),public.coronation122b_checkout(jsonb,text,bigint),
 public.coronation122b_has_active(),public.coronation122b_packs() from public,anon,authenticated,service_role;
grant execute on function public.coronation122b_quote(jsonb,text),public.coronation122b_checkout(jsonb,text,bigint),
 public.coronation122b_has_active() to service_role;
grant execute on function public.coronation122b_packs() to anon,authenticated;

create function public.coronation122b_admin_preview(p_id uuid,p_product text,p_quantity integer)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='5s' as $$
declare r coronation122b.rules; c public.components; units jsonb; preview jsonb; original bigint; amount bigint;
begin
 perform coronation122b.admin_actor();
 if p_quantity is null or p_quantity not between 1 and 99 then raise exception 'Invalid preview quantity';end if;
 select * into strict r from coronation122b.rules where id=p_id and state<>'archived';
 if r.kind='offer' then
  select * into strict c from public.components where id=p_product and active and individually and sale_price>0;
  original:=c.sale_price::bigint*p_quantity;
  select jsonb_agg(jsonb_build_object('type','component','productId',c.id,'category',c.category,'gross',c.sale_price,'remaining',c.sale_price))
   into units from generate_series(1,p_quantity);
  preview:=coronation122b.apply_offer(units,r);
  amount:=original-coalesce((preview->>'discount')::bigint,0);
 else
  if exists(select from jsonb_array_elements(r.data->'parts') p left join public.components a on a.id=p->>'componentId'
   where a.active is not true or a.individually is not true or coalesce(a.sale_price,0)<1 or coalesce(a.sku,'') !~ '^AI-[A-Z0-9-]+-S01$')
  then raise exception 'A constituent is unavailable for ordinary purchase';end if;
  select sum(a.sale_price::bigint*(p->>'quantity')::int) into original
   from jsonb_array_elements(r.data->'parts') p join public.components a on a.id=p->>'componentId';
  if r.kind='addon' then
   if not ((r.data->'products') ? p_product) or (r.data->'exclude') ? p_product
     or exists(select from jsonb_array_elements(r.data->'parts') p where p->>'componentId'=p_product)
   then raise exception 'Add-on is unavailable for that product';end if;
   select * into strict c from public.components where id=p_product and active and individually and sale_price>0
    and sku~'^AI-[A-Z0-9-]+-S01$';
   original:=original+c.sale_price;amount:=c.sale_price+(r.data->>'priceMinor')::bigint;
  else
   amount:=case when r.data->>'pricing'='fixed' then (r.data->>'priceMinor')::bigint
    else original-(r.data->>'priceMinor')::bigint end;
  end if;
  if amount not between 1 and original then raise exception 'Bundle or add-on price is invalid';end if;
  original:=original*p_quantity;amount:=amount*p_quantity;
 end if;
 return jsonb_build_object('originalMinor',original,'subtotalMinor',amount,'discountMinor',original-amount);
end $$;
revoke all on function public.coronation122b_admin_preview(uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.coronation122b_admin_preview(uuid,text,integer) to authenticated;

commit;
