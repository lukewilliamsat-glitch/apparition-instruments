do $preflight$
begin
 if exists(select from marketplace116.automation where operation in ('Order import','Financial reconciliation') and enabled) or exists(select from marketplace116a.jobs where operation in ('Order import','Financial reconciliation') and status in ('queued','running')) then raise exception 'Writers must remain off for publication';end if;
 if (select md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='marketplace116a' and p.proname='autonomy_fee_plan') is distinct from '58fb6f29826520573298bbaf6e5b1aa5' then raise exception 'Source changed: autonomy_fee_plan';end if;
 if (select md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='marketplace116a' and p.proname='autonomy_finance_document_plan') is distinct from 'b222a5a6ec44450d051913bb66ec2545' then raise exception 'Source changed: autonomy_finance_document_plan';end if;
 if (select md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='marketplace116a_activate_local') is distinct from '402ac0527f507c8efcafebe12a31e207' then raise exception 'Source changed: marketplace116a_activate_local';end if;
 if (select md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='marketplace116a_admin') is distinct from '722e355ba2f2b077f133a51803789a55' then raise exception 'Source changed: marketplace116a_admin';end if;
 if (select md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='marketplace116a_autonomy_finance') is distinct from '457450bf38834c1fed3bff0333ba465c' then raise exception 'Source changed: marketplace116a_autonomy_finance';end if;
 if (select md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='marketplace116a_autonomy_import') is distinct from 'a7ff03c8a879bfd631b3bcc546c2d173' then raise exception 'Source changed: marketplace116a_autonomy_import';end if;
 if (select md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='marketplace116a_job') is distinct from '71cd30c92dfe33bb79ad22f08ac8e96e' then raise exception 'Source changed: marketplace116a_job';end if;
 if (select md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='marketplace116b_privacy_operator') is distinct from '6e834234eaab2da4d1886333d844ee7e' then raise exception 'Source changed: marketplace116b_privacy_operator';end if;
end $preflight$;
-- Scoped matching for automation only. No case is closed or erased.
create function marketplace116a.privacy_scope_ready() returns boolean language sql stable set search_path='' as $$
 select not exists(select from marketplace116a.privacy_events e
  where (e.outcome is null or e.outcome='pending_review') and
   (e.outcome is null or e.schema_version is distinct from '1.0' or e.identity_secret is null
    or cardinality(e.identity_keys) is distinct from 3
    or exists(select from unnest(e.identity_keys) k where k is null or k!~'^[0-9a-f]{64}$')
    or (select count(distinct k) from unnest(e.identity_keys) k)<>3))
$$;
create function marketplace116a.privacy_keys_clear(keys text[]) returns boolean language sql stable set search_path='' as $$
 select coalesce(cardinality(keys) between 2 and 3 and (select count(distinct k) from unnest(keys) k)=cardinality(keys)
  and not exists(select from unnest(keys) k where k is null or k!~'^[0-9a-f]{64}$')
  and not exists(select from marketplace116a.privacy_events e where e.identity_keys && keys),false)
$$;
create function marketplace116a.privacy_order_clear(p_order uuid) returns boolean language sql stable set search_path='' as $$
 select marketplace116a.privacy_keys_clear(array(select b.identity_key from marketplace116a.buyer_links b where b.order_id=p_order))
 and not exists(select from marketplace116a.privacy_events e where e.matched_orders @> array[p_order])
$$;
revoke all on function marketplace116a.privacy_scope_ready(),marketplace116a.privacy_keys_clear(text[]),marketplace116a.privacy_order_clear(uuid) from public,anon,authenticated;
create index nexus_privacy_identity_overlap on marketplace116a.privacy_events using gin(identity_keys);
create index nexus_privacy_order_overlap on marketplace116a.privacy_events using gin(matched_orders);
-- Bounded provider refund proof reads for linked and unaffected existing orders.
create function public.marketplace116a_refund_read_scope(p_subject text,p_refs text[]) returns text[] language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(l.ref order by l.ref),'{}'::text[]) from marketplace116.link l
 join marketplace116.connection c on c.env=l.env and c.subject=l.subject and c.expires_at>clock_timestamp()
 join public.orders o on o.id=l.order_id and o.external_reference=l.ref and o.sales_channel='EBAY'
 where l.env='production' and l.subject=p_subject and cardinality(p_refs) between 1 and 10
 and l.ref=any(p_refs) and (select marketplace116a.privacy_scope_ready()) and marketplace116a.privacy_order_clear(o.id)
 and not exists(select from marketplace116a.order_archive a where a.order_id=o.id)
 and not exists(select from watchtower_b.test_orders a where a.order_id=o.id)
$$;
revoke all on function public.marketplace116a_refund_read_scope(text,text[]) from public,anon,authenticated;
grant execute on function public.marketplace116a_refund_read_scope(text,text[]) to service_role;

CREATE OR REPLACE FUNCTION public.marketplace116a_activate_local(p_actor uuid, p_subject text, p_operation text, p_revision integer, p_minutes integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET lock_timeout TO '2s'
 SET statement_timeout TO '10s'
AS $function$
declare retrieval text; seller marketplace116.connection%rowtype; pref marketplace116.automation%rowtype; proof marketplace116a.jobs%rowtype; receipt jsonb; last_consent timestamptz;
begin
 if p_operation not in ('Order import','Financial reconciliation') or p_operation is null or p_actor is null or p_minutes not in (5,10,15,30,60) or p_minutes is null or p_revision is null then raise exception 'Supported local operation and revision required' using errcode='22023';end if;
 retrieval:=case p_operation when 'Order import' then 'Order retrieval' else 'Financial retrieval' end;
 perform 1 from public.admin_members a where a.user_id=p_actor for share;
 if not found then raise exception 'Current Admin required' using errcode='42501';end if;
 select * into seller from marketplace116.connection c where c.env='production' and c.expires_at>clock_timestamp() for share;
 if not found or seller.subject is distinct from p_subject then raise exception 'Current seller consent required' using errcode='42501';end if;
 lock table marketplace116a.privacy_events in share mode;
 if not marketplace116a.privacy_scope_ready() then raise exception 'Incomplete privacy identity coverage' using errcode='42501';end if;
 select * into pref from marketplace116.automation a where a.operation=p_operation for update;
 if not found or pref.revision is distinct from p_revision or pref.enabled then raise exception 'Setting changed; refresh' using errcode='40001';end if;
 -- Reuse the actual successful retrieval receipt, not a fabricated provider proof.
 select max(a.at) into last_consent from marketplace116.activity a where a.env='production' and a.action='seller-consent';
 select j.* into proof from marketplace116a.jobs j
 join marketplace116.automation a on a.operation=j.operation and a.last_success=j.finished_at and a.enabled and a.failures=0
 join marketplace116a.capabilities c on c.operation=j.operation
 join public.admin_members m on m.user_id=c.authorizer
 where j.operation=retrieval and j.status='succeeded' and j.code='OK'
  and last_consent is not null and j.finished_at>=last_consent
  and j.finished_at between clock_timestamp()-interval '2 hours' and clock_timestamp()
  and c.provider_verified_at is not null
 order by j.finished_at desc limit 1;
 if not found then raise exception 'Fresh successful authorised retrieval required' using errcode='42501';end if;
 if exists(select from marketplace116a.jobs j where j.operation=p_operation and j.status in ('queued','running')) then raise exception 'Existing work lease' using errcode='40001';end if;
 -- Existing grants are never silently reassigned; only new scoped grants are minted.
 if exists(select from marketplace116a.capabilities where operation=p_operation) then raise exception 'Capability already exists; use existing settings' using errcode='40001';end if;
 insert into marketplace116a.capabilities(operation,authorizer,provider_verified_at,evidence)
 values(p_operation,p_actor,proof.finished_at,'Authenticated Admin local automation consent; successful '||retrieval||' job '||proof.id::text);
 receipt:=public.marketplace116a_admin(p_actor,'production','settings',jsonb_build_object('operation',p_operation,'enabled',true,'minutes',p_minutes,'revision',p_revision));
 if receipt->>'enabled' is distinct from 'true' or (receipt->>'revision')::integer<>p_revision+1 then raise exception 'Activation receipt unavailable';end if;
 insert into marketplace116.activity(actor,env,action,data) values(p_actor,'production','autonomy-local-authorized',jsonb_build_object('operation',p_operation,'proofJob',proof.id,'providerVerifiedAt',proof.finished_at,'revision',p_revision+1));
 return receipt;
end $function$;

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
   'privacyPending',(select count(*) from marketplace116a.privacy_events where p_env='production' and (outcome is null or outcome='pending_review')),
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
  -- Existing capabilities must not bypass the same privacy hold as new activation.
  if (p_data->>'enabled')::boolean and op in ('Order import','Financial reconciliation') then
   lock table marketplace116a.privacy_events in share mode;
   if not marketplace116a.privacy_scope_ready() then
    raise exception 'Incomplete privacy identity coverage' using errcode='42501';
   end if;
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

CREATE OR REPLACE FUNCTION public.marketplace116a_job(p_job uuid, p_action text, p_code text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare j marketplace116a.jobs%rowtype; pref marketplace116.automation%rowtype; approver uuid; success boolean;
begin
 select * into j from marketplace116a.jobs where id=p_job for update;
 if not found then return null;end if;
 select * into pref from marketplace116.automation where operation=j.operation for update;
 if p_action='begin' then
  if j.status<>'queued' or j.lease_until<now() then return null;end if;
  select c.authorizer into approver from marketplace116a.capabilities c join public.admin_members a on a.user_id=c.authorizer where c.operation=j.operation;
  if j.operation in ('Order import','Financial reconciliation') and pref.enabled and
     not marketplace116a.privacy_scope_ready() then
   perform marketplace116a.autonomy_halt(j.operation,j.id,'privacy');
   update marketplace116a.jobs set status='cancelled',finished_at=now(),code='Privacy review pending' where id=j.id;
   return null;
  end if;
  if not pref.enabled or approver is null or not exists(select 1 from marketplace116.connection where env='production' and expires_at>now()) then
   if j.operation in ('Order import','Financial reconciliation') then
    perform marketplace116a.autonomy_halt(j.operation,j.id,'authority');
   end if;
   update marketplace116a.jobs set status='cancelled',finished_at=now(),code='Eligibility changed' where id=p_job;
   return null;
  end if;
  update marketplace116a.jobs set status='running',started_at=now() where id=p_job;
  return jsonb_build_object('operation',j.operation,'actor',approver);
 elsif p_action='finish' then
  if j.status<>'running' then return null;end if;
  if j.operation in ('Order import','Financial reconciliation') then
   if not pref.enabled then
    p_code:='Writer disabled';
   elsif j.lease_until<=clock_timestamp() then
    perform marketplace116a.autonomy_halt(j.operation,j.id,'lease');p_code:='Expired lease';
   elsif p_code='OK' and j.operation='Financial reconciliation' and not exists(
     select from marketplace116.activity a where a.env='production' and a.action='autonomy-finance-reconciliation'
      and a.data->>'job'=j.id::text and (a.data->>'examined')::int=(a.data->>'deferred')::int+(a.data->>'applied')::int) then
    perform marketplace116a.autonomy_halt(j.operation,j.id,'receipt');p_code:='Missing reconciliation receipt';
   elsif p_code is null or p_code not in ('OK','Provider temporarily unavailable','Provider rate limited') then
    perform marketplace116a.autonomy_halt(j.operation,j.id,'integrity');
   elsif p_code<>'OK' and pref.failures>=2 then
    perform marketplace116a.autonomy_halt(j.operation,j.id,'repeated-failure');
   end if;
   if not exists(select from marketplace116.automation a where a.operation=j.operation and a.enabled) then
    update marketplace116a.jobs set status='cancelled',finished_at=now(),code=left(coalesce(p_code,'Missing outcome'),80) where id=j.id;
    return 'true';
   end if;
  end if;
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
end $function$;

CREATE OR REPLACE FUNCTION public.marketplace116a_autonomy_import(p_job uuid, p_subject text, p_created_at timestamp with time zone, p_observed_at timestamp with time zone, p_proof jsonb, p_catalogue jsonb, p_mappings jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET lock_timeout TO '2s'
 SET statement_timeout TO '20s'
AS $function$
declare j marketplace116a.jobs%rowtype; actor uuid; seller text; ref text; request_id uuid; ticket_id uuid; opened jsonb; result jsonb; catalogue jsonb; mappings jsonb;
begin
 select * into j from marketplace116a.jobs where id=p_job for update;
 if not found or j.operation<>'Order import' or j.status<>'running' or j.lease_until<=clock_timestamp()+interval '20 seconds' then raise exception 'Active import lease required' using errcode='42501';end if;
 perform 1 from marketplace116.automation a where a.operation=j.operation and a.enabled for share;
 if not found then raise exception 'Import disabled' using errcode='42501';end if;
 select c.authorizer into actor from marketplace116a.capabilities c join public.admin_members a on a.user_id=c.authorizer where c.operation=j.operation for share of c,a;
 if actor is null then raise exception 'Current import capability required' using errcode='42501';end if;
 select c.subject into seller from marketplace116.connection c where c.env='production' and c.expires_at>clock_timestamp() for share;
 if seller is null or seller is distinct from p_subject then raise exception 'Verified seller required' using errcode='42501';end if;
 if p_observed_at is null or p_created_at is null or p_observed_at not between clock_timestamp()-interval '2 minutes' and clock_timestamp()+interval '10 seconds' or p_created_at not between p_observed_at-interval '7 days' and p_observed_at then raise exception 'Fresh bounded order observation required' using errcode='22023';end if;
 if jsonb_typeof(p_proof) is distinct from 'object' or octet_length(p_proof::text)>50000 or p_proof->>'mode' is distinct from 'new' or p_proof->>'refund' is distinct from '0' or p_proof->'dispatch' is distinct from '{}'::jsonb or p_proof#>>'{order,channel}' is distinct from 'EBAY' or p_proof#>>'{order,orderDate}' is distinct from ((p_created_at at time zone 'Europe/London')::date)::text or p_proof#>>'{document,feesComplete}' is distinct from 'false' then raise exception 'Only a fresh new unrefunded sale is eligible' using errcode='22023';end if;
 ref:=p_proof#>>'{order,externalReference}';
 if ref is null or ref!~'^[A-Za-z0-9!_-]{1,80}$' then raise exception 'Exact external reference required' using errcode='22023';end if;
 request_id:=md5('autonomy-import:'||p_job::text||':'||ref)::uuid;
 ticket_id:=md5('autonomy-ticket:'||p_job::text||':'||ref)::uuid;
 if p_proof#>>'{order,requestId}' is distinct from request_id::text then raise exception 'Import request identity mismatch' using errcode='22023';end if;
 if jsonb_typeof(p_proof->'keys') is distinct from 'array' or jsonb_array_length(p_proof->'keys')<1 or exists(select from jsonb_array_elements_text(p_proof->'keys') k where k!~'^[a-f0-9]{64}$') then raise exception 'Buyer privacy identity unavailable' using errcode='22023';end if;
 lock table marketplace116.catalogue,marketplace116.mapping in share mode;
 lock table marketplace116a.privacy_events in share row exclusive mode;
 if not marketplace116a.privacy_scope_ready() then raise exception 'Incomplete privacy identity coverage' using errcode='42501';end if;
 if not marketplace116a.privacy_keys_clear(array(select jsonb_array_elements_text(p_proof->'keys'))) then return jsonb_build_object('state','privacy-held'); end if;
 select coalesce(jsonb_agg(to_jsonb(t) order by t.listing,t.sku),'[]'::jsonb) into catalogue from marketplace116.catalogue t;
 select coalesce(jsonb_agg(to_jsonb(t)-'subject'),'[]'::jsonb) into mappings from marketplace116.mapping t where t.env='production' and t.subject=seller;
 if jsonb_typeof(p_catalogue) is distinct from 'array' or catalogue is distinct from p_catalogue or jsonb_typeof(p_mappings) is distinct from 'array' or jsonb_array_length(mappings)>250 or jsonb_array_length(mappings)<>jsonb_array_length(p_mappings) or not(mappings@>p_mappings and p_mappings@>mappings) then raise exception 'Product mappings changed; retrieve again' using errcode='40001';end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 opened:=public.marketplace116c_import_attempts(actor,seller,'open',jsonb_build_array(jsonb_build_object('requestId',request_id,'ref',ref,'stock','deduct')),null,null);
 if jsonb_typeof(opened) is distinct from 'array' or jsonb_array_length(opened)<>1 then raise exception 'Import receipt unavailable';end if;
 if opened#>>'{0,state}' is distinct from 'pending' then return opened->0;end if;
 if (select count(*) from marketplace116.activity a where a.action='autonomy-order-import' and a.data->>'job'=p_job::text)>=5 then raise exception 'Import batch bound reached' using errcode='22023';end if;
 if j.lease_until<=clock_timestamp()+interval '15 seconds' then raise exception 'Import lease expiring' using errcode='42501';end if;
 if not public.marketplace116b_stage_commercial(actor,ticket_id,seller,p_proof) then raise exception 'Commercial ticket unavailable';end if;
 begin
  result:=public.marketplace116c_commit_import(request_id,ticket_id);
  if result->>'state'='imported' then
   perform marketplace116a.autonomy_assert_import((result->>'id')::uuid,request_id,seller,ref,(p_proof->>'total')::bigint,p_proof->'keys');
   if j.lease_until<=clock_timestamp() then raise exception 'Lease expired during import' using errcode='P7101';end if;
  end if;
 exception when sqlstate 'P7101' or check_violation or invalid_parameter_value or data_exception then
  -- The inner savepoint has reverted the complete commercial transaction.
  update marketplace116a.import_attempts a set state='failed',code='integrity-hold',finished_at=clock_timestamp()
   where a.id=(opened#>>'{0,requestId}')::uuid and a.state='pending' returning marketplace116a.import_attempt_result(a) into result;
  delete from marketplace116a.commercial_tickets t where t.id=ticket_id and t.receipt is null;
 end;
 if result->>'state'='failed' and result->>'code' is distinct from 'stock-busy' then
  perform marketplace116a.autonomy_halt(j.operation,j.id,'integrity');
 end if;
 if result->>'state' not in ('imported','existing','failed') or result->>'state' is null then raise exception 'Final import receipt unavailable';end if;
 insert into marketplace116.activity(actor,env,action,data) values(actor,'production','autonomy-order-import',jsonb_build_object('job',p_job,'state',result->>'state','code',result->>'code'));
 return result;
end $function$;

CREATE OR REPLACE FUNCTION public.marketplace116a_autonomy_finance(p_job uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET lock_timeout TO '1s'
 SET statement_timeout TO '15s'
AS $function$
declare j marketplace116a.jobs%rowtype; actor uuid; seller text; item record; current_item record; receipt jsonb;
 applied integer:=0; deferred integer:=0; examined integer:=0; request_id uuid; stopped boolean:=false; basis_after text; saved public.orders%rowtype;
 reversal jsonb; refunded int:=0; credited bigint:=0; review_count int:=0;
begin
 select * into j from marketplace116a.jobs where id=p_job for update;
 if not found or j.operation<>'Financial reconciliation' or j.status<>'running' or j.lease_until<=clock_timestamp() then
  raise exception 'Active reconciliation lease required' using errcode='42501';
 end if;
 perform 1 from marketplace116.automation a where a.operation=j.operation and a.enabled for share;
 if not found then raise exception 'Reconciliation disabled' using errcode='42501';end if;
 select c.authorizer into actor from marketplace116a.capabilities c join public.admin_members a on a.user_id=c.authorizer where c.operation=j.operation for share of c,a;
 if actor is null then raise exception 'Current capability authorizer required' using errcode='42501';end if;
 select c.subject into seller from marketplace116.connection c where c.env='production' and c.expires_at>clock_timestamp() for share;
 if seller is null then raise exception 'Current seller consent required' using errcode='42501';end if;
 -- Prevent provider evidence, identity and exclusion changes during this short bounded batch.
 lock table marketplace116.financial_evidence,marketplace116.link,marketplace116a.order_archive,watchtower_b.test_orders,marketplace116a.privacy_events in share mode;
 lock table marketplace116a.buyer_links in share mode;
 if not marketplace116a.privacy_scope_ready() then raise exception 'Incomplete privacy identity coverage' using errcode='42501';end if;
 -- Stable read across the bounded cost plan and canonical save; contention defers the job.
 lock table ironclad69.order_average_cost,ironclad69.batches,ironclad69.receipts,ironclad69.purchase_orders,ironclad69.purchase_lines,ironclad69.opening_evidence,public.components,public.assemblies,public.inventory,quartermaster79.packing,quartermaster79.postage_evidence,quartermaster79.historical_packaging in share mode;
 -- Serialize source-identity claims with manual edits. Keep bounded lock timeout.
 lock table public.order_financial_records in share row exclusive mode;
 if exists(select from marketplace116.activity a where a.env='production' and a.action='autonomy-finance-reconciliation' and a.data->>'job'=p_job::text)
 then raise exception 'Reconciliation job already committed' using errcode='PT409';end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 for item in select * from marketplace116a.autonomy_finance_document_plan(clock_timestamp()) loop
  if j.lease_until<=clock_timestamp() then raise exception 'Reconciliation lease expired' using errcode='42501';end if;
  examined:=examined+1;
  begin
   perform 1 from public.orders where id=item.order_id for share;
   perform 1 from public.order_financial_records where order_id=item.order_id for update;
   select * into current_item from marketplace116a.autonomy_finance_document_plan(clock_timestamp(),item.order_id) p where p.order_id=item.order_id;
   if not found or current_item.revision<>item.revision or current_item.basis<>item.basis or current_item.document is distinct from item.document then deferred:=deferred+1;continue;end if;
   request_id:=md5('autonomy-fee:'||p_job::text||':'||item.order_id::text)::uuid;
   receipt:=public.command63_financial_save(item.order_id,item.revision,item.basis,request_id,item.document);
   perform marketplace116a.autonomy_verify_save(item.order_id,item.revision,request_id,item.basis,item.document,receipt);
   if j.lease_until<=clock_timestamp() then raise exception 'Reconciliation expired' using errcode='P7102';end if;
   applied:=applied+1;
  exception when lock_not_available or serialization_failure or deadlock_detected or sqlstate 'PT409' then
   deferred:=deferred+1;
  when sqlstate 'P7102' or integrity_constraint_violation or data_exception then
   deferred:=deferred+1;stopped:=true;exit;
  end;
 end loop;
 -- Only a fully supported first refund can advance automatic accounting.
 -- No payout, physical return, inventory, dispatch or customer email action.
 if not stopped then
  for item in
   select a.id, l.ref, f.revision, f.document, f.order_basis_hash, a.total_pence
   from public.orders a join public.order_financial_records f on f.order_id=a.id
   join marketplace116.link l on l.order_id=a.id and l.ref=a.external_reference and l.env='production' and l.subject=seller
   where a.sales_channel='EBAY' and a.currency='GBP' and a.payment_status='paid' and a.refunded_pence=0
    and a.status='completed' and f.order_basis_hash=public.command63_finance_basis(a)
    and not exists(select from marketplace116a.order_archive x where x.order_id=a.id)
    and not exists(select from watchtower_b.test_orders t where t.order_id=a.id)
    and marketplace116a.privacy_order_clear(a.id)
    and not exists(select from marketplace116.financial_evidence e where e.subject=l.subject and e.env=l.env
     and e.source->>'ref'=l.ref and (e.attribution_state='conflict' or e.source->>'kind'='CREDIT'
      or (marketplace116.d4_is_ad(e.source) and e.source->>'direction'='CREDIT')))
    and exists(select from marketplace116.financial_evidence e where e.subject=l.subject and e.env=l.env
     and e.source->>'ref'=l.ref and e.source->>'kind'='REFUND' and e.observed_at between clock_timestamp()-interval '20 minutes' and clock_timestamp())
   order by a.id limit 10 for update of a,f
  loop
   if j.lease_until<=clock_timestamp() then raise exception 'Reconciliation lease expired' using errcode='42501';end if;
   reversal:=marketplace116a.autonomy_refund_plan(clock_timestamp(),seller,item.ref,item.total_pence,item.document);
   if reversal is null then review_count:=review_count+1;continue;end if;
   examined:=examined+1;
   begin
    update public.orders set refunded_pence=(reversal->>'amount')::bigint,
     latest_refund_at=(reversal->>'at')::timestamptz,
     payment_status=case when total_pence=(reversal->>'amount')::bigint then 'refunded' else 'partially_refunded' end,
     updated_at=clock_timestamp()
    where id=item.id and payment_status='paid' and refunded_pence=0 and public.command63_finance_basis(orders)=item.order_basis_hash
     and paid_at is not null and paid_at<=(reversal->>'at')::timestamptz returning * into saved;
    if not found then raise exception 'Refund basis changed' using errcode='P7102'; end if;
    basis_after:=public.command63_finance_basis(saved);
    request_id:=md5('autonomy-refund:'||item.id::text||':'||(reversal->>'transaction'))::uuid;
    receipt:=public.command63_financial_save(item.id,item.revision,basis_after,request_id,reversal->'document');
    perform marketplace116a.autonomy_verify_save(item.id,item.revision,request_id,basis_after,reversal->'document',receipt);
    if j.lease_until<=clock_timestamp() then raise exception 'Lease expired' using errcode='P7102';end if;
    insert into marketplace116.activity(actor,env,action,data) values(actor,'production','autonomy-refund-reconciled',
     jsonb_build_object('job',p_job,'orderId',item.id,'requestId',request_id,'revision',item.revision+1,
      'refundMinor',reversal->'amount','feeCreditMinor',reversal->'credit'));
    applied:=applied+1;refunded:=refunded+1;credited:=credited+(reversal->>'credit')::bigint;
   exception when lock_not_available or serialization_failure or deadlock_detected or sqlstate 'PT409' then
    deferred:=deferred+1;
   when sqlstate 'P7102' or integrity_constraint_violation or data_exception then
    deferred:=deferred+1;stopped:=true;exit;
   end;
  end loop;
 end if;
 if stopped then perform marketplace116a.autonomy_halt(j.operation,j.id,'receipt');end if;
 insert into marketplace116.activity(actor,env,action,data) values(actor,'production','autonomy-finance-reconciliation',jsonb_build_object('job',p_job,'examined',examined,'applied',applied,'deferred',deferred,'refunds',refunded,'feeCreditMinor',credited,'review',review_count,'stopped',stopped));
 return jsonb_build_object('examined',examined,'applied',applied,'deferred',deferred,'refunds',refunded,'feeCreditMinor',credited,'review',review_count,'stopped',stopped);
end $function$;

CREATE OR REPLACE FUNCTION marketplace116a.autonomy_finance_document_plan(p_clock timestamp with time zone, p_order uuid DEFAULT NULL::uuid)
 RETURNS TABLE(order_id uuid, revision bigint, basis text, document jsonb)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE o record; ev jsonb; candidate jsonb; count_out int:=0;
BEGIN
 IF NOT marketplace116a.privacy_scope_ready() THEN RETURN; END IF;
 FOR o IN
  SELECT a.id,f.revision AS rev,f.order_basis_hash AS bas,f.document AS prior,fee.document AS fee_document, ad.doc AS ad_document
  FROM public.orders a JOIN public.order_financial_records f ON f.order_id=a.id
  JOIN marketplace116.link l ON l.order_id=a.id AND l.env='production' AND l.ref=a.external_reference
  JOIN marketplace116.connection c ON c.env=l.env AND c.subject=l.subject AND c.expires_at>p_clock
  LEFT JOIN marketplace116a.autonomy_fee_plan(p_clock) fee ON fee.order_id=a.id AND fee.revision=f.revision AND fee.basis=f.order_basis_hash
  LEFT JOIN LATERAL (select marketplace116a.autonomy_ad_document(p_clock,c.subject,l.ref,
      coalesce(fee.document,f.document)) as doc offset 0) ad on true
  WHERE (p_order IS NULL OR a.id=p_order) AND a.sales_channel='EBAY' AND a.currency='GBP' AND a.payment_status='paid' AND coalesce(a.refunded_pence,0)=0
   AND f.document->>'currency'='GBP' AND f.order_basis_hash=public.command63_finance_basis(a)
   AND NOT EXISTS(SELECT 1 FROM marketplace116a.order_archive x WHERE x.order_id=a.id)
   AND NOT EXISTS(SELECT 1 FROM watchtower_b.test_orders t WHERE t.order_id=a.id)
   AND marketplace116a.privacy_order_clear(a.id)
   AND a.status<>'cancelled'
   AND NOT EXISTS(SELECT FROM marketplace116.financial_evidence e WHERE e.env=l.env AND e.subject=l.subject
    AND e.source->>'ref'=l.ref AND (e.attribution_state='conflict' OR e.source->>'kind'='REFUND'
      OR (marketplace116.d4_is_ad(e.source) AND e.source->>'direction'='CREDIT')))
   AND (ad.doc IS NOT NULL OR fee.order_id IS NOT NULL OR EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(f.document->'lines')='array' THEN f.document->'lines' ELSE '[]'::jsonb END) x WHERE x->>'costState'='unknown')
    OR f.document#>>'{costs,shipping,state}'='unknown' OR f.document#>>'{costs,packaging,state}'='unknown')
  ORDER BY (fee.order_id IS NOT NULL OR ad.doc IS NOT NULL) DESC,a.order_date NULLS LAST,a.id LIMIT 100
 LOOP
  candidate:=coalesce(o.ad_document,o.fee_document,o.prior);
  BEGIN
   ev:=public.command63_financial_evidence(o.id);
   IF ev->>'orderBasisHash'=o.bas THEN candidate:=marketplace116a.autonomy_cost_document(candidate,ev);END IF;
  EXCEPTION WHEN OTHERS THEN
   -- Preserve the narrow proven fee plan even when optional cost evidence is unavailable.
   candidate:=coalesce(o.ad_document,o.fee_document,o.prior);
  END;
  IF candidate IS DISTINCT FROM o.prior THEN
   order_id:=o.id;revision:=o.rev;basis:=o.bas;document:=candidate;RETURN NEXT;count_out:=count_out+1;
   IF count_out>=10 THEN RETURN;END IF;
  END IF;
 END LOOP;
END $function$;

CREATE OR REPLACE FUNCTION marketplace116a.autonomy_fee_plan(p_clock timestamp with time zone)
 RETURNS TABLE(order_id uuid, revision bigint, basis text, transaction_id text, amount bigint, document jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select o.id,f.revision,f.order_basis_hash,e.transaction_id,(e.source->>'amount')::bigint,
  jsonb_set(f.document,array['fees',(fee.ordinality-1)::text],
   jsonb_build_object('id',fee.value->>'id','category','marketplace','direction','charge','method','fixed','state','confirmed',
   'actualMinor',(e.source->>'amount')::bigint,'amountMinor',null,'source','Signed eBay Finances evidence · '||e.transaction_id,
   'includes','[]'::jsonb,'base','seller_gross','baseMinor',null,'percentage','','chargeReference','ebay116:marketplace:'||e.transaction_id))
 from public.orders o
 join public.order_financial_records f on f.order_id=o.id
 join marketplace116.link l on l.order_id=o.id and l.env='production' and l.ref=o.external_reference
 join marketplace116.connection c on c.env=l.env and c.subject=l.subject and c.expires_at>p_clock
 join marketplace116.financial_evidence e on e.env=l.env and e.subject=l.subject and e.source->>'ref'=l.ref
 cross join lateral jsonb_array_elements(case when jsonb_typeof(f.document->'fees')='array' then f.document->'fees' else '[]'::jsonb end) with ordinality fee(value,ordinality)
 where o.sales_channel='EBAY' and o.currency='GBP' and o.payment_status='paid' and coalesce(o.refunded_pence,0)=0
 and f.document->>'currency'='GBP' and f.order_basis_hash=public.command63_finance_basis(o)
 and not exists(select from marketplace116a.order_archive a where a.order_id=o.id)
 and not exists(select from watchtower_b.test_orders t where t.order_id=o.id)
 and (select marketplace116a.privacy_scope_ready()) and marketplace116a.privacy_order_clear(o.id)
 and fee.value->>'category'='marketplace' and fee.value->>'state'='unknown'
 and fee.value->>'direction'='charge' and fee.value->>'method'='fixed'
 and fee.value->>'actualMinor' is null and fee.value->>'amountMinor' is null
 and coalesce(fee.value->>'source','')='' and coalesce(fee.value->>'chargeReference','')=''
 and coalesce(fee.value->>'reverses','')='' and not marketplace116a.autonomy_claimed(e.transaction_id)
 and f.document->'feesComplete'='false'::jsonb
 and fee.value->'includes'='[]'::jsonb and coalesce(fee.value->>'id','')<>''
 and (select count(*) from jsonb_array_elements(f.document->'fees') x where x->>'category'='marketplace')=1
 and not exists(select from jsonb_array_elements(f.document->'fees') x where x->>'category'='payment' or (x->'includes')?'marketplace' or (x->'includes')?'payment')
 and e.source->>'type'='Transaction fees' and e.source->>'kind'='SALE' and e.source->>'direction'='CREDIT'
 and e.source->>'id'=e.transaction_id and e.transaction_id~'^[A-Za-z0-9_.:-]{1,120}$'
 and e.attribution_state in ('legacy','verified') and e.observed_at between p_clock-interval '20 minutes' and p_clock
 and case when jsonb_typeof(e.source->'amount')='number' and e.source->>'amount'~'^[0-9]{1,9}$' then (e.source->>'amount')::numeric<=999999999 else false end
 and (select count(*) from marketplace116.financial_evidence v where v.env=e.env and v.subject=e.subject and v.source->>'ref'=l.ref and (v.source->>'type'='Transaction fees' or v.source->>'kind'='SALE'))=1
 order by o.order_date nulls last,o.id
 limit 10;
$function$;

CREATE OR REPLACE FUNCTION public.marketplace116b_privacy_operator(p_actor uuid, p_action text, p_event text DEFAULT NULL::text, p_reference text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare result_rows jsonb; closed boolean;
begin
 if not exists(select 1 from public.admin_members where user_id=p_actor) then
  raise exception 'Admin access required' using errcode='42501';
 end if;
 if p_action='status' then
  return jsonb_build_object(
   'testVerified',exists(select 1 from marketplace116a.privacy_events where outcome='provider-test' and resolved_at is not null and schema_version is not null),
   'scopeReady',marketplace116a.privacy_scope_ready(),
   'pending',(select count(*) from marketplace116a.privacy_events where outcome='pending_review' or outcome is null));
 elsif p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(x) order by x.arrived_at desc),'[]'::jsonb) into result_rows from (
   select event_hash as "caseId",arrived_at,schema_version,outcome,cardinality(matched_orders) as matched_count,
    (outcome='pending_review' and schema_version is not null and identity_secret is not null and cardinality(matched_orders)=0) as test_candidate
   from marketplace116a.privacy_events order by arrived_at desc limit 100
  ) x;
  return result_rows;
 elsif p_action='close-test' then
  if p_event is null or p_event!~'^[0-9a-f]{64}$' or p_reference is null or p_reference!~'^PRIV-[A-Z0-9]{4,60}$' then
   raise exception 'Verified provider-test case and internal reference required' using errcode='22023';
  end if;
  -- Serialize against new buyer links and privacy intake before test disposition.
  lock table marketplace116a.privacy_events in share row exclusive mode;
  lock table marketplace116a.buyer_links in share mode;
  if exists(select 1 from marketplace116a.privacy_events e join marketplace116a.buyer_links b on b.identity_key=any(e.identity_keys) where e.event_hash=p_event) then
   raise exception 'Current buyer identity matches this privacy case' using errcode='42501';
  end if;
  perform 1 from marketplace116a.privacy_events where event_hash=p_event and outcome='pending_review' and
   schema_version is not null and identity_secret is not null and cardinality(matched_orders)=0 and redacted_orders=0 for update;
  if not found then raise exception 'Case is outside the authenticated provider-test workflow' using errcode='42501';end if;
  select marketplace116a.close_privacy_case(p_event,'provider-test',p_reference) into closed;
  if closed then
   update marketplace116a.privacy_events set resolved_by=p_actor::text where event_hash=p_event;
   insert into marketplace116.activity(actor,env,action,data)
    values(p_actor,'production','privacy-provider-test',jsonb_build_object('reference',p_reference));
  end if;
  return jsonb_build_object('closed',closed);
 end if;
 raise exception 'Unknown privacy operator action' using errcode='22023';
end $function$;
