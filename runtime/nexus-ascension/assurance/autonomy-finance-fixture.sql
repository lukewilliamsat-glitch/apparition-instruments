-- Synthetic PostgreSQL only; never run this fixture in production.
create role anon;create role authenticated;create role service_role;
create schema marketplace116;create schema marketplace116a;create schema watchtower_b;
create table public.orders(id uuid primary key,sales_channel text,currency text,payment_status text,refunded_pence bigint,external_reference text,order_date date,basis text);
create table public.order_financial_records(order_id uuid primary key,revision bigint,order_basis_hash text,document jsonb);
create table public.admin_members(user_id uuid primary key);
create table marketplace116.connection(env text primary key,subject text,expires_at timestamptz);
create table marketplace116.link(env text,subject text,ref text,order_id uuid unique,primary key(env,subject,ref));
create table marketplace116.financial_evidence(env text,subject text,transaction_id text,source jsonb,attribution_state text,observed_at timestamptz,primary key(env,subject,transaction_id));
create table marketplace116.automation(operation text primary key,enabled boolean);
create table marketplace116a.capabilities(operation text primary key,authorizer uuid);
create table marketplace116a.jobs(id uuid primary key,operation text,status text,lease_until timestamptz);
create table marketplace116a.order_archive(order_id uuid primary key);
create table watchtower_b.test_orders(order_id uuid primary key);
create table marketplace116a.privacy_events(outcome text,matched_orders uuid[]);
create table marketplace116.activity(actor uuid,env text,action text,data jsonb);
create table public.fixture_saves(request_id uuid primary key,order_id uuid,actor uuid);
create function public.command63_finance_basis(o public.orders) returns text language sql stable as $$select o.basis$$;
-- Save seam: verifies delegated identity, optimistic revision/basis and exact
-- unchanged non-fee fields. The real command's earlier regression is separate.
create function public.command63_financial_save(p_order_id uuid,p_expected_revision bigint,p_order_basis_hash text,p_request_id uuid,p_document jsonb) returns jsonb language plpgsql as $$
declare f public.order_financial_records%rowtype;a uuid;
begin
 a:=current_setting('request.jwt.claim.sub',true)::uuid;
 if not exists(select from public.admin_members where user_id=a) then raise exception 'Admin';end if;
 select * into f from public.order_financial_records where order_id=p_order_id for update;
 if f.revision<>p_expected_revision or f.order_basis_hash<>p_order_basis_hash then return '{"outcome":"conflict"}';end if;
 if (f.document-'fees') is distinct from (p_document-'fees') or f.document#>'{fees,1}' is distinct from p_document#>'{fees,1}' then raise exception 'Unexpected change';end if;
 insert into public.fixture_saves values(p_request_id,p_order_id,a);
 update public.order_financial_records set revision=revision+1,document=p_document where order_id=p_order_id;
 return '{"outcome":"committed"}';
end $$;
create function public.fid(n int) returns uuid language sql immutable as $$select ('00000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid$$;
insert into public.admin_members values(public.fid(99));
insert into marketplace116.connection values('production','fixture-seller',now()+interval '1 day');
insert into marketplace116.automation values('Financial reconciliation',true),('Order retrieval',true);
insert into marketplace116a.capabilities values('Financial reconciliation',public.fid(99));
insert into marketplace116a.jobs values(public.fid(100),'Financial reconciliation','running',now()+interval '3 minutes'),(public.fid(101),'Financial reconciliation','running',now()-interval '1 second'),(public.fid(102),'Order retrieval','running',now()+interval '3 minutes');
insert into public.orders select public.fid(n),'EBAY','GBP','paid',0,'REF-'||n,current_date,repeat('a',64) from generate_series(1,12) n;
insert into public.order_financial_records select id,1,basis,'{"currency":"GBP","feesComplete":false,"costs":{"shipping":{"minor":91}},"lines":[{"productId":"fixture"}],"fees":[{"id":"fee","category":"marketplace","state":"unknown","direction":"charge","method":"fixed","actualMinor":null,"amountMinor":null,"includes":[]},{"id":"ad","category":"advertising","state":"confirmed","actualMinor":24}]}'::jsonb from public.orders;
insert into marketplace116.link select 'production','fixture-seller',external_reference,id from public.orders;
insert into marketplace116.financial_evidence select 'production','fixture-seller','TX-'||n,jsonb_build_object('id','TX-'||n,'ref','REF-'||n,'type','Transaction fees','kind','SALE','direction','CREDIT','amount',case when n=12 then 0 else 89 end),'legacy',now() from generate_series(1,12)n;
update public.order_financial_records set document=jsonb_set(jsonb_set(document,'{fees,0,state}','"confirmed"'),'{fees,0,actualMinor}','99') where order_id=public.fid(2);
update marketplace116.link set subject='other-seller' where order_id=public.fid(3);
insert into marketplace116.financial_evidence values('production','fixture-seller','TX-4-other','{"id":"TX-4-other","ref":"REF-4","type":"Transaction fees","kind":"SALE","direction":"CREDIT","amount":99}','legacy',now());
update marketplace116.financial_evidence set observed_at=now()-interval '21 minutes' where transaction_id='TX-5';
update public.orders set refunded_pence=10 where id=public.fid(6);
insert into marketplace116a.order_archive values(public.fid(7));
insert into watchtower_b.test_orders values(public.fid(8));
update marketplace116.financial_evidence set attribution_state='conflict' where transaction_id='TX-9';
update public.order_financial_records set document=jsonb_set(document,'{fees,1,includes}','["marketplace"]') where order_id=public.fid(10);
update public.order_financial_records set order_basis_hash=repeat('b',64) where order_id=public.fid(11);
