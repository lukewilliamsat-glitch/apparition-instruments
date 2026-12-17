-- Disable outbound first. Never discard pending intent evidence.
begin;
update marketplace116.automation set enabled=false,next_due=null,revision=revision+1 where operation in ('Dispatch','Listing stock');
delete from marketplace116a.capabilities where operation in ('Dispatch','Listing stock');
drop function public.nexus_authorize(uuid,text,text,int,int);
drop function public.nexus_outbound(uuid,text,text,jsonb);
drop function marketplace116a.outbound_rows(text,text);
CREATE OR REPLACE FUNCTION marketplace116a.claim_due(clock_at timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare found_job uuid; due marketplace116.automation%rowtype; stale record;
begin
 if not pg_try_advisory_xact_lock(hashtextextended('marketplace116a-schedule',0)) then return null;end if;
 for stale in update marketplace116a.jobs j set status='retry',finished_at=clock_at,code='Lease expired'
   where j.status in ('queued','running') and j.lease_until<=clock_at returning j.operation,j.id loop
  if stale.operation in ('Order import','Financial reconciliation') then
   perform marketplace116a.autonomy_halt(stale.operation,stale.id,'lease');
   continue;
  end if;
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
end $function$
;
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
end $function$
;
commit;
