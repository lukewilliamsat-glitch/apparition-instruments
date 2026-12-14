-- Isolated CORONATION candidate. Reuses the Commerce 67 rule and allocation model.
-- It does not install a parallel inventory authority.
begin;
do $$begin
 if current_database() not in ('dominion78c_fixture','template1') or to_regnamespace('dominion78c') is null then
  raise exception 'CORONATION 122A candidate requires an isolated UNITY fixture database';
 end if;
end$$;
create schema coronation122a;
revoke all on schema coronation122a from public,anon,authenticated,service_role;
create table coronation122a.rules (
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
create index coronation122a_rules_enabled on coronation122a.rules(priority,id)
 where state in ('active','scheduled');
create unique index coronation122a_unique_code on coronation122a.rules(code) where state<>'archived' and code is not null;
create table coronation122a.rule_versions (
 id uuid not null references coronation122a.rules(id),
 revision integer not null,
 actor uuid not null, changed_at timestamptz not null default now(), body jsonb not null,
 primary key(id,revision)
);

create function coronation122a.admin_actor() returns uuid language plpgsql stable set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or not exists(select from public.admin_members where user_id=actor)
 then raise exception 'Commerce Admin membership required' using errcode='42501'; end if;
 return actor;
end $$;

create function coronation122a.require_int(p jsonb, low integer, high integer)
returns integer language plpgsql immutable set search_path='' as $$
begin
 if jsonb_typeof(p) is distinct from 'number' or p::text !~ '^[0-9]{1,10}$'
 or p::text::bigint not between low and high then
  raise exception 'Invalid integer configuration' using errcode='22023';
 end if;
 return p::text::integer;
end $$;


create function public.coronation122a_save_rule(p_id uuid,p_expected integer,p_rule jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=coronation122a.admin_actor(); previous coronation122a.rules; saved coronation122a.rules;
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
   perform coronation122a.require_int(d->'maximumRedemptions',1,1000000);
   if nullif(btrim(p_rule->>'code'),'') is null then raise exception 'A redemption limit requires a code';end if;
  end if;
  if d ? 'minimumSpendMinor' then
   perform coronation122a.require_int(d->'minimumSpendMinor',1,100000000);
  end if;
  for v in select value from jsonb_array_elements(d->'tiers') loop
   perform coronation122a.require_int(v->'minimum',1,99);
   if coalesce(v->>'type','') not in ('percent','fixed','package') then raise exception 'Invalid tier type'; end if;
   perform coronation122a.require_int(v->'value',1,
    case when v->>'type'='percent' then 10000 else 100000000 end);
  end loop;
  if (select count(distinct value->>'minimum') from jsonb_array_elements(d->'tiers'))<>jsonb_array_length(d->'tiers')
  then raise exception 'Duplicate quantity thresholds' using errcode='22023'; end if;
 elsif k in ('bundle','addon') then
  if jsonb_typeof(d->'parts') is distinct from 'array' or jsonb_array_length(d->'parts') not between 1 and 10
    or (k='addon' and (jsonb_array_length(d->'products')=0 or length(btrim(coalesce(d->>'instructions',''))) not between 1 and 500))
    or (k='bundle' and coalesce(d->>'pricing','') not in ('fixed','discount'))
  then raise exception 'Invalid bundle or add-on' using errcode='22023'; end if;
  perform coronation122a.require_int(d->'priceMinor',case when k='addon' then 0 else 1 end,100000000);
  for b in select value from jsonb_array_elements(d->'parts') loop
   if not exists(select from public.components where id=b->>'componentId') then raise exception 'Unknown constituent'; end if;
   perform coronation122a.require_int(b->'quantity',1,99);
  end loop;
  if (select count(distinct value->>'componentId') from jsonb_array_elements(d->'parts'))<>jsonb_array_length(d->'parts')
  then raise exception 'Duplicate constituents' using errcode='22023'; end if;
  if k='bundle' and (select sum((value->>'quantity')::int) from jsonb_array_elements(d->'parts'))<2
  then raise exception 'A bundle must contain at least two units'; end if;
 else raise exception 'Unknown commercial definition';
 end if;
 -- Serialize rule changes against quotes, including new rules and schedule changes.
 perform pg_advisory_xact_lock(122067);
 select * into previous from coronation122a.rules where id=id_value;
 if p_expected is distinct from coalesce(previous.revision,0) then raise exception 'Commerce revision changed' using errcode='40001'; end if;
 if previous.state='archived' or (previous.kind is not null and previous.kind<>k) or (previous.id is null and s<>'draft') then
  raise exception 'Invalid commercial lifecycle transition' using errcode='22023';
 end if;
 if previous.id is null and (select count(*) from coronation122a.rules where state<>'archived')>=100
 then raise exception 'Too many retained commercial definitions'; end if;
 insert into coronation122a.rules values(id_value,coalesce(previous.revision,0)+1,k,s,btrim(p_rule->>'name'),
  coalesce(p_rule->>'description',''),nullif(p_rule->>'startsAt','')::timestamptz,nullif(p_rule->>'endsAt','')::timestamptz,
  nullif(upper(btrim(p_rule->>'code')),''),coronation122a.require_int(p_rule->'priority',0,999),d)
 on conflict(id) do update set revision=excluded.revision,state=excluded.state,name=excluded.name,
  description=excluded.description,starts_at=excluded.starts_at,ends_at=excluded.ends_at,
  code=excluded.code,priority=excluded.priority,data=excluded.data returning * into saved;
 insert into coronation122a.rule_versions(id,revision,actor,body) values(saved.id,saved.revision,actor,to_jsonb(saved));
 return to_jsonb(saved);
end $$;


create function coronation122a.apply_offer(p_units jsonb, r coronation122a.rules) returns jsonb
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
create table coronation122a.claims (
 order_id uuid primary key references public.orders(id),
 rule_id uuid not null references coronation122a.rules(id),
 rule_revision integer not null,
 claimed_at timestamptz not null default now(),
 released_at timestamptz,
 foreign key (rule_id,rule_revision) references coronation122a.rule_versions(id,revision)
);
create index coronation122a_claims_rule on coronation122a.claims(rule_id) where released_at is null;
alter table coronation122a.rules enable row level security;
alter table coronation122a.rule_versions enable row level security;
alter table coronation122a.claims enable row level security;

create function public.coronation122a_workspace() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform coronation122a.admin_actor();
 return coalesce((select jsonb_agg(to_jsonb(r) order by r.priority,r.id)
  from coronation122a.rules r where state<>'archived'),'[]'::jsonb);
end $$;

-- Input is the server-validated order lines, never a browser price. Keep the
-- original snapshot, even when rounding requires two unit amounts for a line.
create function coronation122a.price(p_items jsonb,p_code text) returns jsonb
language plpgsql stable set search_path='' as $$
declare r coronation122a.rules; item jsonb; category text; quantity integer; ordinal integer:=0;
 units jsonb:='[]'; stacked jsonb; chosen jsonb; applied jsonb:='[]'; best jsonb;
 attempt jsonb; tier_discount bigint:=0; original bigint; net bigint; code_id uuid;
 output jsonb; input_code text:=nullif(upper(btrim(p_code)),'');
begin
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 20
  or octet_length(p_items::text)>250000 or (input_code is not null and input_code !~ '^[A-Z0-9-]{3,32}$') then
  raise exception 'Invalid eligible basket';
 end if;
 for item in select value from jsonb_array_elements(p_items) loop
  quantity:=coronation122a.require_int(item->'quantity',1,99);
  if item->>'currency' is distinct from 'GBP' then raise exception 'Invalid checkout currency';end if;
  perform coronation122a.require_int(item->'unitPrice',1,100000000);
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
  select id into code_id from coronation122a.rules where rules.code=input_code and kind='offer'
   and state in ('active','scheduled') and (starts_at is null or starts_at<=statement_timestamp())
   and (ends_at is null or ends_at>statement_timestamp());
  if code_id is null then raise exception 'Code is unavailable for this basket';end if;
 end if;
 stacked:=units;
 for r in select * from coronation122a.rules where kind='offer' and state in ('active','scheduled')
   and (starts_at is null or starts_at<=statement_timestamp()) and (ends_at is null or ends_at>statement_timestamp())
   and (rules.code is null or id=code_id) and data->>'stacking'='stackable' order by priority,id loop
  attempt:=coronation122a.apply_offer(stacked,r);
  if attempt is null then continue;end if;
  stacked:=attempt->'units';applied:=applied||jsonb_build_array(attempt->'offer');
  tier_discount:=tier_discount+(attempt->>'discount')::bigint;
 end loop;
 best:=applied;chosen:=stacked;
 for r in select * from coronation122a.rules where kind='offer' and state in ('active','scheduled')
   and (starts_at is null or starts_at<=statement_timestamp()) and (ends_at is null or ends_at>statement_timestamp())
   and (rules.code is null or id=code_id) and data->>'stacking'='exclusive' order by priority,id loop
  attempt:=coronation122a.apply_offer(units,r);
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
create function coronation122a.claim_code(p_order uuid,p_rule uuid,p_revision integer) returns void
language plpgsql set search_path='' as $$
declare old coronation122a.claims; r coronation122a.rules;
begin
 if p_rule is null then return;end if;
 perform pg_advisory_xact_lock(122067);
 select * into old from coronation122a.claims where order_id=p_order;
 if found then
  if old.rule_id=p_rule and old.rule_revision=p_revision and old.released_at is null then return;end if;
  raise exception 'Checkout redemption terms changed';
 end if;
 select * into strict r from coronation122a.rules where id=p_rule and revision=p_revision and code is not null;
 if r.state not in ('active','scheduled') or r.starts_at>statement_timestamp() or r.ends_at<=statement_timestamp() or
  (r.data ? 'maximumRedemptions' and (select count(*) from coronation122a.claims where rule_id=p_rule and released_at is null)>=(r.data->>'maximumRedemptions')::int)
 then raise exception 'Code is unavailable for this basket';end if;
 insert into coronation122a.claims(order_id,rule_id,rule_revision) values(p_order,p_rule,p_revision);
end $$;

-- Resolve owner-approved catalogue bundles or a named add-on under its eligible
-- base product. UNITY receives a single assembly line and the canonical BOM.
create function coronation122a.resolve_pack(p_rule uuid,p_quantity integer,p_base text default null)
returns jsonb language plpgsql stable set search_path='' as $$
declare r coronation122a.rules; components jsonb; amount bigint;
 original bigint; base_price bigint:=0; pack_sku text; pack_name text;
begin
 if p_quantity is null or p_quantity not between 1 and 99 then raise exception 'Invalid quantity';end if;
 select * into r from coronation122a.rules where id=p_rule and kind in ('bundle','addon')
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

revoke all on all tables in schema coronation122a from public,anon,authenticated,service_role;
revoke all on all functions in schema coronation122a from public,anon,authenticated,service_role;
revoke all on function public.coronation122a_save_rule(uuid,integer,jsonb), public.coronation122a_workspace()
 from public,anon,authenticated,service_role;
grant execute on function public.coronation122a_save_rule(uuid,integer,jsonb),public.coronation122a_workspace() to authenticated;
commit;
