CREATE OR REPLACE FUNCTION coronation122b.resolve_pack(p_rule uuid, p_quantity integer, p_base text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare r coronation122b.rules; components jsonb; amount bigint;
 original bigint; base_price bigint:=0; pack_sku text; pack_name text;
begin
 if p_quantity is null or p_quantity not between 1 and 99 then raise exception 'Invalid quantity';end if;
 select * into r from coronation122b.rules where id=p_rule and kind in ('bundle','addon')
  and state in ('active','scheduled') and (starts_at is null or starts_at<=statement_timestamp())
  and (ends_at is null or ends_at>statement_timestamp());
 if not found or (r.kind='bundle' and p_base is not null) or (r.kind='addon' and p_base is null) then
  raise exception 'Bundle or add-on is unavailable';end if;
 if r.kind='bundle' and r.data ? 'sku' and (r.data->>'website' is distinct from 'true' or not exists(
  select from public.assemblies a where a.id=r.id::text and a.sku=r.data->>'sku' and a.active and a.kind='assembly'
  and (select jsonb_agg(jsonb_build_object('componentId',b.component_id,'quantity',b.quantity) order by b.position) from public.assembly_bom b where b.assembly_id=a.id)=r.data->'parts'))
  then raise exception 'This configuration is unavailable';end if;
 components:=r.data->'parts';pack_name:=r.name;
 if r.kind='addon' then
  if not ((r.data->'products') ? p_base) or (r.data->'exclude') ? p_base or
   exists(select from jsonb_array_elements(components) x where x->>'componentId'=p_base) then
   raise exception 'Add-on is unavailable for that product';end if;
  select sale_price,name||' + '||r.name into base_price,pack_name from public.components where id=p_base;
  components:=components||jsonb_build_array(jsonb_build_object('componentId',p_base,'quantity',1));
 end if;
 -- Preserve eligibility of legacy packs and allow individually sold parts for managed bundles.
 if exists(select from jsonb_array_elements(components) part left join public.components c
  on c.id=part->>'componentId' where c.active is not true or c.individually is not true
  or coalesce(c.sale_price,0)<1 or (not (r.data ? 'sku') and coalesce(c.sku,'') !~ '^AI-[A-Z0-9-]+-S01$')) then
  raise exception 'A constituent is unavailable for ordinary purchase';end if;
 select sum(c.sale_price::bigint*(p->>'quantity')::int) into original from jsonb_array_elements(components) p
  join public.components c on c.id=p->>'componentId';
 amount:=case when r.kind='addon' then base_price+(r.data->>'priceMinor')::bigint
  when r.data->>'pricing'='percent' then original-round(original::numeric*(r.data->>'priceMinor')::numeric/10000)::bigint
  when r.data->>'pricing'='sum' then original
  when r.data->>'pricing'='fixed' then (r.data->>'priceMinor')::bigint
  else original-(r.data->>'priceMinor')::bigint end;
 if amount is null or amount<1 or amount>100000000 or (amount>original and not (r.kind='bundle' and r.data ? 'sku' and r.data->>'pricing'='fixed')) then raise exception 'Bundle or add-on price is invalid';end if;
 pack_sku:=case when r.kind='bundle' then coalesce(r.data->>'sku',upper(r.kind)||'-'||r.id) else upper(r.kind)||'-'||r.id end;
 original:=greatest(original,amount);
 return jsonb_build_object('type','assembly','productId',r.id,'sku',pack_sku,'name',pack_name,'currency','GBP',
  'quantity',p_quantity,'unitPrice',amount,'lineTotal',p_quantity*amount,
  'snapshot',jsonb_build_object('stockRequirements',components,'assemblyId',r.id,'sku',pack_sku,'commercialRule',jsonb_build_object('id',r.id,'revision',r.revision,
   'baseProductId',p_base,'instructions',r.data->>'instructions'),'originalUnitPrice',original));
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
CREATE OR REPLACE FUNCTION public.coronation122b_packs() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET statement_timeout='5s' AS $packs$
declare r coronation122b.rules; result jsonb:='[]'; line jsonb; capacity bigint;
begin
 for r in select * from coronation122b.rules where kind in ('addon','bundle') and state in ('active','scheduled')
  and (starts_at is null or starts_at<=statement_timestamp()) and (ends_at is null or ends_at>statement_timestamp()) order by priority,id loop
  line:=null;capacity:=null;
  if r.kind='bundle' then
   if r.data->>'website'='false' then continue; end if;
   begin
    line:=coronation122b.resolve_pack(r.id,1,null);
    select min(greatest(0,coalesce(i.quantity,0)-dominion79.unavailable(x->>'componentId'))/(x->>'quantity')::bigint) into capacity
    from jsonb_array_elements(r.data->'parts') x left join public.inventory i on i.component_id=x->>'componentId';
   exception when raise_exception then continue;end;
  end if;
  result:=result||jsonb_build_array(jsonb_build_object('id',r.id,'kind',r.kind,'name',r.name,'description',r.description,
   'products',r.data->'products','excluded',r.data->'exclude','price',line->'unitPrice','available',capacity,
   'parts',case when r.kind='bundle' then r.data->'parts' end,'upgradeOf',r.data->>'upgradeOf'));
 end loop;
 return result;
end $packs$;
CREATE OR REPLACE FUNCTION marketplace116a.outbound_rows(op text, seller text)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
begin
 if op='Listing stock' then
  return query
  select jsonb_build_object('key',c.listing||':'||c.sku,'listing',c.listing,'sku',c.sku,'target',c.target,
   'units',c.units,'variation',c.variation,'quantity',floor(r.available_units::numeric/c.units)::int,
   'revision',md5(to_jsonb(c)::text||r.available_units::text||i.updated_at::text))
  from marketplace116a.autonomy_stock_readiness(now()) r join marketplace116.catalogue c using(listing,sku)
  join public.inventory i on i.component_id=c.target
  where r.available_units between 0 and 999999 and (c.units=1 and coalesce(c.issue,'')='' or
    c.units=2 and coalesce(c.issue,'')='' or c.units=2 and c.listing='128216323533' and c.sku='AI-CAP-CDE-225P-473J-M02' and c.target='cde-047')
   and not ('inactive-component'=any(r.blockers))
   and not exists(select from marketplace116.mapping m where m.env='production' and m.subject=seller and m.listing=c.listing and lower(m.sku)=lower(c.sku))
   and not exists(select from marketplace116.catalogue c2 where c2.listing=c.listing and lower(c2.sku)=lower(c.sku) and c2.sku<>c.sku)
  order by c.listing,c.sku;
  return query
  with offers as (
   select m.listing,m.sku,m.target,m.revision,m.kind,coalesce(a.sku,c.sku) display_sku,
    case when m.kind='component' then jsonb_build_array(jsonb_build_object('componentId',c.id,'quantity',1))
    else r.data->'parts' end parts
   from marketplace116.mapping m left join public.components c on m.kind='component' and c.id=m.target and c.active and c.individually
    left join public.assemblies a on m.kind='assembly' and a.id=m.target and a.active and a.category='Bundle'
    left join coronation122b.rules r on r.id::text=a.id and r.kind='bundle' and r.state='active' and r.data->>'sku'=a.sku
   where m.env='production' and m.subject=seller and m.active and m.listing~'^[0-9]{10,20}$' and lower(coalesce(a.sku,c.sku))=m.sku
   and (c.id is not null or (r.id is not null and r.data->'parts'=(select jsonb_agg(jsonb_build_object('componentId',b.component_id,'quantity',b.quantity) order by b.position) from public.assembly_bom b where b.assembly_id=a.id)))
   and not exists(select from marketplace116.catalogue d where d.listing=m.listing and (lower(d.sku)=m.sku or lower(d.alias)=m.sku))
  )
  select jsonb_build_object('key',o.listing||':'||o.display_sku,'listing',o.listing,'sku',o.display_sku,'target',o.target,'units',1,
   'pools',v.pools,'quantity',v.qty,'revision',md5(to_jsonb(o)::text||v.token)) from offers o
  cross join lateral (select min((j->>'available')::bigint/(x->>'quantity')::int) qty,jsonb_agg(x->>'componentId') pools,
    string_agg(i.updated_at::text||j::text,',' order by i.component_id) token,
    bool_and(coalesce(j->>'reservationIntegrity'='consistent' and j->>'balanceDelta'='0' and j->>'available'~'^[0-9]+$' and c.active,false)) ok,count(*) n
   from jsonb_array_elements(o.parts) x join public.inventory i on i.component_id=x->>'componentId' join public.components c on c.id=i.component_id
   cross join lateral (select ironclad69.nexus_stock(i.component_id) j) st) v
   where v.ok and v.n=jsonb_array_length(o.parts) and v.qty between 0 and 999999;
 elsif op='Dispatch' then
  return query
  select jsonb_build_object('key',o.id,'ref',l.ref,'shippedAt',r.shipped_at,
   'carrier',case when lower(trim(o.dispatch_details->>'carrier')) in ('royal mail','royalmail') then 'RoyalMail' else trim(o.dispatch_details->>'carrier') end,
   'tracking',trim(o.dispatch_details->>'tracking_reference'),'lines',ln.lines,
   'revision',md5(o.id::text||l.ref||r.shipped_at::text||o.dispatch_details::text||ln.lines::text))
  from marketplace116a.autonomy_dispatch_readiness(now()) r join public.orders o on o.id=r.order_id
  join marketplace116.link l on l.order_id=o.id and l.env='production' and l.subject=seller and l.ref=o.external_reference
  cross join lateral (select jsonb_agg(jsonb_build_object('lineItemId',v->>'id','quantity',(v->>'qty')::int) order by v->>'id') lines from jsonb_array_elements(l.evidence) v) ln
  where r.blockers <@ array['write-scope-required','fresh-provider-fulfilment-read-required']
   and marketplace116a.privacy_order_clear(o.id) and o.payment_status='paid' and coalesce(o.refunded_pence,0)=0
   and not exists(select from marketplace116a.provider_intent t where t.subject=seller and t.operation=op and t.item=o.id::text and t.confirmed_at is not null)
  order by r.shipped_at limit 10;
 end if;
end $function$;
CREATE OR REPLACE FUNCTION public.nexus_outbound(p_job uuid, p_subject text, p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '12s'
 SET lock_timeout TO '2s'
AS $function$
declare op text; actor uuid; x jsonb; rec marketplace116a.provider_intent%rowtype; k text:=p_data->>'key';
begin
 select j.operation,c.authorizer into op,actor from marketplace116a.jobs j
 join marketplace116.automation a using(operation) join marketplace116a.capabilities c using(operation)
 join public.admin_members m on m.user_id=c.authorizer
 join marketplace116.connection s on s.env='production' and s.subject=p_subject and s.expires_at>clock_timestamp()
 where j.id=p_job and j.operation in ('Listing stock','Dispatch') and j.status='running' and j.lease_until>clock_timestamp()+interval '10 seconds' and a.enabled
 and c.evidence='NEXUS verified seller scope '||md5(p_subject) for update of j for share of a,c,m,s;
 if op is null or not marketplace116a.privacy_scope_ready() or
 not exists(select from marketplace116.automation where operation='Order import' and enabled and failures=0 and last_success>now()-interval '20 minutes')
 then raise exception 'Active verified job required' using errcode='42501';end if;
 if p_action='read' then
  return (select coalesce(jsonb_agg(v||jsonb_build_object('pending',t.id,'attemptQuantity',t.quantity,'priorRevision',t.revision)),'[]')
   from marketplace116a.outbound_rows(op,p_subject) v left join marketplace116a.provider_intent t on t.operation=op and t.subject=p_subject and t.item=v->>'key' and t.confirmed_at is null);
 end if;
 if p_action='report' then
  insert into marketplace116.activity(actor,env,action,data) values(actor,'production','nexus-outbound',jsonb_build_object('operation',op,'job',p_job,'readings',case when op='Listing stock' and octet_length((p_data->'readings')::text)<14000 then p_data->'readings' end,
  'observed',case when op='Listing stock' and octet_length((p_data->'observed')::text)<2200 then p_data->'observed' end,'examined',(p_data->>'examined')::int,'confirmed',(p_data->>'confirmed')::int,'held',(p_data->>'held')::int,'aligned',coalesce((p_data->>'aligned')::int,0),'reasons',coalesce((select jsonb_object_agg(key,value) from jsonb_each(coalesce(p_data->'reasons','{}')) where (key ~ '^ack-[0-9]{1,9}$' or key in ('xml','ack','item','listing','seller','marketplace','inactive','variation','sku','quantity','transport','pending','zero','unimported','changed','claim','readback','batch')) and jsonb_typeof(value)='number'),'{}'::jsonb)));
  return 'true';
 end if;
 if p_action='attempt' then
  if op='Listing stock' then
   perform 1 from public.inventory where component_id=p_data->>'target' or component_id in (select b.component_id from public.assembly_bom b where b.assembly_id=p_data->>'target') order by component_id for share;
  else
   perform 1 from public.orders where id=k::uuid for share;
   perform 1 from quartermaster79.packing where order_id=k::uuid for share;
  end if;
  select v into x from marketplace116a.outbound_rows(op,p_subject) v where v->>'key'=k;
  if x is null or x->>'revision' is distinct from p_data->>'revision' or (op='Listing stock' and (x->>'target' is distinct from p_data->>'target' or x->>'quantity' is distinct from p_data->>'quantity' or (x->>'quantity')::int<1)) then return null;end if;
  insert into marketplace116a.provider_intent(job,operation,subject,item,revision,quantity)
   values(p_job,op,p_subject,k,x->>'revision',(x->>'quantity')::int) on conflict do nothing returning * into rec;
  return to_jsonb(rec.id);
 elsif p_action='confirm' then
  update marketplace116a.provider_intent set confirmed_at=clock_timestamp(),receipt=p_data->>'receipt'
  where id=(p_data->>'id')::uuid and subject=p_subject and operation=op and item=k and confirmed_at is null
   and ((op='Listing stock' and quantity::text=p_data->>'receipt') or
   (op='Dispatch' and revision=p_data->>'revision' and p_data->>'receipt' ~ '^[a-zA-Z0-9_.!:-]{1,120}$'))
  returning * into rec;
  return to_jsonb(rec.id is not null);
 end if;
 raise exception 'Unsupported action';
end $function$;
create or replace function marketplace116a.wake_stock_after_import() returns trigger language plpgsql set search_path='' as $wake$
begin
 if new.action in ('autonomy-order-import','manual-commercial-order-import') and new.env='production'
  and (new.action='manual-commercial-order-import' or new.data->>'state'='imported') then
  update marketplace116.automation set next_due=least(next_due,clock_timestamp()) where operation='Listing stock' and enabled and failures=0 and next_due>clock_timestamp()
    and not exists(select from marketplace116a.jobs where operation='Listing stock' and status='running');
 end if;
 return new;
end $wake$;
revoke all on function marketplace116a.wake_stock_after_import() from public,anon,authenticated;
create trigger nexus_wake_stock after insert on marketplace116.activity for each row execute function marketplace116a.wake_stock_after_import();
create or replace function public.nexus_bundle_components() returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 perform coronation122b.admin_actor();
 return (select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'sku',c.sku,'name',c.name,'price',c.sale_price,
 'available',case when j->>'reservationIntegrity'='consistent' and j->>'balanceDelta'='0' then (j->>'available')::bigint end,
 'unitMicro',case when j->>'coverage'='full' then j->'unitMicro' end,
 'offers',(select jsonb_agg(jsonb_build_object('listing',m.listing,'sku',m.sku,'units',m.units)) from marketplace116.catalogue m where m.target=c.id))
 order by c.name),'[]') from public.components c cross join lateral (select ironclad69.nexus_stock(c.id) j offset 0) k where c.active);
end $fn$;
revoke all on function public.nexus_bundle_components() from public,anon;
grant execute on function public.nexus_bundle_components() to authenticated;
