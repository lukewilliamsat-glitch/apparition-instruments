begin;
set local lock_timeout='3s';
create schema marketplace116a;
revoke all on schema marketplace116a from public,anon,authenticated,service_role;
alter table marketplace116.automation add column revision integer not null default 1,
 add column last_success timestamptz, add column last_error text, add column next_due timestamptz,
 add column failures integer not null default 0;
-- Authorization is separate from operator preferences. No capability is granted by this migration.
create table marketplace116a.capabilities(
 operation text primary key references marketplace116.automation(operation), authorizer uuid not null,
 provider_verified_at timestamptz not null, evidence text not null
);
create table marketplace116a.jobs(
 id uuid primary key default gen_random_uuid(),operation text not null references marketplace116.automation(operation),
 due_at timestamptz not null, lease_until timestamptz not null, started_at timestamptz,
 finished_at timestamptz, status text not null check(status in ('queued','running','succeeded','retry','cancelled')),
 code text, unique(operation,due_at)
);
create unique index marketplace116a_active_job on marketplace116a.jobs(operation) where status in ('queued','running');
create table marketplace116a.issues(
 env text not null,subject text not null,issue_key text not null,ref text,kind text not null,detail text not null,
 seen_at timestamptz not null default now(),first_seen timestamptz not null default now(),
 closed_at timestamptz,closed_by uuid,resolution text,primary key(env,subject,issue_key)
);
create table marketplace116a.variations(
 env text not null,subject text not null,listing text not null,variation_id text not null,sku text not null,
 seen_at timestamptz not null default now(),primary key(env,subject,listing,variation_id)
);
alter table marketplace116.mapping add column variation_id text;
create table marketplace116a.mapping_history(
 event_id bigint generated always as identity primary key, env text not null, actor uuid not null,
 at timestamptz not null default now(), prior jsonb, corrected jsonb not null
);
do $$ declare rel record; begin
 for rel in select tablename from pg_tables where schemaname='marketplace116a' loop
  execute format('alter table marketplace116a.%I enable row level security',rel.tablename);
 end loop;
end $$;
revoke all on all tables in schema marketplace116a from public,anon,authenticated,service_role;

create table marketplace116a.buyer_links(
 order_id uuid not null references public.orders(id), identity_key text not null check(identity_key~'^[0-9a-f]{64}$'),
 primary key(order_id,identity_key)
);
create table marketplace116a.privacy_events(
 event_hash text primary key check(event_hash~'^[0-9a-f]{64}$'), arrived_at timestamptz not null default now(),
 identity_keys text[] not null, matched_orders uuid[] not null, outcome text
);
alter table marketplace116a.buyer_links enable row level security;
alter table marketplace116a.privacy_events enable row level security;
revoke all on marketplace116a.buyer_links,marketplace116a.privacy_events from public,anon,authenticated,service_role;

create function public.marketplace116a_privacy_event(p_event text,p_identifiers text[]) returns boolean
language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
begin
 if p_event!~'^[0-9a-f]{64}$' or cardinality(p_identifiers) not between 1 and 2
   or exists(select 1 from unnest(p_identifiers) x where x is null or x!~'^[0-9a-f]{64}$') then raise exception 'Invalid notification';end if;
 insert into marketplace116a.privacy_events(event_hash,identity_keys,matched_orders)
 values(p_event,p_identifiers,coalesce((select array_agg(distinct order_id) from marketplace116a.buyer_links where identity_key=any(p_identifiers)),'{}'))
 on conflict(event_hash) do nothing;
 return found;
end $$;
revoke all on function public.marketplace116a_privacy_event(text,text[]) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116a_privacy_event(text,text[]) to service_role;

create table marketplace116a.alpha_context(
 transaction_id xid8 primary key, actor uuid not null, external_ref text not null, request_id uuid not null
);
alter table marketplace116a.alpha_context enable row level security;
revoke all on marketplace116a.alpha_context from public,anon,authenticated,service_role;
create function marketplace116a.alpha_allowed(p_component text,p_channel text,p_ref text,p_actor uuid,p_request uuid)
returns boolean language sql stable set search_path='' as $$
 select p_component='AI-Pot-SS-AlphaMini-A500K' and p_channel='EBAY' and exists(
  select 1 from marketplace116a.alpha_context where transaction_id=pg_current_xact_id_if_assigned()
   and actor=p_actor and lower(external_ref)=lower(p_ref) and request_id=p_request)
$$;
do $patch$
declare src text; marker text:='where id=product_id and active and individually for share;';
begin
 src:=pg_get_functiondef('public.create_external_order(jsonb)'::regprocedure);
 if (length(src)-length(replace(src,marker,'')))/length(marker)<>1 then
   raise exception 'Unexpected external order writer baseline';end if;
 execute replace(src,marker,$$where id=product_id and active and (individually or
   marketplace116a.alpha_allowed(product_id,channel,external_ref,actor,request_uuid)) for share;$$);
end $patch$;
create function marketplace116a.import_reviewed(p_actor uuid,p_env text,p_data jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare mini constant text:='AI-Pot-SS-AlphaMini-A500K'; item_qty bigint; evidence_qty bigint; outcome jsonb; request jsonb:=p_data->'order';
begin
 select coalesce(sum((x->>'quantity')::bigint),0) into item_qty from jsonb_array_elements(request->'items') x where x->>'productId'=mini;
 if item_qty>0 then
  select coalesce(sum((x->>'qty')::bigint),0) into evidence_qty from jsonb_array_elements(p_data->'evidence') x
   where x->>'listing'='128091459184' and upper(x->>'sku')='AI-POT-ALPHA-A500K-MINI-S01' and x#>>'{mapping,id}'=mini;
  if evidence_qty<>item_qty or request->>'channel'<>'EBAY' then
    raise exception 'Verified Alpha mini marketplace listing evidence is required';end if;
  insert into marketplace116a.alpha_context(transaction_id,actor,external_ref,request_id)
   values(pg_current_xact_id(),p_actor,request->>'externalReference',(request->>'requestId')::uuid);
 end if;
 outcome:=public.marketplace116_server(p_actor,p_env,'import',p_data);
 if outcome->>'duplicate'='false' and jsonb_typeof(p_data->'buyerKeys')='array' and jsonb_array_length(p_data->'buyerKeys')<=2 then
  insert into marketplace116a.buyer_links(order_id,identity_key) select (outcome->>'id')::uuid,x.value
   from jsonb_array_elements_text(p_data->'buyerKeys') x where x.value~'^[0-9a-f]{64}$' on conflict do nothing;
 end if;
 if item_qty>0 then delete from marketplace116a.alpha_context where transaction_id=pg_current_xact_id();end if;
 return outcome;
end $$;
update marketplace116.catalogue set issue=null
 where listing='128091459184' and sku='AI-POT-ALPHA-A500K-MINI-S01' and target='AI-Pot-SS-AlphaMini-A500K';
revoke all on function marketplace116a.alpha_allowed(text,text,text,uuid,uuid),marketplace116a.import_reviewed(uuid,text,jsonb)
 from public,anon,authenticated,service_role;

create function public.marketplace116a_admin(p_actor uuid,p_env text,p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
declare seller marketplace116.connection%rowtype; r jsonb; old_row marketplace116.mapping%rowtype; saved marketplace116.mapping%rowtype;
 op text; subject_key text; listing_key text; offered_sku text; variant text; target_key text; target_kind text; query_text text;
 starts date; ends date; page integer; rows_count integer; selected text; pref marketplace116.automation%rowtype; issue jsonb;
begin
 if p_env not in ('production','sandbox') or not exists(select 1 from public.admin_members where user_id=p_actor)
  or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>120000 then
  raise exception 'Admin access required' using errcode='42501';end if;
 select * into seller from marketplace116.connection where env=p_env;
 subject_key:=coalesce(seller.subject,'unconnected');
 case p_action
 when 'overview' then
  return jsonb_build_object(
   'automation',(select jsonb_agg(to_jsonb(a)||jsonb_build_object('canEnable',
     p_env='production' and seller.expires_at>now() and c.operation is not null and a.operation in ('Order retrieval','Financial retrieval'))
     order by a.operation) from marketplace116.automation a left join marketplace116a.capabilities c using(operation)),
   'issues',(select coalesce(jsonb_agg(to_jsonb(x)-'subject'-'env'),'[]') from(
    select * from marketplace116a.issues where env=p_env and subject=subject_key and closed_at is null order by seen_at desc limit 100)x),
   'privacyPending',(select count(*) from marketplace116a.privacy_events where p_env='production' and outcome is null),
   'issueCount',(select count(*) from marketplace116a.issues where env=p_env and subject=subject_key and closed_at is null),
   'mappingNames',(select jsonb_object_agg(t.id,to_jsonb(t)) from(
    select c.id,c.name,c.sku,c.category from public.components c where c.id in(select target from marketplace116.catalogue
      union select target from marketplace116.mapping where env=p_env and subject=subject_key and kind='component')
    union all select a.id,a.name,a.sku,a.kind from public.assemblies a where a.id in
      (select target from marketplace116.mapping where env=p_env and subject=subject_key and kind='assembly')) t));
 when 'settings' then
  if p_env<>'production' then raise exception 'Production settings are read-only in the sandbox view' using errcode='42501';end if;
  op:=p_data->>'operation';
  if jsonb_typeof(p_data->'enabled') is distinct from 'boolean'
    or (p_data->>'minutes')::int not in (5,10,15,30,60) then raise exception 'Choose a supported interval';end if;
  if (p_data->>'enabled')::boolean and (p_env<>'production' or seller.expires_at is null or seller.expires_at<=now()
     or op not in ('Order retrieval','Financial retrieval')
     or not exists(select 1 from marketplace116a.capabilities c where c.operation=op)) then
     raise exception 'Verified provider capability and separate activation are required' using errcode='42501';
  end if;
  update marketplace116.automation a set enabled=(p_data->>'enabled')::boolean,minutes=(p_data->>'minutes')::int,
    revision=a.revision+1,next_due=case when (p_data->>'enabled')::boolean then now()+make_interval(mins=>(p_data->>'minutes')::int) end
  where a.operation=op and a.revision=(p_data->>'revision')::int returning * into pref;
  if not found then raise exception 'Setting changed. Refresh before saving.' using errcode='40001';end if;
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'automation-setting',
     jsonb_build_object('operation',op,'interval',pref.minutes,'enabled',pref.enabled,'revision',pref.revision));
  return to_jsonb(pref);
 when 'products' then
  query_text:=lower(left(btrim(coalesce(p_data->>'q','')),80));
  target_kind:=coalesce(p_data->>'kind','component');
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.name,x.id),'[]') from(
   select * from (
    select c.id,c.name,c.sku,c.category,c.individually as eligible from public.components c
     where target_kind='component' and c.active
    union all select a.id,a.name,a.sku,a.kind,true from public.assemblies a
     where target_kind='assembly' and a.active and a.kind<>'wiring-kit'
   ) y where query_text='' or strpos(lower(concat_ws(' ',y.name,y.sku,y.category)),query_text)>0
   order by y.name,y.id limit 30) x);
 when 'mapping' then
  listing_key:=coalesce(p_data->>'listing','');offered_sku:=lower(btrim(coalesce(p_data->>'sku','')));
  target_key:=p_data->>'target';target_kind:=p_data->>'kind';variant:=nullif(btrim(coalesce(p_data->>'variationId','')),'');
  if seller.subject is null or listing_key !~ '^[0-9]{6,20}$' or length(offered_sku)>100
   or jsonb_typeof(p_data->'active') is distinct from 'boolean' then raise exception 'A verified seller and listing are required';end if;
  if variant is not null and not exists(select 1 from marketplace116a.variations v where v.env=p_env
    and v.subject=subject_key and v.listing=listing_key and v.variation_id=variant and lower(v.sku)=offered_sku) then
    raise exception 'Retrieve genuine provider evidence for this variation first';end if;
  if exists(select 1 from marketplace116.catalogue c where c.listing=listing_key and (c.units>1 or c.issue is not null or c.target='AI-Pot-SS-AlphaMini-A500K')
    and (offered_sku='' or lower(c.sku)=offered_sku)) then raise exception 'This offer requires its existing controlled allocation route';end if;
  if not ((target_kind='component' and exists(select 1 from public.components where id=target_key and active and individually))
    or (target_kind='assembly' and exists(select 1 from public.assemblies where id=target_key and active and kind<>'wiring-kit'))) then
   raise exception 'Choose an eligible active product';end if;
  perform pg_advisory_xact_lock(hashtextextended('marketplace116a-map:'||p_env||':'||subject_key||':'||listing_key||':'||offered_sku,0));
  select * into old_row from marketplace116.mapping where env=p_env and subject=subject_key and listing=listing_key and sku=offered_sku;
  if coalesce(old_row.revision,0)<>(p_data->>'revision')::int then raise exception 'Mapping changed; reload before saving' using errcode='40001';end if;
  if old_row.revision is not null and old_row.variation_id is not null and variant is distinct from old_row.variation_id then
   raise exception 'Retain the verified variation identity. A different offer requires a separate mapping.';
  end if;
  if exists(select 1 from marketplace116.catalogue c where c.listing=listing_key and (offered_sku='' or lower(c.sku)=offered_sku or lower(c.alias)=offered_sku)
    and c.target<>target_key) then raise exception 'Historical catalogue mapping requires explicit evidence review';end if;
  insert into marketplace116.mapping(env,subject,listing,sku,kind,target,active,variation_id)
    values(p_env,subject_key,listing_key,offered_sku,target_kind,target_key,(p_data->>'active')::boolean,variant)
  on conflict(env,subject,listing,sku) do update set kind=excluded.kind,target=excluded.target,active=excluded.active,
     revision=marketplace116.mapping.revision+1,variation_id=excluded.variation_id returning * into saved;
  insert into marketplace116a.mapping_history(env,actor,prior,corrected)
   values(p_env,p_actor,case when old_row.revision is not null then to_jsonb(old_row)-'subject' end,to_jsonb(saved)-'subject');
  return to_jsonb(saved)-'subject';
 when 'variations' then
  if seller.subject is null or jsonb_typeof(p_data->'rows') is distinct from 'array' or jsonb_array_length(p_data->'rows')>300 then
   raise exception 'Genuine seller and bounded variation evidence required';end if;
  insert into marketplace116a.variations(env,subject,listing,variation_id,sku)
  select distinct on (x->>'listing',x->>'variationId') p_env,subject_key,x->>'listing',x->>'variationId',left(x->>'sku',100)
   from jsonb_array_elements(p_data->'rows') x
   where x->>'listing'~'^[0-9]{6,20}$' and x->>'variationId'~'^[A-Za-z0-9!_-]{1,100}$' and x->>'sku' is not null
   order by x->>'listing',x->>'variationId',x->>'sku'
   on conflict(env,subject,listing,variation_id) do update set seen_at=now()
    where marketplace116a.variations.sku=excluded.sku;
  return 'true';
 when 'locals' then
  if p_env<>'production' then return '{"rows":[],"total":0,"next":null}';end if;
  query_text:=lower(btrim(left(coalesce(p_data->>'q',''),100)));
  starts:=nullif(p_data->>'from','')::date;ends:=nullif(p_data->>'through','')::date;
  page:=greatest(0,least(9999,coalesce((p_data->>'offset')::int,0)));
  selected:=coalesce(p_data->>'status','all');
  with scoped as materialized (
   select o.id,o.reference,o.external_reference,o.order_date,o.payment_status,o.status,o.total_pence,o.subtotal_pence,o.delivery_pence,o.refunded_pence,
    case when nullif(o.external_reference,'') is null then 'missing'
      when exists(select 1 from marketplace116a.issues e where e.env=p_env and e.subject=subject_key and e.ref=o.external_reference and e.closed_at is null)
        then 'attention'
      when exists(select 1 from marketplace116.financial_evidence e where e.env=p_env and e.subject=subject_key and e.source->>'ref'=o.external_reference)
        then 'evidence'
      else 'unchecked' end reconciliation
   from public.orders o where o.sales_channel='EBAY'
    and (p_data->'ids' is null or o.id::text in (select value from jsonb_array_elements_text(p_data->'ids')))
    and (query_text='' or strpos(lower(concat_ws(' ',o.reference,o.external_reference)),query_text)>0)
    and (starts is null or o.order_date>=starts) and (ends is null or o.order_date<=ends)
  ), chosen as materialized (select * from scoped where selected='all' or reconciliation=selected),
  counted as(select count(*) as total from chosen), slice as(select * from chosen order by order_date desc nulls last,id limit 60 offset page)
  select jsonb_build_object('total',counted.total,'next',case when counted.total>page+60 then page+60 end,
    'rows',(select coalesce(jsonb_agg(to_jsonb(slice) order by order_date desc nulls last,id),'[]') from slice))
   into r from counted;
  return r;
 when 'import' then
  if p_env<>'production' or seller.subject is null or seller.expires_at<=now()
   or seller.subject is distinct from p_data->>'subject' then
    raise exception 'Verified production seller required' using errcode='42501';end if;
  return marketplace116a.import_reviewed(p_actor,p_env,p_data);
 when 'issueUpsert' then
  if jsonb_typeof(p_data->'rows') is distinct from 'array' or jsonb_array_length(p_data->'rows')>300 then raise exception 'Invalid review batch';end if;
  insert into marketplace116a.issues(env,subject,issue_key,ref,kind,detail)
   select distinct on(x->>'key') p_env,subject_key,left(x->>'key',180),left(x->>'ref',100),left(x->>'kind',40),left(x->>'detail',240)
   from jsonb_array_elements(p_data->'rows') x where length(x->>'key') between 1 and 180 order by x->>'key'
   on conflict(env,subject,issue_key) do update set seen_at=now(),detail=excluded.detail,
    closed_at=case when marketplace116a.issues.resolution='Resolved by provider recheck' then null else marketplace116a.issues.closed_at end;
  return 'true';
 when 'issueResolve' then
  update marketplace116a.issues set closed_at=now(),closed_by=p_actor,resolution='Resolved by provider recheck'
   where env=p_env and subject=subject_key and (issue_key=p_data->>'key' or issue_key in
     (select value from jsonb_array_elements_text(coalesce(p_data->'keys','[]'::jsonb)))) and closed_at is null;
  return to_jsonb(found);
 when 'dismiss' then
  update marketplace116a.issues set closed_at=now(),closed_by=p_actor,resolution=ironclad69.clean(p_data->>'reason',5,240)
   where env=p_env and subject=subject_key and issue_key=p_data->>'key' and closed_at is null;
  return to_jsonb(found);
 else raise exception 'Unsupported operator action';
 end case;
end $$;

create function marketplace116a.claim_due(clock_at timestamptz) returns uuid
language plpgsql set search_path='' as $$
declare found_job uuid; due marketplace116.automation%rowtype; stale record;
begin
 if not pg_try_advisory_xact_lock(hashtextextended('marketplace116a-schedule',0)) then return null;end if;
 for stale in update marketplace116a.jobs j set status='retry',finished_at=clock_at,code='Lease expired'
   where j.status in ('queued','running') and j.lease_until<=clock_at returning j.operation loop
  update marketplace116.automation a set last_error='Work lease expired',failures=a.failures+1,
   next_due=case when a.enabled then clock_at+make_interval(mins=>least(60,5*(1<<least(4,a.failures)))) end
   where a.operation=stale.operation;
 end loop;
 select a.* into due from marketplace116.automation a
  join marketplace116a.capabilities c using(operation)
  where a.enabled and a.operation in ('Order retrieval','Financial retrieval') and a.next_due<=clock_at
   and exists(select 1 from marketplace116.connection where env='production' and expires_at>clock_at)
   and exists(select 1 from public.admin_members where user_id=c.authorizer)
   and not exists(select 1 from marketplace116a.jobs j where j.operation=a.operation and j.status in ('queued','running'))
  order by a.next_due,a.operation limit 1 for update of a skip locked;
 if not found then return null;end if;
 insert into marketplace116a.jobs(operation,due_at,lease_until,status)
 values(due.operation,due.next_due,clock_at+interval '3 minutes','queued') on conflict do nothing returning id into found_job;
 return found_job;
end $$;

create function marketplace116a.tick() returns void
language plpgsql security definer set search_path='' as $$
declare key text; job uuid;
begin
 select decrypted_secret into key from vault.decrypted_secrets where name='marketplace116a_scheduler_key';
 if key is null or length(key)<32 then return;end if;
 job:=marketplace116a.claim_due(clock_timestamp());
 if job is not null then
  perform net.http_post(url:='https://acdxpxvksvdwfajntzfx.supabase.co/functions/v1/marketplace116a-jobs',
   headers:=jsonb_build_object('x-marketplace-scheduler',key,'Content-Type','application/json'),body:=jsonb_build_object('job',job),
   timeout_milliseconds:=120000);
 end if;
end $$;

create function public.marketplace116a_job(p_job uuid,p_action text,p_code text default null) returns jsonb
language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
declare j marketplace116a.jobs%rowtype; pref marketplace116.automation%rowtype; approver uuid; success boolean;
begin
 select * into j from marketplace116a.jobs where id=p_job for update;
 if not found then return null;end if;
 select * into pref from marketplace116.automation where operation=j.operation for update;
 if p_action='begin' then
  if j.status<>'queued' or j.lease_until<now() then return null;end if;
  select c.authorizer into approver from marketplace116a.capabilities c join public.admin_members a on a.user_id=c.authorizer where c.operation=j.operation;
  if not pref.enabled or approver is null or not exists(select 1 from marketplace116.connection where env='production' and expires_at>now()) then
   update marketplace116a.jobs set status='cancelled',finished_at=now(),code='Eligibility changed' where id=p_job;
   return null;
  end if;
  update marketplace116a.jobs set status='running',started_at=now() where id=p_job;
  return jsonb_build_object('operation',j.operation,'actor',approver);
 elsif p_action='finish' then
  if j.status<>'running' then return null;end if;
  success:=p_code='OK';
  update marketplace116a.jobs set status=case when success then 'succeeded' else 'retry' end,
    finished_at=now(),code=left(p_code,80) where id=p_job;
  update marketplace116.automation set last_success=case when success then now() else last_success end,
    last_error=case when not success then left(p_code,80) end,failures=case when success then 0 else failures+1 end,
    next_due=case when enabled then now()+make_interval(mins=>case when success then minutes else greatest(minutes,least(60,5*(1<<least(4,failures)))) end) end
   where operation=j.operation;
  return 'true';
 end if;
 raise exception 'Unsupported job action';
end $$;
revoke all on function public.marketplace116a_admin(uuid,text,text,jsonb),public.marketplace116a_job(uuid,text,text),
 marketplace116a.claim_due(timestamptz),marketplace116a.tick() from public,anon,authenticated,service_role;
grant execute on function public.marketplace116a_admin(uuid,text,text,jsonb),public.marketplace116a_job(uuid,text,text) to service_role;

-- The protected tick is dormant until its dedicated secret, verified capability and enable setting all exist.
do $$ begin
 if exists(select 1 from pg_extension where extname='pg_cron') and exists(select 1 from pg_extension where extname='pg_net') then
  perform cron.schedule('marketplace116a-due','* * * * *','select marketplace116a.tick()');
 end if;
end $$;
commit;
