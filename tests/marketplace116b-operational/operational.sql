begin;
set local lock_timeout='3s';
do $$
begin
 if not exists(select 1 from vault.secrets where name='marketplace116a_scheduler_key') then
  perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'marketplace116a_scheduler_key','Marketplace private scheduler authentication');
 end if;
end $$;

create table marketplace116a.operational_runs(
 id uuid primary key default gen_random_uuid(),
 actor uuid not null,
 queued_at timestamptz not null default now(),
 started_at timestamptz, finished_at timestamptz,
 report jsonb check(report is null or octet_length(report::text)<=24000)
);
alter table marketplace116a.operational_runs enable row level security;
revoke all on marketplace116a.operational_runs from public,anon,authenticated,service_role;

create table marketplace116a.finance_signing(
 slot boolean primary key default true check(slot),
 key_secret uuid,
 expires_at timestamptz,
 last_attempt timestamptz
);
insert into marketplace116a.finance_signing default values;
alter table marketplace116a.finance_signing enable row level security;
revoke all on marketplace116a.finance_signing from public,anon,authenticated,service_role;

create function public.marketplace116b_operational(p_action text,p_run uuid default null,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
declare value text; actor_id uuid; row marketplace116a.finance_signing%rowtype; expires timestamptz;
begin
 if p_action='scheduler-hash' then
  select decrypted_secret into value from vault.decrypted_secrets where name='marketplace116a_scheduler_key';
  return to_jsonb(encode(extensions.digest(value,'sha256'),'hex'));
 elsif p_action='take' then
  update marketplace116a.operational_runs r set started_at=clock_timestamp()
   where r.id=p_run and r.started_at is null and r.queued_at>now()-interval '5 minutes'
    and exists(select 1 from public.admin_members m where m.user_id=r.actor)
    and exists(select 1 from marketplace116.connection c where c.env='production' and c.subject is not null and c.expires_at>now())
   returning r.actor into actor_id;
  return to_jsonb(actor_id);
 elsif p_action='finish' then
  update marketplace116a.operational_runs set finished_at=now(),report=p_payload
   where id=p_run and started_at is not null and finished_at is null;
  return to_jsonb(found);
 elsif p_action='privacy-triage' then
  if not exists(select 1 from public.admin_members where user_id=(p_payload->>'actor')::uuid) then
   raise exception 'Admin access required' using errcode='42501';
  end if;
  return (
   with pending as (
    select e.arrived_at,case when cardinality(e.matched_orders)>0 or exists(
     select 1 from marketplace116a.buyer_links b where b.identity_key=any(e.identity_keys)
    ) then 'order-evidence' when cardinality(e.identity_keys)<2 then 'thin-identity' else 'no-linked-evidence' end as category
    from marketplace116a.privacy_events e where e.outcome='pending_review'
   )
   select jsonb_build_object('policy','116B private triage v1','oldest',min(arrived_at),'pending',count(*),
    'hasOrderEvidence',count(*) filter(where category='order-evidence'),
    'thinIdentity',count(*) filter(where category='thin-identity'),
    'unlinkedCoverageIncomplete',count(*) filter(where category='no-linked-evidence'),
    'legacyOrdersWithoutAccountEvidence',(select count(*) from public.orders o where upper(o.sales_channel)='EBAY'
     and not exists(select 1 from marketplace116a.buyer_links b where b.order_id=o.id)))
   from pending
  );
 elsif p_action='key-status' then
  return jsonb_build_object('expiresAt',(select expires_at from marketplace116a.finance_signing where slot));
 elsif p_action='key-read' then
  select v.decrypted_secret into value from marketplace116a.finance_signing k
   join vault.decrypted_secrets v on v.id=k.key_secret where k.slot and k.expires_at>now();
  return case when value is null then null else value::jsonb end;
 elsif p_action='key-reserve' then
  update marketplace116a.finance_signing set last_attempt=now()
   where slot and (expires_at is null or expires_at<now()+interval '30 days') and
    (last_attempt is null or last_attempt<now()-interval '1 day');
  return to_jsonb(found);
 elsif p_action='key-store' then
  expires:=to_timestamp((p_payload->>'expiresAt')::bigint/1000.0);
  if expires<=now()+interval '30 days' or expires>now()+interval '4 years'
    or octet_length(p_payload::text)>20000 or not (p_payload ?& array['privateKeyPem','jwe','expiresAt']) then
   raise exception 'Invalid Finance key envelope';
  end if;
  select * into row from marketplace116a.finance_signing where slot for update;
  if row.last_attempt is null or row.last_attempt<now()-interval '5 minutes' or coalesce(row.expires_at,'-infinity')>=expires then
   raise exception 'Finance key reservation has expired';
  end if;
  if row.key_secret is null then
   row.key_secret:=vault.create_secret(p_payload::text,'marketplace116b_finance_signing','eBay UK Finance signing material');
  else
   perform vault.update_secret(row.key_secret,p_payload::text);
  end if;
  update marketplace116a.finance_signing set key_secret=row.key_secret,expires_at=expires where slot;
  return 'true'::jsonb;
 end if;
 raise exception 'Unsupported Marketplace operational action';
end $$;
revoke all on function public.marketplace116b_operational(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116b_operational(text,uuid,jsonb) to service_role;
commit;
