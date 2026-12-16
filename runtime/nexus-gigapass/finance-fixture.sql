\set ON_ERROR_STOP on
BEGIN;
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA marketplace116; CREATE SCHEMA marketplace116a; CREATE SCHEMA ironclad69; CREATE SCHEMA quartermaster79; CREATE SCHEMA watchtower_b;
CREATE TABLE public.admin_members(user_id uuid PRIMARY KEY);
CREATE TABLE public.orders(id uuid PRIMARY KEY,sales_channel text,currency text,payment_status text,refunded_pence bigint,external_reference text,order_date date);
CREATE TABLE public.order_financial_records(order_id uuid PRIMARY KEY,revision bigint,order_basis_hash text,document jsonb);
CREATE TABLE marketplace116.connection(env text,subject text,expires_at timestamptz);
CREATE TABLE marketplace116.link(order_id uuid,env text,subject text,ref text);
CREATE TABLE marketplace116.financial_evidence(id int);
CREATE TABLE marketplace116.activity(actor uuid,env text,action text,data jsonb);
CREATE TABLE marketplace116.automation(operation text,enabled boolean);
CREATE TABLE marketplace116a.jobs(id uuid PRIMARY KEY,operation text,status text,lease_until timestamptz);
CREATE TABLE marketplace116a.capabilities(operation text,authorizer uuid);
CREATE TABLE marketplace116a.order_archive(order_id uuid);
CREATE TABLE marketplace116a.buyer_links(order_id uuid,identity_key text);
CREATE TABLE marketplace116a.privacy_events(outcome text,matched_orders uuid[]);
CREATE TABLE watchtower_b.test_orders(order_id uuid);
CREATE TABLE ironclad69.order_average_cost(id int);CREATE TABLE ironclad69.batches(id int);CREATE TABLE ironclad69.receipts(id int);CREATE TABLE ironclad69.purchase_orders(id int);CREATE TABLE ironclad69.purchase_lines(id int);CREATE TABLE ironclad69.opening_evidence(id int);
CREATE TABLE public.components(id text);CREATE TABLE public.assemblies(id text);CREATE TABLE public.inventory(id int);
CREATE TABLE quartermaster79.packing(id int);CREATE TABLE quartermaster79.postage_evidence(id int);CREATE TABLE quartermaster79.historical_packaging(id int);
CREATE TABLE public.fixture_cost_evidence(order_id uuid PRIMARY KEY,evidence jsonb);
CREATE TABLE public.fixture_saves(order_id uuid,request_id uuid PRIMARY KEY);
CREATE FUNCTION public.command63_finance_basis(o public.orders) RETURNS text LANGUAGE sql STABLE AS $$SELECT repeat('a',64)$$;
CREATE FUNCTION public.command63_financial_evidence(p uuid) RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT evidence FROM public.fixture_cost_evidence WHERE order_id=p$$;
CREATE FUNCTION marketplace116a.autonomy_fee_plan(p_clock timestamptz) RETURNS TABLE(order_id uuid,revision bigint,basis text,transaction_id text,amount bigint,document jsonb) LANGUAGE sql STABLE AS $$
 SELECT f.order_id,f.revision,f.order_basis_hash,'fixture-fee',25::bigint,jsonb_set(f.document,'{fees,0}',(f.document#>'{fees,0}')||'{"state":"confirmed","actualMinor":25}'::jsonb,false)
 FROM public.order_financial_records f WHERE f.document#>>'{fees,0,state}'='unknown' AND f.order_id='00000000-0000-4000-8000-000000000010'
 AND NOT EXISTS(SELECT 1 FROM marketplace116a.privacy_events WHERE outcome IS NULL OR outcome='pending_review')$$;
CREATE FUNCTION public.command63_financial_save(p uuid,r bigint,b text,k uuid,d jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
 BEGIN
 IF current_setting('request.jwt.claim.sub',true) IS DISTINCT FROM '00000000-0000-4000-8000-000000000001' THEN RAISE EXCEPTION 'Missing authorised capability actor'; END IF;
 UPDATE public.order_financial_records SET revision=revision+1,document=d WHERE order_id=p AND revision=r AND order_basis_hash=b;
 IF NOT FOUND THEN RETURN '{"outcome":"conflict"}'; END IF;
 INSERT INTO public.fixture_saves VALUES(p,k); RETURN '{"outcome":"committed"}';
 END $$;
\ir cost-document.sql
\ir finance-document-plan.sql
\ir finance-candidate.sql
INSERT INTO public.admin_members VALUES('00000000-0000-4000-8000-000000000001');
INSERT INTO marketplace116.connection VALUES('production','fixture-seller',now()+interval '1 hour');
INSERT INTO marketplace116.automation VALUES('Financial reconciliation',true);
INSERT INTO marketplace116a.capabilities VALUES('Financial reconciliation','00000000-0000-4000-8000-000000000001');
INSERT INTO marketplace116a.jobs VALUES('00000000-0000-4000-8000-000000000002','Financial reconciliation','running',now()+interval '1 hour');
INSERT INTO public.orders SELECT ('00000000-0000-4000-8000-00000000001'||i)::uuid,'EBAY','GBP','paid',0,'fixture-'||i,current_date FROM generate_series(0,4)i;
INSERT INTO marketplace116.link SELECT id,'production','fixture-seller',external_reference FROM public.orders;
INSERT INTO marketplace116a.buyer_links SELECT id,repeat('b',64) FROM public.orders WHERE external_reference<>'fixture-3';
INSERT INTO marketplace116a.order_archive VALUES('00000000-0000-4000-8000-000000000012');
INSERT INTO watchtower_b.test_orders VALUES('00000000-0000-4000-8000-000000000014');
INSERT INTO public.order_financial_records SELECT id,1,repeat('a',64),'{"currency":"GBP","lines":[{"id":"line-0","productId":"component","quantity":2,"unitCostMicro":null,"costState":"unknown","costSource":""}],"fees":[{"category":"marketplace","state":"unknown","actualMinor":null},{"category":"advertising","state":"confirmed","actualMinor":10}],"feesComplete":false,"costs":{"shipping":{"state":"unknown","minor":null,"source":""},"packaging":{"state":"unknown","minor":null,"source":""},"other":{"state":"unknown","minor":null,"source":""},"labour":{"state":"excluded"}}}'::jsonb FROM public.orders;
INSERT INTO public.fixture_cost_evidence SELECT id,jsonb_build_object('orderBasisHash',repeat('a',64),'weighted',CASE WHEN external_reference='fixture-0' THEN '[{"line_index":0,"component_id":"component","quantity":2,"unit_micro":125000}]'::jsonb ELSE '[]'::jsonb END,'estimate','[{"line_index":0,"component_id":"component","quantity":2,"unit_micro":150000,"coverage":"full"}]'::jsonb,'fulfilmentIssues','[]'::jsonb,'packaging','{"state":"confirmed","minor":12,"source":"QUARTERMASTER packing fixture"}'::jsonb,'shipping','{"state":"confirmed","minor":329,"source":"QUARTERMASTER postage fixture"}'::jsonb) FROM public.orders;
DO $$
DECLARE r jsonb; d jsonb; evidence jsonb; before_doc jsonb; job uuid:='00000000-0000-4000-8000-000000000002'; n int;
BEGIN
 SELECT document INTO before_doc FROM public.order_financial_records WHERE order_id='00000000-0000-4000-8000-000000000010';
 SELECT e.evidence INTO evidence FROM public.fixture_cost_evidence e WHERE order_id='00000000-0000-4000-8000-000000000010';
 d:=marketplace116a.autonomy_cost_document(before_doc,evidence);
 IF d#>>'{lines,0,costState}'<>'confirmed' OR d#>>'{lines,0,unitCostMicro}'<>'125000' OR d#>>'{costs,shipping,minor}'<>'329' OR d->'fees'<>before_doc->'fees' THEN RAISE EXCEPTION 'Frozen cost projection invalid';END IF;
 IF marketplace116a.autonomy_cost_document(d,evidence)<>d THEN RAISE EXCEPTION 'Projection replay not stable';END IF;
 d:=marketplace116a.autonomy_cost_document(before_doc,jsonb_set(jsonb_set(evidence,'{weighted}','[]'),'{estimate,0,coverage}','"partial"'));
 IF d#>>'{lines,0,costState}'<>'unknown' THEN RAISE EXCEPTION 'Partial pool promoted';END IF;
 d:=marketplace116a.autonomy_cost_document(before_doc,jsonb_set(evidence,'{weighted}',(evidence->'weighted')||(evidence->'weighted')));
 IF d#>>'{lines,0,costState}'<>'unknown' THEN RAISE EXCEPTION 'Duplicate frozen evidence accepted';END IF;
 d:=marketplace116a.autonomy_cost_document(before_doc,jsonb_set(evidence,'{fulfilmentIssues}','["conflict"]'));
 IF d#>>'{costs,shipping,state}'<>'unknown' OR d#>>'{costs,packaging,state}'<>'unknown' THEN RAISE EXCEPTION 'Conflicting fulfilment promoted';END IF;
 INSERT INTO marketplace116a.privacy_events VALUES('pending_review','{}');
 BEGIN PERFORM public.marketplace116a_autonomy_finance(job);RAISE EXCEPTION 'Pending privacy bypassed' USING ERRCODE='ZX001';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF EXISTS(SELECT 1 FROM public.fixture_saves) THEN RAISE EXCEPTION 'Privacy hold wrote financial record'; END IF;
 DELETE FROM marketplace116a.privacy_events;
 r:=public.marketplace116a_autonomy_finance(job);
 IF r->>'examined'<>'2' OR r->>'applied'<>'2' THEN RAISE EXCEPTION 'Leased plan failed %',r;END IF;
 SELECT document INTO d FROM public.order_financial_records WHERE order_id='00000000-0000-4000-8000-000000000010';
 IF d#>>'{lines,0,costState}'<>'confirmed' OR d#>>'{fees,0,actualMinor}'<>'25' OR d#>>'{fees,1,actualMinor}'<>'10' OR d->>'feesComplete'<>'false' THEN RAISE EXCEPTION 'Fee or cost mutation incorrect';END IF;
 SELECT document INTO d FROM public.order_financial_records WHERE order_id='00000000-0000-4000-8000-000000000011';
 IF d#>>'{lines,0,costState}'<>'estimated' OR d#>>'{lines,0,unitCostMicro}'<>'150000' THEN RAISE EXCEPTION 'Full pool estimate invalid';END IF;
 IF EXISTS(SELECT 1 FROM public.order_financial_records WHERE order_id IN ('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000014') AND revision<>1) THEN RAISE EXCEPTION 'Excluded order modified';END IF;
 r:=public.marketplace116a_autonomy_finance(job);
 IF r->>'applied'<>'0' OR (SELECT count(*) FROM public.fixture_saves)<>2 THEN RAISE EXCEPTION 'Replay wrote again';END IF;
 UPDATE marketplace116a.jobs SET lease_until=now()-interval '1 second';
 BEGIN PERFORM public.marketplace116a_autonomy_finance(job);RAISE EXCEPTION 'Expired lease accepted' USING ERRCODE='ZX001';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 RAISE NOTICE 'Finance plan: actual leased routine, privacy hold, frozen/full-pool costs, partial/duplicate holds, canonical fulfilment, marketplace fee coexistence, protected advertising, exclusions, replay and expired lease passed (fixture canonical save stub).';
END $$;
ROLLBACK;
