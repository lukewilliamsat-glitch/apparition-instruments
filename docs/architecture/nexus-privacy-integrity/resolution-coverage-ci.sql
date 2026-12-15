-- Disposable coverage evidence fixture; no hosted connection.
DO $guard$ BEGIN
 IF current_database()<>'nexus_privacy_fixture_coverage' OR current_setting('nexus.disposable_fixture',true) IS DISTINCT FROM 'yes' THEN RAISE EXCEPTION 'Disposable coverage fixture required'; END IF;
END $guard$;
CREATE SCHEMA marketplace116;
CREATE SCHEMA marketplace116a;
CREATE TABLE public.admin_members(user_id uuid PRIMARY KEY);
CREATE TABLE marketplace116.connection(env text,subject text,expires_at timestamptz);
CREATE TABLE public.orders(id uuid PRIMARY KEY,external_reference text,sales_channel text);
CREATE TABLE marketplace116a.buyer_links(order_id uuid,identity_key text);
CREATE TABLE marketplace116a.privacy_events(outcome text,identity_keys text[],matched_orders uuid[]);
DO $roles$ BEGIN
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $roles$;
INSERT INTO public.admin_members VALUES('00000000-0000-4000-8000-000000000001');
INSERT INTO marketplace116.connection VALUES('production','fixture-seller',now()+interval '1 hour');
INSERT INTO public.orders VALUES
 ('00000000-0000-4000-8000-000000000011','FixtureOrder1','EBAY'),
 ('00000000-0000-4000-8000-000000000012','FixtureOrder2','EBAY'),
 ('00000000-0000-4000-8000-000000000013','FixtureDirect','DIRECT');
INSERT INTO marketplace116a.buyer_links VALUES('00000000-0000-4000-8000-000000000011',repeat('a',64));
INSERT INTO marketplace116a.privacy_events VALUES
 ('pending_review',ARRAY[repeat('a',64)],ARRAY[]::uuid[]),
 ('pending_review',ARRAY[repeat('b',64)],ARRAY['00000000-0000-4000-8000-000000000011']::uuid[]),
 ('no-local-data',ARRAY[repeat('a',64)],ARRAY[]::uuid[]);
\ir resolution-coverage-rpc.sql
DO $tests$
DECLARE actor uuid:='00000000-0000-4000-8000-000000000001'; v jsonb; initial text;
BEGIN
 v:=public.nexus_resolution_coverage(actor,'fixture-seller','inventory','[]');
 IF jsonb_array_length(v->'rows')<>2 THEN RAISE EXCEPTION 'Seller scope failed';END IF;
 initial:=v->>'revision';
 IF (SELECT count(*) FROM jsonb_array_elements(v->'rows') x WHERE jsonb_array_length(x->'keys')=1)<>1 THEN RAISE EXCEPTION 'Identity coverage failed';END IF;
 v:=public.nexus_resolution_coverage(actor,'fixture-seller','matches',jsonb_build_array(repeat('a',64)));
 IF (v->>'pending')::int<>2 OR (v->>'observedMatches')::int<>1 OR (v->>'recordedMatches')::int<>1 THEN RAISE EXCEPTION 'Match count failed';END IF;
 BEGIN
  PERFORM public.nexus_resolution_coverage(actor,'wrong-seller','inventory','[]');
  RAISE EXCEPTION 'Wrong seller accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN
  PERFORM public.nexus_resolution_coverage('00000000-0000-4000-8000-000000000099','fixture-seller','inventory','[]');
  RAISE EXCEPTION 'Wrong admin accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 IF has_function_privilege('anon','public.nexus_resolution_coverage(uuid,text,text,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.nexus_resolution_coverage(uuid,text,text,jsonb)','EXECUTE') OR NOT has_function_privilege('service_role','public.nexus_resolution_coverage(uuid,text,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'ACL mismatch';END IF;
 IF (SELECT count(*) FROM public.orders)<>3 OR (SELECT count(*) FROM marketplace116a.privacy_events)<>3 THEN RAISE EXCEPTION 'Data changed';END IF;
 INSERT INTO marketplace116a.buyer_links VALUES('00000000-0000-4000-8000-000000000012',repeat('b',64));
 IF public.nexus_resolution_coverage(actor,'fixture-seller','inventory','[]')->>'revision'=initial THEN RAISE EXCEPTION 'Snapshot drift not visible';END IF;
 RAISE NOTICE 'Coverage RPC: exact inventory, aggregate pending matches, seller/admin rejection, service-only ACL, revision drift and data preservation passed';
END $tests$;
