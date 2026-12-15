-- Extend the two tested scheduler/settings definitions only. No capability grants or activation.
set local lock_timeout='2s';set local statement_timeout='25s';
do $gate$ begin
 if (select count(*) from supabase_migrations.schema_migrations)<>103 or (select md5(string_agg(version||':'||coalesce(name,''),',' order by version)) from supabase_migrations.schema_migrations) is distinct from '45e0c65dbebca3f05e9eb78be41a0e3a' then raise exception 'Migration drift';end if;
 if md5(pg_get_functiondef('marketplace116a.claim_due(timestamptz)'::regprocedure))<>'da7c026226fefe3d8accaf63f9e9bc3f' or md5(pg_get_functiondef('public.marketplace116a_admin(uuid,text,text,jsonb)'::regprocedure))<>'d89acc0ab79ef200d9f43b63494ccbc4' or to_regprocedure('public.marketplace116a_autonomy_import(uuid,text,timestamptz,timestamptz,jsonb,jsonb,jsonb)') is null then raise exception 'Dependency drift';end if;
end $gate$;
lock table public.orders,public.order_financial_records,public.inventory,marketplace116.automation,marketplace116a.jobs,marketplace116a.capabilities,marketplace116.activity,marketplace116.financial_evidence in share mode;
do $guard$ begin
 if exists(select from marketplace116.automation where operation not in ('Order retrieval','Financial retrieval') and enabled) or exists(select from marketplace116a.capabilities where operation='Order import') or exists(select from marketplace116a.jobs where status in ('queued','running')) then raise exception 'Unexpected commercial activation or active job';end if;
end $guard$;
create temporary table autonomy_scheduler_before(name text primary key,hash text) on commit drop;
do $capture$ declare t text;h text;begin
 for t in select name from (values ('public.orders'),('public.order_financial_records'),('public.inventory'),('marketplace116.automation'),('marketplace116a.jobs'),('marketplace116a.capabilities'),('marketplace116.activity'),('marketplace116.financial_evidence')) v(name) loop
 execute format('select md5(coalesce(string_agg(to_jsonb(x)::text,'','' order by to_jsonb(x)::text),'''')) from %s x',t::regclass) into h;
 insert into pg_temp.autonomy_scheduler_before values(t,h);
 end loop;
end $capture$;
create temporary table autonomy_scheduler_acl on commit drop as select oid,proacl::text acl,proowner,prosecdef from pg_proc where oid in ('marketplace116a.claim_due(timestamptz)'::regprocedure,'public.marketplace116a_admin(uuid,text,text,jsonb)'::regprocedure);
-- Extend tested financial reconciliation and import routes; capabilities and settings remain independent.
CREATE OR REPLACE FUNCTION public.marketplace116a_admin(p_actor uuid, p_env text, p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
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
     p_env='production' and seller.expires_at>now() and c.operation is not null and a.operation in ('Order retrieval','Financial retrieval','Financial reconciliation','Order import'))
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
     or op not in ('Order retrieval','Financial retrieval','Financial reconciliation','Order import')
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
      when exists(select 1 from marketplace116.financial_evidence e where e.env=p_env and e.subject=subject_key and e.source->>'ref'=o.external_reference
          and (e.attribution_state='conflict' or (marketplace116.d4_is_ad(e.source) and e.attribution_state<>'verified'))) then 'attention'
      when exists(select 1 from public.order_financial_records f where f.order_id=o.id
          and marketplace116.d4c_ad_preview(o.id,f.document)->>'status'='review') then 'attention'
      when exists(select 1 from marketplace116.financial_evidence e where e.env=p_env and e.subject=subject_key and e.source->>'ref'=o.external_reference
          and e.attribution_state<>'conflict' and (not marketplace116.d4_is_ad(e.source) or e.attribution_state='verified'))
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
end $function$;

CREATE OR REPLACE FUNCTION marketplace116a.claim_due(clock_at timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
  where a.enabled and a.operation in ('Order retrieval','Financial retrieval','Financial reconciliation','Order import') and a.next_due<=clock_at
   and exists(select 1 from marketplace116.connection where env='production' and expires_at>clock_at)
   and exists(select 1 from public.admin_members where user_id=c.authorizer)
   and not exists(select 1 from marketplace116a.jobs j where j.operation=a.operation and j.status in ('queued','running'))
  order by a.next_due,a.operation limit 1 for update of a skip locked;
 if not found then return null;end if;
 insert into marketplace116a.jobs(operation,due_at,lease_until,status)
 values(due.operation,due.next_due,clock_at+interval '3 minutes','queued') on conflict do nothing returning id into found_job;
 return found_job;
end $function$;

do $verify$ declare b record;h text;begin
 for b in select * from pg_temp.autonomy_scheduler_before loop
 execute format('select md5(coalesce(string_agg(to_jsonb(x)::text,'','' order by to_jsonb(x)::text),'''')) from %s x',b.name::regclass) into h;
 if h is distinct from b.hash then raise exception 'Existing rows changed: %',b.name;end if;
 end loop;
 if (select count(*) from pg_temp.autonomy_scheduler_acl)<>2 or exists(select from pg_temp.autonomy_scheduler_acl a left join pg_proc p using(oid) where p.oid is null or a.acl is distinct from p.proacl::text or a.proowner is distinct from p.proowner or a.prosecdef is distinct from p.prosecdef) then raise exception 'Scheduler ACL drift';end if;
 if position('''Order retrieval'',''Financial retrieval'',''Financial reconciliation'',''Order import''' in pg_get_functiondef('marketplace116a.claim_due(timestamptz)'::regprocedure))=0 or position('''Order retrieval'',''Financial retrieval'',''Financial reconciliation'',''Order import''' in pg_get_functiondef('public.marketplace116a_admin(uuid,text,text,jsonb)'::regprocedure))=0 then raise exception 'Tested allowlist absent';end if;
end $verify$;
