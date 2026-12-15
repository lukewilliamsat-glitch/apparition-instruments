-- Disposable synthetic fixture only. No live data or credentials.
CREATE SCHEMA marketplace116;
CREATE SCHEMA marketplace116a;
CREATE SCHEMA watchtower_b;
CREATE TABLE public.orders(id uuid PRIMARY KEY,sales_channel text,currency text,payment_status text,refunded_pence bigint,external_reference text,order_date date);
CREATE TABLE public.order_financial_records(order_id uuid,revision bigint,order_basis_hash text,document jsonb);
CREATE FUNCTION public.command63_finance_basis(public.orders) RETURNS text LANGUAGE sql IMMUTABLE AS $$SELECT 'fixture-basis'::text$$;
CREATE TABLE public.admin_members(user_id uuid PRIMARY KEY);
CREATE TABLE public.components(id text,name text,sku text,category text);
CREATE TABLE public.assemblies(id text,name text,sku text,kind text);
CREATE TABLE marketplace116.link(order_id uuid,env text,ref text,subject text);
CREATE TABLE marketplace116.connection(env text,subject text,expires_at timestamptz);
CREATE TABLE marketplace116.financial_evidence(env text,subject text,source jsonb,transaction_id text,attribution_state text,observed_at timestamptz);
CREATE TABLE marketplace116.automation(operation text PRIMARY KEY,enabled boolean,revision int,minutes int,last_success timestamptz,failures int);
CREATE TABLE marketplace116.activity(actor uuid,env text,action text,data jsonb,at timestamptz DEFAULT now());
CREATE TABLE marketplace116.mapping(env text,subject text,kind text,target text);
CREATE TABLE marketplace116.catalogue(listing text,sku text,target text);
CREATE TABLE marketplace116a.order_archive(order_id uuid);
CREATE TABLE watchtower_b.test_orders(order_id uuid);
CREATE TABLE marketplace116a.privacy_events(outcome text,matched_orders uuid[]);
CREATE TABLE marketplace116a.capabilities(operation text,authorizer uuid,provider_verified_at timestamptz,evidence text);
CREATE TABLE marketplace116a.jobs(id uuid PRIMARY KEY,operation text,status text,lease_until timestamptz,code text,finished_at timestamptz);
CREATE TABLE marketplace116a.issues(env text,subject text,closed_at timestamptz,seen_at timestamptz);
-- Dependency doubles are deliberately NOT commercial implementation evidence.
CREATE FUNCTION public.command63_financial_save(uuid,bigint,text,uuid,jsonb) RETURNS jsonb LANGUAGE sql AS $$SELECT '{"outcome":"committed"}'::jsonb$$;
CREATE FUNCTION public.marketplace116c_import_attempts(uuid,text,text,jsonb,uuid,text) RETURNS jsonb LANGUAGE sql AS $$SELECT '[{"state":"existing"}]'::jsonb$$;
INSERT INTO public.admin_members VALUES ('00000000-0000-4000-8000-000000000001');
INSERT INTO marketplace116.connection VALUES ('production','fixture-seller',now()+interval '1 day');
INSERT INTO marketplace116.automation VALUES ('Order import',true,1,5,null,0),('Financial reconciliation',true,1,5,null,0);
INSERT INTO marketplace116a.capabilities VALUES ('Order import','00000000-0000-4000-8000-000000000001',now(),'fixture'),('Financial reconciliation','00000000-0000-4000-8000-000000000001',now(),'fixture');
INSERT INTO marketplace116a.jobs VALUES ('00000000-0000-4000-8000-000000000002','Order import','running',now()+interval '1 hour',null,null),('00000000-0000-4000-8000-000000000003','Financial reconciliation','running',now()+interval '1 hour',null,null);
INSERT INTO public.orders VALUES ('00000000-0000-4000-8000-000000000004','EBAY','GBP','paid',0,'fixture-order',current_date);
INSERT INTO public.order_financial_records VALUES ('00000000-0000-4000-8000-000000000004',1,'fixture-basis','{"currency":"GBP","fees":[{"id":"fixture-fee","category":"marketplace","state":"unknown","direction":"charge","method":"fixed","includes":[]}]}');
INSERT INTO marketplace116.link VALUES ('00000000-0000-4000-8000-000000000004','production','fixture-order','fixture-seller');
INSERT INTO marketplace116.financial_evidence VALUES ('production','fixture-seller','{"ref":"fixture-order","amount":24,"type":"Transaction fees","kind":"SALE","direction":"CREDIT","id":"fixture-fee"}','fixture-fee','verified',now());

-- Full settings and initial activation fixture uses the actual admin settings routine.
ALTER TABLE marketplace116.automation ADD COLUMN next_due timestamptz;
