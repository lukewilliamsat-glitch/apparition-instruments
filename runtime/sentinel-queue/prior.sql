-- Exact non-job dependencies from the verified production baseline. Test database only.
do $$begin if current_database()<>'horizon_ci' then raise exception 'Fixture database required';end if;end$$;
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
end $function$
;
CREATE OR REPLACE FUNCTION marketplace116a.manual_sync_scope(p_subject text, p_data jsonb)
 RETURNS TABLE(id uuid, reference text, external_reference text, order_date date, sync_state text, synchronised_at timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select o.id,o.reference,o.external_reference,o.order_date,
    case when nullif(o.external_reference,'') is null then 'missing'
         when jsonb_array_length(coalesce(prior.outcome->'issues','[]'::jsonb))>0 then 'attention'
         else coalesce(prior.outcome->>'state','unchecked') end as sync_state,
    prior.finished_at as synchronised_at from public.orders o
  left join lateral (
   select t.outcome,t.finished_at from marketplace116a.manual_sync_orders t join marketplace116a.manual_sync_runs w on w.id=t.run_id
    where t.order_id=o.id and t.finished_at is not null and w.subject=p_subject
    order by t.finished_at desc limit 1
  ) prior on true
  where o.sales_channel='EBAY'
    and (not (p_data?'ids') or o.id::text in (select value from jsonb_array_elements_text(p_data->'ids')))
    and ((p_data?'ids') or
      ((coalesce(p_data->>'q','')='' or strpos(lower(concat_ws(' ',o.reference,o.external_reference)),lower(left(btrim(p_data->>'q'),100)))>0)
       and (nullif(p_data->>'from','') is null or o.order_date>=nullif(p_data->>'from','')::date)
       and (nullif(p_data->>'through','') is null or o.order_date<=nullif(p_data->>'through','')::date)
       and (coalesce(p_data->>'status','all')='all'
         or case when nullif(o.external_reference,'') is null then 'missing'
                 when jsonb_array_length(coalesce(prior.outcome->'issues','[]'::jsonb))>0 then 'attention'
                 else coalesce(prior.outcome->>'state','unchecked') end=p_data->>'status')));
$function$
;
CREATE OR REPLACE FUNCTION public.marketplace116b_manual_sync(p_actor uuid, p_action text, p_run uuid DEFAULT NULL::uuid, p_lease uuid DEFAULT NULL::uuid, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare seller text; job marketplace116a.manual_sync_runs%rowtype; target marketplace116a.manual_sync_orders%rowtype;
  o public.orders%rowtype; result jsonb; chosen uuid;
  first_order date; v_outcome jsonb; code text;
begin
 if not exists(select 1 from public.admin_members m where m.user_id=p_actor) then
  raise exception 'Marketplace Admin required' using errcode='42501';
 end if;
 select subject into seller from marketplace116.connection where env='production' and expires_at>now();
 if seller is null then raise exception 'Verified production seller required' using errcode='42501';end if;

 if p_action='list' then
  return (with chosen_rows as materialized(select * from marketplace116a.manual_sync_scope(seller,p_data)),
   page as (select * from chosen_rows order by order_date desc nulls last,id limit 60 offset greatest(0,coalesce((p_data->>'offset')::int,0)))
   select jsonb_build_object('rows',(select coalesce(jsonb_agg(to_jsonb(page) order by order_date desc nulls last,id),'[]') from page),
    'total',count(*),'next',case when count(*)>coalesce((p_data->>'offset')::int,0)+60 then coalesce((p_data->>'offset')::int,0)+60 end)
   from chosen_rows);
 elsif p_action='start' then
  perform pg_advisory_xact_lock(hashtextextended('marketplace116b-manual-sync:'||seller,0));
  select id into chosen from marketplace116a.manual_sync_runs where actor=p_actor and subject=seller
   and finished_at is null and started_at>now()-interval '2 hours' order by started_at desc limit 1;
  if chosen is not null then return jsonb_build_object('run',chosen,'resumed',true);end if;
  insert into marketplace116a.manual_sync_runs(id,actor,subject) values(p_run,p_actor,seller) returning id into chosen;
  insert into marketplace116a.manual_sync_orders(run_id,order_id,reference,external_ref,order_date)
  select chosen,id,reference,external_reference,order_date from marketplace116a.manual_sync_scope(seller,p_data);
  return jsonb_build_object('run',chosen,'resumed',false);
 elsif p_action in ('history','statuses') then
  if p_action='history' then
   return (select coalesce(jsonb_agg(x order by x.finished_at desc),'[]'::jsonb)
    from (select t.finished_at,t.outcome,t.provider from marketplace116a.manual_sync_orders t
     join marketplace116a.manual_sync_runs w on w.id=t.run_id where t.order_id=p_run and w.subject=seller and t.finished_at is not null
     order by t.finished_at desc limit 12)x);
  end if;
  return (select coalesce(jsonb_object_agg(x.order_id,jsonb_build_object('at',x.finished_at,'state',x.outcome->>'state')),'{}'::jsonb)
   from (select distinct on(t.order_id) t.order_id,t.finished_at,t.outcome from marketplace116a.manual_sync_orders t
     join marketplace116a.manual_sync_runs w on w.id=t.run_id where w.subject=seller and
     t.order_id::text in (select value from jsonb_array_elements_text(p_data->'ids')) and t.finished_at is not null
     order by t.order_id,t.finished_at desc)x);
 end if;

 select * into job from marketplace116a.manual_sync_runs
 where id=p_run and actor=p_actor and subject=seller for update;
 if not found then raise exception 'Sync run not available' using errcode='42501';end if;
 if p_action='progress' then
  return (select jsonb_build_object('done',job.finished_at is not null,'orders',count(*),
   'checked',count(*) filter(where finished_at is not null),'matched',count(*) filter(where provider?'ref'),
   'updated',count(*) filter(where outcome->>'state'='updated'),
   'unchanged',count(*) filter(where outcome->>'state'='current'),
   'attention',count(*) filter(where jsonb_array_length(coalesce(outcome->'issues','[]'))>0),
   'unavailable',count(*) filter(where outcome->>'unavailable'='true'),
   'failed',count(*) filter(where outcome->>'failure'='true'),
   'fields',coalesce(sum((outcome->>'fields')::int),0))
   from marketplace116a.manual_sync_orders where run_id=p_run);
 end if;
 if job.finished_at is not null then return null;end if;
 if job.started_at<=now()-interval '2 hours' then raise exception 'Sync attempt expired. Start a fresh sync';end if;
 if p_action='take' then
  if job.lease_until>now() then return jsonb_build_object('stage','busy');end if;
  update marketplace116a.manual_sync_runs set lease=p_lease,lease_until=now()+interval '150 seconds' where id=p_run;
  select coalesce(jsonb_agg(x),'[]') into result from (
   select order_id,reference,external_ref,order_date from marketplace116a.manual_sync_orders where run_id=p_run and provider is null
   order by order_id limit 8)x;
  if jsonb_array_length(result)>0 then return jsonb_build_object('stage','orders','rows',result);end if;

  if job.finance_from is null then
   select min(order_date) into first_order from marketplace116a.manual_sync_orders where run_id=p_run and provider?'ref';
   if first_order is not null then
    job.finance_from:=greatest((first_order::timestamp at time zone 'Europe/London')-interval '1 day',job.started_at-interval '5 years'+interval '1 day');
    job.finance_next:=job.finance_from;
    update marketplace116a.manual_sync_runs set finance_from=job.finance_from,finance_next=job.finance_next where id=p_run;
   end if;
  end if;
  if job.finance_next<job.started_at then
   return jsonb_build_object('stage','finance','from',job.finance_next,'through',least(job.finance_next+interval '28 days',job.started_at));
  end if;
  select coalesce(jsonb_agg(x),'[]') into result from (
   select order_id from marketplace116a.manual_sync_orders where run_id=p_run and finished_at is null order by order_id limit 6)x;
  if jsonb_array_length(result)>0 then return jsonb_build_object('stage','apply','rows',result);end if;
  update marketplace116a.manual_sync_runs set finished_at=now(),lease=null,lease_until=null where id=p_run;
  return jsonb_build_object('stage','done');
 end if;
 if p_lease is null or job.lease is distinct from p_lease or job.lease_until<=now() then
  raise exception 'Sync lease expired' using errcode='40001';
 end if;
 if p_action='release' then
  update marketplace116a.manual_sync_runs set lease=null,lease_until=null where id=p_run;
  return 'true';
 elsif p_action='observe' then
  update marketplace116a.manual_sync_orders t set provider=p_data->'provider',
   buyer_keys=array(select value from jsonb_array_elements_text(coalesce(p_data->'keys','[]')) where value~'^[a-f0-9]{64}$')
   where t.run_id=p_run and t.order_id=(p_data->>'id')::uuid and t.provider is null;
  return to_jsonb(found);
 elsif p_action='refs' then
  return (select coalesce(jsonb_agg(distinct provider->>'ref'),'[]') from marketplace116a.manual_sync_orders where run_id=p_run and provider?'ref');
 elsif p_action='finance-evidence' then
  -- Preserve canonical observations for matched ads through the same private writer.
  perform marketplace116.d4_stage('production',seller,x)
   from jsonb_array_elements(p_data->'rows') x
   where marketplace116.d4_is_ad(x) and x->>'type'<>'Ad fee (billing)' and x->>'id' is not null
    and exists(select 1 from marketplace116a.manual_sync_orders y where y.run_id=p_run and y.provider->>'ref'=x->>'ref');
  insert into marketplace116a.manual_sync_evidence(run_id,tx_id,provider_ref,evidence)
  select p_run,x->>'id',x->>'ref',x from jsonb_array_elements(p_data->'rows') x
   where x->>'id' is not null and exists(select 1 from marketplace116a.manual_sync_orders y where y.run_id=p_run and y.provider->>'ref'=x->>'ref')
  on conflict(run_id,tx_id) do update set evidence=case
   when marketplace116a.manual_sync_evidence.evidence->>'d4Conflict'='true' then marketplace116a.manual_sync_evidence.evidence
   when (marketplace116.d4_is_ad(excluded.evidence) or marketplace116.d4_is_ad(marketplace116a.manual_sync_evidence.evidence))
    and (marketplace116a.manual_sync_evidence.provider_ref is distinct from excluded.provider_ref or
    (marketplace116a.manual_sync_evidence.evidence->'amount') is distinct from (excluded.evidence->'amount') or
    (marketplace116a.manual_sync_evidence.evidence->'direction') is distinct from (excluded.evidence->'direction') or
    (marketplace116a.manual_sync_evidence.evidence->'feeType') is distinct from (excluded.evidence->'feeType'))
   then marketplace116a.manual_sync_evidence.evidence||'{"d4Conflict":true}'::jsonb
   else marketplace116a.manual_sync_evidence.evidence end;
  return 'true';
 elsif p_action='advance' then
  update marketplace116a.manual_sync_runs set finance_next=least(finance_next+interval '28 days',started_at),
   finance_gaps=case when p_data->>'failed'='true' then array_append(finance_gaps,least(finance_next+interval '28 days',started_at)) else finance_gaps end where id=p_run;
  return 'true';
 end if;

 select * into target from marketplace116a.manual_sync_orders where run_id=p_run and order_id=(p_data->>'id')::uuid for update;
 if not found or target.provider is null or target.finished_at is not null then return null;end if;
 select * into o from public.orders where id=target.order_id and sales_channel='EBAY' for share;
 if p_action='material' then
  if o.id is null or o.external_reference is distinct from target.external_ref then return null;end if;
  return jsonb_build_object('provider',target.provider,'requestId',target.request_id,'prepared',target.prepared,
   'local',jsonb_build_object('orderId',o.id,'currency',o.currency,'items',o.items,'orderDate',o.order_date,
   'total',o.total_pence,'subtotal',o.subtotal_pence,'postage',o.delivery_pence,'refund',o.refunded_pence,'payment',o.payment_status,'status',o.status),
   'complete',job.finance_next>=job.started_at and job.finance_from<=(o.order_date::timestamp at time zone 'Europe/London') and not exists(select 1 from unnest(job.finance_gaps) gap where gap>=o.order_date::timestamp at time zone 'Europe/London'),
   'evidence',(select coalesce(jsonb_agg(evidence order by tx_id),'[]') from marketplace116a.manual_sync_evidence
                where run_id=p_run and provider_ref=target.provider->>'ref'));
 elsif p_action='prepare' then
  if target.prepared is not null then return target.prepared;end if;
  update marketplace116a.manual_sync_orders set prepared=p_data->'prepared' where run_id=p_run and order_id=target.order_id;
  return p_data->'prepared';
 elsif p_action='finish' then
  v_outcome:=p_data->'outcome';
  if o.id is null or o.external_reference is distinct from target.external_ref then
   v_outcome:=jsonb_build_object('state','attention','issues',jsonb_build_array('The local order reference changed during synchronisation. Check the reference and retry.'),'fields',0);
  end if;
  if o.id is not null and o.external_reference is not distinct from target.external_ref and target.provider?'ref' and
    cardinality(target.buyer_keys)>0 then
   lock table marketplace116a.privacy_events in share row exclusive mode;
   if not exists(select 1 from marketplace116a.privacy_events e
    where e.identity_keys && target.buyer_keys or o.id=any(e.matched_orders)) then
   insert into marketplace116a.buyer_links(order_id,identity_key)
    select o.id,value from unnest(target.buyer_keys) value on conflict do nothing;
   end if;
  end if;
  update marketplace116a.manual_sync_orders set outcome=v_outcome,finished_at=now(),buyer_keys=null,prepared=null
   where run_id=p_run and order_id=target.order_id;
  if target.provider?'ref' then
   perform public.marketplace116a_admin(p_actor,'production','issueResolve',jsonb_build_object('key','local:'||target.order_id));
  end if;
  code:='manual-sync:'||target.order_id;
  if jsonb_array_length(coalesce(v_outcome->'issues','[]'))>0 then
   perform public.marketplace116a_admin(p_actor,'production','issueUpsert',jsonb_build_object('rows',jsonb_build_array(
    jsonb_build_object('key',code,'ref',coalesce(target.external_ref,target.reference),'kind','local-order','detail',v_outcome->'issues'->>0))));
  else
   perform public.marketplace116a_admin(p_actor,'production','issueResolve',jsonb_build_object('key',code));
  end if;
  return v_outcome;
 end if;
 raise exception 'Unsupported manual sync operation';
end $function$
;
