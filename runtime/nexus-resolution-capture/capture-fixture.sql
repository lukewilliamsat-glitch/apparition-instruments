\set ON_ERROR_STOP on
BEGIN;
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA marketplace116; CREATE SCHEMA marketplace116a;
CREATE TABLE public.admin_members(user_id uuid PRIMARY KEY);
CREATE TABLE marketplace116.connection(env text PRIMARY KEY,subject text,expires_at timestamptz);
CREATE TABLE public.orders(id uuid PRIMARY KEY,sales_channel text,external_reference text);
CREATE TABLE marketplace116a.buyer_links(order_id uuid REFERENCES public.orders,identity_key text CHECK(identity_key~'^[0-9a-f]{64}$'),PRIMARY KEY(order_id,identity_key));
CREATE TABLE marketplace116a.privacy_events(event_hash text PRIMARY KEY,identity_keys text[],matched_orders uuid[],outcome text);
ALTER TABLE marketplace116a.buyer_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace116a.privacy_events ENABLE ROW LEVEL SECURITY;
INSERT INTO public.admin_members VALUES('00000000-0000-4000-8000-000000000001');
INSERT INTO marketplace116.connection VALUES('production','fixture-seller',now()+interval '1 hour');
INSERT INTO public.orders VALUES('00000000-0000-4000-8000-000000000010','EBAY','01-12345-12345'),('00000000-0000-4000-8000-000000000011','EBAY','02-12345-12345'),('00000000-0000-4000-8000-000000000012','EBAY','fixture-unlinked');
INSERT INTO marketplace116a.buyer_links VALUES('00000000-0000-4000-8000-000000000010',repeat('a',64)),('00000000-0000-4000-8000-000000000011',repeat('b',64));
\ir capture.sql
CREATE FUNCTION public.fixture_revision() RETURNS text LANGUAGE sql AS $$SELECT md5(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id),'[]')::text) FROM (SELECT a.id,a.external_reference AS ref,coalesce((SELECT jsonb_agg(b.identity_key ORDER BY b.identity_key) FROM marketplace116a.buyer_links b WHERE b.order_id=a.id),'[]') AS keys FROM public.orders a WHERE a.sales_channel='EBAY' ORDER BY a.id LIMIT 101)x$$;
DO $$
DECLARE actor uuid:='00000000-0000-4000-8000-000000000001'; r text; result jsonb;
 rows jsonb:=jsonb_build_array(jsonb_build_object('ref','01-12345-12345','usernameKey',repeat('a',64),'eiasKey',repeat('c',64)),jsonb_build_object('ref','02-12345-12345','usernameKey',repeat('b',64),'eiasKey',repeat('d',64)));
BEGIN
 IF has_function_privilege('anon','public.nexus_capture_stable_links(uuid,text,text,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.nexus_capture_stable_links(uuid,text,text,jsonb)','EXECUTE') OR NOT has_function_privilege('service_role','public.nexus_capture_stable_links(uuid,text,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'ACL invalid'; END IF;
 r:=public.fixture_revision();
 BEGIN PERFORM public.nexus_capture_stable_links(actor,'wrong-seller',r,rows);RAISE EXCEPTION 'Accepted wrong seller' USING ERRCODE='ZX001';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.nexus_capture_stable_links('00000000-0000-4000-8000-000000000002','fixture-seller',r,rows);RAISE EXCEPTION 'Accepted wrong admin' USING ERRCODE='ZX001';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 BEGIN PERFORM public.nexus_capture_stable_links(actor,'fixture-seller',repeat('0',32),rows);RAISE EXCEPTION 'Accepted stale inventory' USING ERRCODE='ZX001';EXCEPTION WHEN serialization_failure THEN NULL;END;
 BEGIN PERFORM public.nexus_capture_stable_links(actor,'fixture-seller',r,jsonb_build_array(rows->0));RAISE EXCEPTION 'Accepted partial evidence' USING ERRCODE='ZX001';EXCEPTION WHEN raise_exception THEN NULL;END;
 BEGIN PERFORM public.nexus_capture_stable_links(actor,'fixture-seller',r,jsonb_build_array(rows->0,rows->0));RAISE EXCEPTION 'Accepted duplicate' USING ERRCODE='ZX001';EXCEPTION WHEN raise_exception THEN NULL;END;
 BEGIN PERFORM public.nexus_capture_stable_links(actor,'fixture-seller',r,jsonb_set(rows,'{0,usernameKey}',to_jsonb(repeat('e',64))));RAISE EXCEPTION 'Accepted conflict' USING ERRCODE='ZX001';EXCEPTION WHEN raise_exception THEN NULL;END;
 INSERT INTO marketplace116a.privacy_events VALUES(repeat('f',64),array[repeat('d',64)],'{}','pending_review');
 result:=public.nexus_capture_stable_links(actor,'fixture-seller',r,rows);
 IF result->>'status'<>'privacy-match-held' OR (result->>'inserted')::int<>0 OR (SELECT count(*) FROM marketplace116a.buyer_links)<>2 THEN RAISE EXCEPTION 'Privacy hold failed';END IF;
 DELETE FROM marketplace116a.privacy_events; -- fixture only
 result:=public.nexus_capture_stable_links(actor,'fixture-seller',r,rows);
 IF result->>'status'<>'captured' OR (result->>'inserted')::int<>2 OR (SELECT count(*) FROM marketplace116a.buyer_links)<>4 OR result->>'mayClose'<>'false' OR result->>'mayActivate'<>'false' THEN RAISE EXCEPTION 'Capture failed';END IF;
 result:=public.nexus_capture_stable_links(actor,'fixture-seller',public.fixture_revision(),rows);
 IF (result->>'inserted')::int<>0 OR (SELECT count(*) FROM marketplace116a.buyer_links)<>4 THEN RAISE EXCEPTION 'Replay duplicated links';END IF;
 IF EXISTS(SELECT 1 FROM marketplace116a.buyer_links WHERE order_id='00000000-0000-4000-8000-000000000012') THEN RAISE EXCEPTION 'Unlinked order modified';END IF;
 BEGIN PERFORM public.nexus_capture_stable_links(actor,'fixture-seller',public.fixture_revision(),jsonb_set(rows,'{0,eiasKey}',to_jsonb(repeat('e',64))));RAISE EXCEPTION 'Accepted stable conflict' USING ERRCODE='ZX001';EXCEPTION WHEN raise_exception THEN NULL;END;
 RAISE NOTICE 'Stable link capture: ACL, actor/seller, revision, complete scope, duplicate/conflict, privacy hold, atomic insert and replay passed.';
END $$;
ROLLBACK;
