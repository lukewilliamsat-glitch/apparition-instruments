begin;
set local lock_timeout='3s';

create table marketplace116a.manual_sync_runs(
 id uuid primary key default gen_random_uuid(), actor uuid not null, subject text not null,
 started_at timestamptz not null default now(), finished_at timestamptz,
 finance_from timestamptz, finance_next timestamptz, finance_gaps timestamptz[] not null default '{}',
 lease uuid, lease_until timestamptz
);
create table marketplace116a.manual_sync_orders(
 run_id uuid not null references marketplace116a.manual_sync_runs(id), order_id uuid not null,
 reference text not null, external_ref text, order_date date,
 provider jsonb, buyer_keys text[], outcome jsonb, finished_at timestamptz,
 request_id uuid not null default gen_random_uuid(), prepared jsonb,
 primary key(run_id,order_id)
);
create index manual_sync_order_history on marketplace116a.manual_sync_orders(order_id,finished_at desc);
create table marketplace116a.manual_sync_evidence(
 run_id uuid not null references marketplace116a.manual_sync_runs(id), tx_id text not null,
 provider_ref text not null, evidence jsonb not null, primary key(run_id,tx_id)
);
alter table marketplace116a.manual_sync_runs enable row level security;
alter table marketplace116a.manual_sync_orders enable row level security;
alter table marketplace116a.manual_sync_evidence enable row level security;
revoke all on marketplace116a.manual_sync_runs,marketplace116a.manual_sync_orders,marketplace116a.manual_sync_evidence from public,anon,authenticated,service_role;

create function marketplace116a.manual_sync_scope(p_subject text,p_data jsonb)
returns table(id uuid,reference text,external_reference text,order_date date,sync_state text,synchronised_at timestamptz)
language sql stable set search_path='' as $scope$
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
$scope$;
revoke all on function marketplace116a.manual_sync_scope(text,jsonb) from public,anon,authenticated,service_role;

create function public.marketplace116b_manual_sync(p_actor uuid,p_action text,p_run uuid default null,p_lease uuid default null,p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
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
  insert into marketplace116a.manual_sync_evidence(run_id,tx_id,provider_ref,evidence)
  select p_run,x->>'id',x->>'ref',x from jsonb_array_elements(p_data->'rows') x
   where x->>'id' is not null and exists(select 1 from marketplace116a.manual_sync_orders y where y.run_id=p_run and y.provider->>'ref'=x->>'ref')
  on conflict(run_id,tx_id) do nothing;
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
end $$;

revoke all on function public.marketplace116b_manual_sync(uuid,text,uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116b_manual_sync(uuid,text,uuid,uuid,jsonb) to service_role;
commit;
