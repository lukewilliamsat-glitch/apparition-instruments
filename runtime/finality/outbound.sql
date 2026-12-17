-- Both operations remain off until explicitly enabled through signed-in Settings.
do $$
begin
 if md5(pg_get_functiondef('marketplace116a.claim_due(timestamptz)'::regprocedure)) <> 'cdcc494d28ede86e4b63ee38f31a411a'
 or exists(select from marketplace116.automation where operation in ('Listing stock','Dispatch') and enabled)
 or exists(select from marketplace116a.capabilities where operation in ('Listing stock','Dispatch')) then raise exception 'Outbound baseline changed';end if;
end $$;

create table marketplace116a.provider_intent(
 id uuid primary key default gen_random_uuid(),
 job uuid not null references marketplace116a.jobs(id),
 operation text not null check(operation in ('Dispatch','Listing stock')),
 subject text not null, item text not null, revision text not null,
 quantity integer, attempted_at timestamptz not null default clock_timestamp(),
 confirmed_at timestamptz, receipt text,
 unique(job,item)
);
alter table marketplace116a.provider_intent enable row level security;
revoke all on marketplace116a.provider_intent from public,anon,authenticated,service_role;
create unique index provider_once on marketplace116a.provider_intent(subject,operation,item)
 where confirmed_at is null or operation='Dispatch';

create function public.nexus_authorize(p_actor uuid,p_subject text,p_operation text,p_minutes int,p_revision int)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='2s' as $$
declare a marketplace116.automation%rowtype;
begin
 if p_operation is null or p_operation not in ('Dispatch','Listing stock') or p_minutes is null or p_minutes not in (5,10,15,30,60)
 or not exists(select from public.admin_members where user_id=p_actor)
 or not exists(select from marketplace116.connection where env='production' and subject=p_subject and expires_at>now())
 or not marketplace116a.privacy_scope_ready()
 or not exists(select from marketplace116.automation where operation='Order import' and enabled and failures=0 and last_success>now()-interval '20 minutes')
 then raise exception 'Verified seller, active importer and admin required' using errcode='42501';end if;
 update marketplace116.automation set enabled=true,minutes=p_minutes,revision=revision+1,next_due=now()+make_interval(mins=>p_minutes),failures=0,last_error=null
 where operation=p_operation and revision=p_revision returning * into a;
 if not found or exists(select from marketplace116a.jobs where operation=p_operation and status in ('queued','running')) then raise exception 'Refresh settings' using errcode='40001';end if;
 insert into marketplace116a.capabilities(operation,authorizer,provider_verified_at,evidence)
 values(p_operation,p_actor,now(),'NEXUS verified seller scope '||md5(p_subject))
 on conflict(operation) do update set authorizer=excluded.authorizer,provider_verified_at=excluded.provider_verified_at,evidence=excluded.evidence;
 insert into marketplace116.activity(actor,env,action,data) values(p_actor,'production','automation-setting',jsonb_build_object('operation',p_operation,'enabled',true,'interval',p_minutes,'revision',a.revision));
 return to_jsonb(a);
end $$;
revoke all on function public.nexus_authorize(uuid,text,text,int,int) from public,anon,authenticated;
grant execute on function public.nexus_authorize(uuid,text,text,int,int) to service_role;

create function marketplace116a.outbound_rows(op text,seller text) returns setof jsonb language plpgsql stable set search_path='' as $$
begin
 if op='Listing stock' then
  return query
  select jsonb_build_object('key',c.listing||':'||c.sku,'listing',c.listing,'sku',c.sku,'target',c.target,
   'units',c.units,'variation',c.variation,'quantity',floor(r.available_units::numeric/c.units)::int,
   'revision',md5(to_jsonb(c)::text||r.available_units::text||i.updated_at::text))
  from marketplace116a.autonomy_stock_readiness(now()) r join marketplace116.catalogue c using(listing,sku)
  join public.inventory i on i.component_id=c.target
  where r.available_units between 0 and 999999 and (c.units=1 and coalesce(c.issue,'')='' or
    c.units=2 and c.listing='128216323533' and c.sku='AI-CAP-CDE-225P-473J-M02' and c.target='cde-047')
   and not ('inactive-component'=any(r.blockers))
   and not exists(select from marketplace116.mapping m where m.env='production' and m.subject=seller and m.listing=c.listing and lower(m.sku)=lower(c.sku))
   and not exists(select from marketplace116.catalogue c2 where c2.listing=c.listing and lower(c2.sku)=lower(c.sku) and c2.sku<>c.sku)
  order by c.listing,c.sku;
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
end $$;
revoke all on function marketplace116a.outbound_rows(text,text) from public,anon,authenticated,service_role;

create function public.nexus_outbound(p_job uuid,p_subject text,p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='12s' set lock_timeout='2s' as $$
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
  insert into marketplace116.activity(actor,env,action,data) values(actor,'production','nexus-outbound',jsonb_build_object('operation',op,'job',p_job,'examined',(p_data->>'examined')::int,'confirmed',(p_data->>'confirmed')::int,'held',(p_data->>'held')::int));
  return 'true';
 end if;
 if p_action='attempt' then
  if op='Listing stock' then
   perform 1 from public.inventory where component_id=p_data->>'target' for share;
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
end $$;
revoke all on function public.nexus_outbound(uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.nexus_outbound(uuid,text,text,jsonb) to service_role;

do $$
declare src text:=pg_get_functiondef('marketplace116a.claim_due(timestamptz)'::regprocedure);
begin
 execute replace(src,'''Financial reconciliation'',''Order import'') and a.next_due','''Financial reconciliation'',''Order import'',''Dispatch'',''Listing stock'') and a.next_due');
 if position('Listing stock' in pg_get_functiondef('marketplace116a.claim_due(timestamptz)'::regprocedure))=0 then raise exception 'Scheduling guard';end if;
end $$;

-- Count the interval from the scheduled minute, without replaying missed runs.
do $$
declare src text:=pg_get_functiondef('public.marketplace116a_job(uuid,text,text)'::regprocedure);
begin
 if md5(src)<>'81b53bd7e54dfcf692f42cd59b3a3164' then raise exception 'Job function changed';end if;
 src:=replace(src,'next_due=case when enabled then now()+make_interval','next_due=case when enabled and success and operation in (''Order import'',''Financial reconciliation'',''Listing stock'',''Dispatch'') then greatest(date_trunc(''minute'',now())+interval ''1 minute'',date_trunc(''minute'',j.started_at)+make_interval(mins=>minutes)) when enabled then now()+make_interval');
 if position('date_trunc' in src)=0 then raise exception 'Cadence baseline changed';end if;
 execute src;
end $$;
