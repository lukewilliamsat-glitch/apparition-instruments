-- Disposable PostgreSQL only, after the original VANGUARD fixture and plans.
-- Refuse to load into any other database.
do $$begin
 if current_database()<>'horizon_ci' then raise exception 'Fixture database required';end if;
end$$;
alter table marketplace116a.jobs add primary key(id),add column started_at timestamptz,add column finished_at timestamptz,add column code text;
alter table marketplace116.automation add primary key(operation),add column revision int default 1,add column failures int default 0,
 add column minutes int default 5,add column next_due timestamptz,add column last_success timestamptz,add column last_error text;
create table marketplace116.activity(actor uuid,env text,action text,data jsonb,at timestamptz default now());
create table public.admin_members(user_id uuid primary key);
create table marketplace116a.capabilities(operation text primary key,authorizer uuid);
create table marketplace116a.buyer_links(order_id uuid,identity_key text);
create index fixture_orders on marketplace116a.buyer_links(order_id);
create table marketplace116a.privacy_events(event_hash text primary key,identity_keys text[],matched_orders uuid[],outcome text,identity_secret uuid,schema_version text);
create index nexus_privacy_identity_overlap on marketplace116a.privacy_events using gin(identity_keys);
create index nexus_privacy_order_overlap on marketplace116a.privacy_events using gin(matched_orders);
create table public.order_financial_revisions(order_id uuid,revision bigint,actor_id uuid,request_id uuid,before_document jsonb,after_document jsonb,order_basis_hash text,recorded_at timestamptz default now(),primary key(order_id,revision),unique(actor_id,request_id));
create table public.order_financial_requests(actor_id uuid,request_id uuid,order_id uuid,result jsonb,primary key(actor_id,request_id));
create table ironclad69.order_average_cost();
create table ironclad69.batches();
create table ironclad69.receipts();
create table ironclad69.purchase_orders();
create table ironclad69.purchase_lines();
create table ironclad69.opening_evidence();
create table public.components();
create table public.assemblies();
create table public.inventory();
-- Only the canonical storage boundary is simulated. The exact production writer,
-- verifier, scheduler finish, identity checks and fee selection run unchanged.
create function public.command63_financial_save(o uuid,v bigint,b text,k uuid,d jsonb) returns jsonb language plpgsql as $$
declare a uuid:=current_setting('request.jwt.claim.sub')::uuid; prev jsonb; receipt jsonb;
begin
 select document into strict prev from public.order_financial_records where order_id=o and revision=v and order_basis_hash=b;
 receipt:=jsonb_build_object('orderId',o,'revision',v+1,'requestId',k,'document',d,'orderBasisHash',b,'outcome','committed');
 insert into public.order_financial_revisions(order_id,revision,actor_id,request_id,before_document,after_document,order_basis_hash) values(o,v+1,a,k,prev,d,b);
 insert into public.order_financial_requests values(a,k,o,receipt);
 update public.order_financial_records set revision=v+1,document=d where order_id=o;
 return receipt;
end$$;
drop function marketplace116a.privacy_order_clear(uuid);
drop function marketplace116a.autonomy_fee_plan(timestamptz);
drop function marketplace116a.autonomy_claimed(text);
drop function marketplace116.d4_is_ad(jsonb);
-- The original fixture uses check_function_bodies=off for unrelated boundaries.
-- Compile the exercised procedures against the augmented schema.
set check_function_bodies=on;
insert into marketplace116a.privacy_events
select md5(i::text),array[repeat(md5('a'||i),2),repeat(md5('b'||i),2),repeat(md5('c'||i),2)],'{}','pending_review',gen_random_uuid(),'1.0'
from generate_series(1,26000) i;
analyze marketplace116a.privacy_events;
insert into public.admin_members values(gen_random_uuid());
insert into marketplace116a.capabilities select op,user_id from public.admin_members cross join unnest(array['Financial reconciliation','Order import','Order retrieval']) op;
insert into marketplace116.automation(operation,enabled) select operation,true from marketplace116a.capabilities;
insert into marketplace116.connection values('production','fixture',now()+interval '1 day');
insert into public.orders select md5('fixture-'||i)::uuid,'DEMO-'||i,'synthetic-'||i,current_date-1,'EBAY','GBP','paid','completed',0,'[]',500,500,0 from generate_series(1,100) i;
insert into marketplace116.link select id,'production','fixture',external_reference from public.orders;
insert into marketplace116a.buyer_links select id,repeat(md5(n||reference),2) from public.orders cross join unnest(array['one','two','three']) n;
insert into public.order_financial_records
select id,1,'fixture',jsonb_build_object('currency','GBP','feesComplete',false,
 'fees','[{"id":"market","category":"marketplace","direction":"charge","method":"fixed","state":"unknown","includes":[]}]'::jsonb,
 'lines','[{"id":"line-0","costState":"unknown"}]'::jsonb,
 'costs','{"packaging":{"state":"unknown"},"shipping":{"state":"unknown"}}'::jsonb) from public.orders;
insert into marketplace116.financial_evidence
select 'production','fixture','SALE-'||reference,jsonb_build_object('ref',external_reference,'id','SALE-'||reference,'type','Transaction fees','kind','SALE','direction','CREDIT','amount',134,'status','FUNDS_ON_HOLD'),now(),'verified',now() from public.orders where reference in ('DEMO-1','DEMO-2');
insert into marketplace116.financial_evidence
select 'production','fixture','AD-'||reference,jsonb_build_object('ref',external_reference,'id','AD-'||reference,'type','Ad fee','feeType','AD_FEE','kind','NON_SALE_CHARGE','direction','DEBIT','amount',43,'status','PAYOUT'),now(),'verified',now() from public.orders where reference='DEMO-1';
insert into quartermaster79.historical_packaging select id,'[]',10,'estimated','accounted',91,'fixture',gen_random_uuid(),now() from public.orders where reference='DEMO-1';
