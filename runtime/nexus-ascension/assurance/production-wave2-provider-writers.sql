-- Production candidate only after exact live v33/D4D lineage acceptance.
-- This installs canonical evidence writer routes, not new provider automation.
set local lock_timeout='2s';set local statement_timeout='25s';
do $gate$ begin
 if current_database()<>'postgres' or (select count(*) from supabase_migrations.schema_migrations)<>95 or (select md5(string_agg(version||':'||coalesce(name,''),',' order by version)) from supabase_migrations.schema_migrations) is distinct from 'abd00c1387d67df4029467d948c0bd17' then raise exception 'Production migration drift';end if;
 if md5(pg_get_functiondef('public.marketplace116_server(uuid,text,text,jsonb)'::regprocedure)) is distinct from '88c529620d0b03b426e67998e3376b8d' or md5(pg_get_functiondef('public.marketplace116b_manual_sync(uuid,text,uuid,uuid,jsonb)'::regprocedure)) is distinct from 'e0c55780a01eac3ad5f7fbfe2fd3780e' then raise exception 'Provider writer source drift';end if;
 if to_regclass('marketplace116.d4_observations') is null or to_regprocedure('marketplace116.d4_stage(text,text,jsonb)') is null then raise exception 'PERMANENCE foundation missing';end if;
 if exists(select from marketplace116.automation where enabled and operation not in ('Order retrieval','Financial retrieval')) then raise exception 'Unexpected commercial activation';end if;
end $gate$;
lock table public.orders,public.order_financial_records,marketplace116.financial_evidence,marketplace116.automation in share mode;
create temporary table nexus_provider_before on commit drop as select
 (select md5(string_agg(to_jsonb(o)::text,',' order by id)) from public.orders o) orders_hash,
 (select md5(string_agg(to_jsonb(f)::text,',' order by order_id)) from public.order_financial_records f) finance_hash,
 (select md5(string_agg(to_jsonb(e)::text,',' order by env,subject,transaction_id)) from marketplace116.financial_evidence e) evidence_hash,
 (select md5(string_agg(to_jsonb(a)::text,',' order by operation)) from marketplace116.automation a) automation_hash;
CREATE OR REPLACE FUNCTION public.marketplace116_server(p_actor uuid, p_env text, p_action text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare account marketplace116.connection%rowtype; saved jsonb; key_id uuid; local_id uuid; provider_ref text;
 mapping marketplace116.mapping%rowtype; observed boolean; current_form uuid;
begin
 if p_env not in ('sandbox','production') or not exists(select 1 from public.admin_members where user_id=p_actor)
    or octet_length(p_data::text)>100000 then raise exception 'Admin required' using errcode='42501';end if;
 select * into account from marketplace116.connection where env=p_env;
 case p_action
 when 'connection' then
  return jsonb_build_object('subject',account.subject,'seller',account.seller,'expiresAt',account.expires_at);
 when 'token' then
  if account.expires_at>now() then return (select to_jsonb(decrypted_secret) from vault.decrypted_secrets where id=account.secret);end if;
  return null;
 when 'consentStart' then
  delete from marketplace116.consent where expires_at<now() or (actor=p_actor and env=p_env);
  insert into marketplace116.consent values(p_data->>'hash',p_actor,p_env,now()+interval '10 minutes');
  return 'true';
 when 'consentTake' then
  delete from marketplace116.consent where actor=p_actor and env=p_env and hash=p_data->>'hash' and expires_at>now();
  return to_jsonb(found);
 when 'bind' then
  perform pg_advisory_xact_lock(hashtextextended('marketplace116-connect-'||p_env,0));
  select * into account from marketplace116.connection where env=p_env for update;
  if account.subject is not null and account.subject<>p_data->>'subject' then raise exception 'Seller identity changed' using errcode='42501';end if;
  key_id:=account.secret;
  if key_id is null then key_id:=vault.create_secret(p_data->>'refresh',null,'MARKETPLACE OAuth refresh');
  else perform vault.update_secret(key_id,p_data->>'refresh');end if;
  insert into marketplace116.connection values(p_env,p_data->>'subject',p_data->>'seller',key_id,(p_data->>'expiresAt')::timestamptz)
   on conflict(env) do update set seller=excluded.seller,expires_at=excluded.expires_at;
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'seller-consent','{}');
  return 'true';
 when 'overview' then
  return jsonb_build_object('seller',account.seller,'expiresAt',account.expires_at,
    'catalogue',(select jsonb_agg(to_jsonb(t) order by t.listing,t.sku) from marketplace116.catalogue t),
    'mappings',(select coalesce(jsonb_agg(to_jsonb(t)-'subject'),'[]') from (select * from marketplace116.mapping where env=p_env and subject=account.subject limit 250)t),
    'automation',(select jsonb_agg(to_jsonb(t) order by operation) from marketplace116.automation t),
    'sync',(select to_jsonb(t)-'lease_until' from marketplace116.sync_state t where env=p_env),
    'activity',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (select at,action,data from marketplace116.activity where env=p_env order by id desc limit 30)t),
    'notifications',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from
      (select n.*,o.reference from marketplace116.notification n join public.orders o on o.id=n.order_id
       where p_env='production' order by n.added_at desc limit 100)t));
 when 'locals' then
  if p_env<>'production' then return '[]';end if;
  return (select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (
   select id,reference,external_reference,order_date,payment_status,status,total_pence,subtotal_pence,delivery_pence,refunded_pence
   from public.orders where sales_channel='EBAY' and (not(p_data?'refs') or external_reference_key in(select lower(value) from jsonb_array_elements_text(p_data->'refs')))
   order by order_date desc nulls last,id limit 250)t);
 when 'mapping' then
  if account.subject is null or coalesce(p_data->>'listing','')!~'^[0-9]{6,20}$' or
    length(coalesce(p_data->>'sku',''))>100 or jsonb_typeof(p_data->'active') is distinct from 'boolean'
    then raise exception 'Valid listing and seller required';end if;
  if not ((p_data->>'kind'='component' and exists(select 1 from public.components where id=p_data->>'target' and active and individually))
    or (p_data->>'kind'='assembly' and exists(select 1 from public.assemblies where id=p_data->>'target' and active and kind<>'wiring-kit')))
    then raise exception 'Choose an active eligible product';end if;
  if exists(select 1 from marketplace116.catalogue where listing=p_data->>'listing' and units>1
    and (coalesce(p_data->>'sku','')='' or lower(sku)=lower(p_data->>'sku'))) then raise exception 'Measured set required';end if;
  insert into marketplace116.mapping(env,subject,listing,sku,kind,target,active)
   values(p_env,account.subject,p_data->>'listing',lower(coalesce(p_data->>'sku','')),p_data->>'kind',p_data->>'target',(p_data->>'active')::boolean)
   on conflict(env,subject,listing,sku) do update set kind=excluded.kind,target=excluded.target,active=excluded.active,revision=marketplace116.mapping.revision+1
   where marketplace116.mapping.revision=(p_data->>'revision')::integer returning * into mapping;
  if mapping.target is null then raise exception 'Mapping changed, refresh first' using errcode='40001';end if;
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'mapping',to_jsonb(mapping)-'subject');
  return to_jsonb(mapping)-'subject';
 when 'syncStart' then
  insert into marketplace116.sync_state(env,lease_until) values(p_env,now()+interval '90 seconds')
   on conflict(env) do update set lease_until=excluded.lease_until where coalesce(marketplace116.sync_state.lease_until,'-infinity')<now();
  return to_jsonb(found);
 when 'syncEnd' then
  update marketplace116.sync_state set lease_until=null,
   last_success=case when (p_data->>'ok')::boolean then now() else last_success end,
   through_at=case when (p_data->>'ok')::boolean then greatest(through_at,(p_data->>'through')::timestamptz) else through_at end
   where env=p_env;
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'order-read',p_data);
  return 'true';
 when 'dispatchObserved' then
  if p_env<>'production' or account.subject is null then return 'false';end if;
  provider_ref:=p_data->>'ref';
  select id into local_id from public.orders where sales_channel='EBAY' and external_reference_key=lower(provider_ref);
  if local_id is null then return 'false';end if;
  perform pg_advisory_xact_lock(hashtextextended('marketplace116-dispatch:'||provider_ref,0));
  select fulfilled into observed from marketplace116.observed_dispatch t where t.env=p_env and t.subject=account.subject and t.ref=provider_ref;
  if p_data->'fulfilled'='true' and observed=false then
   insert into marketplace116.notification(order_id,provider_ref) values(local_id,provider_ref) on conflict do nothing;
   if found then
    update marketplace116.observed_dispatch t set fulfilled=true where t.env=p_env and t.subject=account.subject and t.ref=provider_ref;
    return 'true';
   end if;
  end if;
  insert into marketplace116.observed_dispatch values(p_env,account.subject,provider_ref,(p_data->>'fulfilled')::boolean)
    on conflict do nothing;
  return 'false';
 when 'defer' then
  update marketplace116.notification set status='deferred' where p_env='production' and order_id in
   (select value::uuid from jsonb_array_elements_text(p_data->'ids'));
  return 'true';
 when 'import' then
  if p_env<>'production' or account.subject is null or account.expires_at<=now()
    or p_data->>'subject' is distinct from account.subject then raise exception 'Verified production seller required' using errcode='42501';end if;
  provider_ref:=p_data#>>'{order,externalReference}';
  perform pg_advisory_xact_lock(hashtextextended('external-sale:EBAY:'||lower(provider_ref),0));
  select t.order_id into local_id from marketplace116.link t where t.env=p_env and t.subject=account.subject and t.ref=provider_ref;
  if local_id is null then
   select id into local_id from public.orders where sales_channel='EBAY' and external_reference_key=lower(p_data->>'legacy');
  end if;
  if local_id is not null then return (select jsonb_build_object('id',id,'reference',reference,'duplicate',true) from public.orders where id=local_id);end if;
  perform set_config('request.jwt.claim.sub',p_actor::text,true);
  saved:=public.create_external_order(p_data->'order');local_id:=(saved->>'id')::uuid;
  if saved->'duplicate'='true' then return saved;end if;
  update public.orders set delivery=p_data->'delivery' where id=local_id;
  insert into marketplace116.link values(p_env,account.subject,provider_ref,local_id,p_data->'evidence');
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'order-import',saved);
  return saved;
 when 'financialStage' then
  if account.subject is null then raise exception 'Verified seller required';end if;
  if jsonb_typeof(p_data->'rows') is distinct from 'array' or jsonb_array_length(p_data->'rows')>400 then raise exception 'Invalid finance evidence';end if;
  perform marketplace116.d4_stage(p_env,account.subject,r) from jsonb_array_elements(p_data->'rows') r;
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'finances-read',jsonb_build_object('transactions',jsonb_array_length(p_data->'rows')));
  return 'true';
 when 'financeRecord' then
  if p_env<>'production' or account.subject is null then raise exception 'Verified production seller required';end if;
  local_id:=(p_data->>'id')::uuid;
  select external_reference into provider_ref from public.orders where id=local_id and sales_channel='EBAY';
  if provider_ref is null then raise exception 'Existing exact eBay order required';end if;
  perform set_config('request.jwt.claim.sub',p_actor::text,true);
  return jsonb_build_object('book',public.command63_financial_read(local_id),'ref',provider_ref,'evidence',
   (select coalesce(jsonb_agg(source),'[]') from marketplace116.financial_evidence
      where env=p_env and subject=account.subject and source->>'ref'=provider_ref and observed_at>now()-interval '20 minutes' and attribution_state<>'conflict' and (not marketplace116.d4_is_ad(source) or attribution_state='verified')));
 when 'financeSave' then
  if p_env<>'production' or account.subject is null then raise exception 'Verified production seller required';end if;
  local_id:=(p_data->>'id')::uuid;
  if not exists(select 1 from public.orders where id=local_id and sales_channel='EBAY' and external_reference=p_data->>'ref') then
   raise exception 'Exact local eBay reference required';
  end if;
  perform set_config('request.jwt.claim.sub',p_actor::text,true);
  saved:=public.command63_financial_save(local_id,(p_data->>'revision')::bigint,p_data->>'basis',(p_data->>'requestId')::uuid,p_data->'document');
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'finance-reconciliation',
   jsonb_build_object('orderId',local_id,'result',saved->>'outcome','revision',saved->'revision','fields',p_data->'fields'));
  return saved-'document';
 when 'review' then
  insert into marketplace116.activity(actor,env,action,data) values(p_actor,p_env,'review-decision',p_data);
  return 'true';
 else raise exception 'Unsupported action';
 end case;
end $function$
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

do $checks$ begin
 if (select orders_hash from pg_temp.nexus_provider_before) is distinct from (select md5(string_agg(to_jsonb(o)::text,',' order by id)) from public.orders o)
 or (select finance_hash from pg_temp.nexus_provider_before) is distinct from (select md5(string_agg(to_jsonb(f)::text,',' order by order_id)) from public.order_financial_records f)
 or (select evidence_hash from pg_temp.nexus_provider_before) is distinct from (select md5(string_agg(to_jsonb(e)::text,',' order by env,subject,transaction_id)) from marketplace116.financial_evidence e)
 or (select automation_hash from pg_temp.nexus_provider_before) is distinct from (select md5(string_agg(to_jsonb(a)::text,',' order by operation)) from marketplace116.automation a) then raise exception 'Existing row fingerprint changed';end if;
 if exists(select from pg_proc p where p.oid in ('public.marketplace116_server(uuid,text,text,jsonb)'::regprocedure,'public.marketplace116b_manual_sync(uuid,text,uuid,uuid,jsonb)'::regprocedure) and (has_function_privilege('anon',p.oid,'execute') or has_function_privilege('authenticated',p.oid,'execute') or not has_function_privilege('service_role',p.oid,'execute') or position('marketplace116.d4_stage' in pg_get_functiondef(p.oid))=0)) then raise exception 'Writer ACL or canonical stage mismatch';end if;
end $checks$;
