-- CI-only database. Stub the clock configuration and capability service; no network.
create schema marketplace116;
create schema marketplace116a;
create schema cron;
do $$begin
 if not exists(select from pg_roles where rolname='anon') then create role anon; end if;
 if not exists(select from pg_roles where rolname='authenticated') then create role authenticated; end if;
end$$;
create table cron.job(jobid bigint primary key,jobname text,command text,username text,active boolean,schedule text);
insert into cron.job values(1,'marketplace116a-due','select marketplace116a.tick()',current_user,true,'* * * * *'),
 (2,'other','unrelated',current_user,true,'* * * * *');
create function cron.alter_job(job_id bigint,schedule text) returns void language sql as $$
 update cron.job set schedule=$2 where jobid=$1
$$;
create table public.admin_members(user_id uuid primary key);
insert into public.admin_members values(gen_random_uuid());
create table marketplace116.automation(operation text primary key,enabled bool,minutes int,revision int,
 last_success timestamptz,last_error text,next_due timestamptz,failures int);
create table marketplace116a.capabilities(operation text primary key,authorizer uuid,provider_verified_at timestamptz,evidence text);
create table marketplace116.connection(env text,subject text,expires_at timestamptz);
create table marketplace116a.jobs(id uuid primary key default gen_random_uuid(),operation text references marketplace116.automation,
 due_at timestamptz,lease_until timestamptz,started_at timestamptz,finished_at timestamptz,status text,code text,unique(operation,due_at));
create table marketplace116.activity(actor uuid,env text,action text,data jsonb,at timestamptz default now());
create table marketplace116a.privacy_events(hold boolean);
create table marketplace116a.provider_intent(job uuid,confirmed_at timestamptz);
create table marketplace116.financial_evidence(attribution_state text);
create table marketplace116a.import_attempts(state text);
create function marketplace116a.privacy_scope_ready() returns boolean language sql as $$
 select not exists(select from marketplace116a.privacy_events where hold)
$$;
create function public.marketplace116a_admin(p_actor uuid,p_env text,p_action text,p_data jsonb) returns jsonb language plpgsql as $$
declare r marketplace116.automation%rowtype;
begin
 if p_env<>'production' or p_action<>'settings' or not exists(select from public.admin_members where user_id=p_actor)
 or not marketplace116a.privacy_scope_ready() then raise exception 'Invalid request';end if;
 update marketplace116.automation a set enabled=(p_data->>'enabled')::boolean,minutes=(p_data->>'minutes')::int,
  revision=revision+1,next_due=now()+make_interval(mins=>(p_data->>'minutes')::int)
 where operation=p_data->>'operation' and revision=(p_data->>'revision')::int returning * into strict r;
 insert into marketplace116.activity values(p_actor,p_env,'automation-setting',p_data,now());
 return to_jsonb(r);
end$$;
create function public.seed_scheduler() returns void language plpgsql as $$
begin
 truncate marketplace116a.jobs,marketplace116.automation,marketplace116.activity,marketplace116.connection,
  marketplace116a.privacy_events,marketplace116a.provider_intent,marketplace116a.capabilities,marketplace116.financial_evidence,marketplace116a.import_attempts;
 insert into marketplace116.connection values('production','test-seller',now()+interval '3 days');
 insert into marketplace116.automation
  select op,true,5,4,now()-interval '2 minutes',null,now()-interval '1 second',0
  from unnest(array['Order retrieval','Order import','Financial retrieval','Financial reconciliation','Listing stock','Dispatch']) op;
 insert into marketplace116a.capabilities select operation,user_id,now(),'NEXUS verified seller scope '||md5('test-seller')
  from marketplace116.automation,public.admin_members;
end$$;
