-- Isolated synthetic fixture for local activation. Exact settings definition
-- is installed from the previously accepted scheduler candidate.
create role anon;create role authenticated;create role service_role;
create schema marketplace116;create schema marketplace116a;
create table public.admin_members(user_id uuid primary key);
create table marketplace116.connection(env text primary key,subject text,seller text,expires_at timestamptz);
create table marketplace116.automation(operation text primary key,enabled boolean,minutes integer,revision integer,next_due timestamptz,last_success timestamptz,failures integer,last_error text);
create table marketplace116a.capabilities(operation text primary key,authorizer uuid,provider_verified_at timestamptz,evidence text);
create table marketplace116a.jobs(id uuid primary key,operation text,due_at timestamptz,lease_until timestamptz,status text,started_at timestamptz,finished_at timestamptz,code text);
create table marketplace116a.privacy_events(outcome text);
create table marketplace116.activity(actor uuid,env text,action text,data jsonb,at timestamptz default now());
create table marketplace116.mapping(id uuid);
create function public.fid(n int) returns uuid language sql immutable as $fixture$select ('00000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid$fixture$;
insert into public.admin_members values(public.fid(1));
insert into marketplace116.connection values('production','fixture-seller','fixture-seller',now()+interval '1 day');
insert into marketplace116.automation values
('Order retrieval',true,60,1,now()+interval '1 hour',now()-interval '1 minute',0,null),
('Financial retrieval',true,60,1,now()+interval '1 hour',now()-interval '2 minutes',0,null),
('Order import',false,60,1,null,null,0,null),
('Financial reconciliation',false,60,1,null,null,0,null),
('Listing stock',false,60,1,null,null,0,null);
insert into marketplace116a.capabilities values('Order retrieval',public.fid(1),now()-interval '1 day','prior verified proof'),('Financial retrieval',public.fid(1),now()-interval '1 day','prior verified proof');
insert into marketplace116a.jobs values
(public.fid(10),'Order retrieval',now()-interval '2 minutes',now()+interval '1 minute','succeeded',now()-interval '2 minutes',now()-interval '1 minute','OK'),
(public.fid(11),'Financial retrieval',now()-interval '3 minutes',now(),'succeeded',now()-interval '3 minutes',now()-interval '2 minutes','OK');
insert into marketplace116.activity(actor,env,action,data,at) values(public.fid(1),'production','seller-consent','{}',now()-interval '1 day');

-- Match the production job finish transaction's exact timestamp equality.
update marketplace116.automation a set last_success=j.finished_at from marketplace116a.jobs j where a.operation=j.operation;
