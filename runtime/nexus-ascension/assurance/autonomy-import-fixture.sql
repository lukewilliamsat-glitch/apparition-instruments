-- Isolated synthetic fixture only. Existing HARMONY transaction is represented by a seam.
create role anon;create role authenticated;create role service_role;
create schema marketplace116;create schema marketplace116a;
create table public.admin_members(user_id uuid primary key);
create table marketplace116a.jobs(id uuid primary key,operation text,status text,lease_until timestamptz);
create table marketplace116.automation(operation text primary key,enabled boolean);
create table marketplace116a.capabilities(operation text primary key,authorizer uuid);
create table marketplace116.connection(env text primary key,subject text,expires_at timestamptz);
create table marketplace116.catalogue(listing text,sku text,target text);
create table marketplace116.mapping(env text,subject text,listing text,sku text,active boolean);
create table marketplace116a.privacy_events(outcome text);
create table marketplace116.activity(actor uuid,env text,action text,data jsonb);
create table public.fixture_attempts(id uuid primary key,actor uuid,subject text,ref text,stock text,state text default 'pending');
create table public.fixture_tickets(id uuid primary key,actor uuid,subject text,proof jsonb);
create table public.fixture_orders(ref text primary key,stock_deductions int,finance_saves int);
create function public.fid(n int) returns uuid language sql immutable as $$select ('00000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid$$;
create function public.marketplace116c_import_attempts(p_actor uuid,p_subject text,p_action text,p_rows jsonb,p_id uuid,p_code text) returns jsonb language plpgsql as $$
declare r public.fixture_attempts%rowtype;x jsonb:=p_rows->0;
begin
 if p_action<>'open' or p_actor::text is distinct from current_setting('request.jwt.claim.sub',true) or x->>'stock'<>'deduct' then raise exception 'Invalid delegation';end if;
 insert into public.fixture_attempts(id,actor,subject,ref,stock) values((x->>'requestId')::uuid,p_actor,p_subject,x->>'ref',x->>'stock') on conflict do nothing;
 select * into r from public.fixture_attempts where id=(x->>'requestId')::uuid;
 if r.actor<>p_actor or r.subject<>p_subject or r.ref<>x->>'ref' then raise exception 'Attempt identity';end if;
 return jsonb_build_array(jsonb_build_object('requestId',r.id,'state',r.state));
end $$;
create function public.marketplace116b_stage_commercial(p_actor uuid,p_id uuid,p_subject text,p_proof jsonb) returns boolean language plpgsql as $$
begin
 insert into public.fixture_tickets values(p_id,p_actor,p_subject,p_proof);
 return true;
end $$;
create function public.marketplace116c_commit_import(p_attempt uuid,p_ticket uuid) returns jsonb language plpgsql as $$
declare a public.fixture_attempts%rowtype;t public.fixture_tickets%rowtype;outcome text;
begin
 select * into a from public.fixture_attempts where id=p_attempt;
 select * into t from public.fixture_tickets where id=p_ticket;
 if a.actor<>t.actor or a.actor::text is distinct from current_setting('request.jwt.claim.sub',true) or a.subject<>t.subject or a.ref<>t.proof#>>'{order,externalReference}' or a.id::text<>t.proof#>>'{order,requestId}' or a.stock<>'deduct' then raise exception 'Ticket identity';end if;
 if a.ref='FAIL' then raise exception 'Synthetic transaction interruption';end if;
 insert into public.fixture_orders values(a.ref,1,1) on conflict do nothing;
 outcome:=case when found then 'imported' else 'existing' end;
 update public.fixture_attempts set state=outcome where id=p_attempt;
 delete from public.fixture_tickets where id=p_ticket;
 return jsonb_build_object('state',outcome);
end $$;
insert into public.admin_members values(public.fid(1));
insert into marketplace116.automation values('Order import',true),('Order retrieval',true);
insert into marketplace116a.capabilities values('Order import',public.fid(1));
insert into marketplace116.connection values('production','fixture-seller',now()+interval '1 day');
insert into marketplace116.catalogue values('123456','SKU','COMP');
insert into marketplace116a.jobs values(public.fid(10),'Order import','running',now()+interval '3 minutes'),(public.fid(11),'Order import','running',now()+interval '3 minutes'),(public.fid(12),'Order retrieval','running',now()+interval '3 minutes'),(public.fid(13),'Order import','running',now()-interval '1 second');
create function public.fixture_proof(job uuid,ref text) returns jsonb language sql as $$
 select jsonb_build_object('mode','new','refund',0,'dispatch','{}'::jsonb,'keys',jsonb_build_array(repeat('a',64)),
 'order',jsonb_build_object('channel','EBAY','externalReference',ref,'orderDate',((now() at time zone 'Europe/London')::date)::text,'requestId',md5('autonomy-import:'||job::text||':'||ref)::uuid),
 'document',jsonb_build_object('feesComplete',false))
$$;
create function public.fixture_import(job uuid,ref text,subject text default 'fixture-seller',catalogue jsonb default '[{"listing":"123456","sku":"SKU","target":"COMP"}]') returns jsonb language plpgsql as $fixture$
begin return public.marketplace116a_autonomy_import(job,subject,now(),now(),public.fixture_proof(job,ref),catalogue,'[]'::jsonb);end
$fixture$;
