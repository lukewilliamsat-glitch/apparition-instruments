-- Disposable fixture; no hosted execution.
DO $guard$ BEGIN
 IF current_database() <> 'nexus_privacy_fixture_legacy' OR current_setting('nexus.disposable_fixture',true) IS DISTINCT FROM 'yes' THEN RAISE EXCEPTION 'Disposable legacy fixture required'; END IF;
END $guard$;
CREATE SCHEMA marketplace116a;
CREATE TABLE public.orders(id uuid PRIMARY KEY);
CREATE TABLE marketplace116a.buyer_links(order_id uuid REFERENCES public.orders(id),identity_key text,PRIMARY KEY(order_id,identity_key));
CREATE TABLE marketplace116a.privacy_events(identity_keys text[]);
CREATE TABLE marketplace116a.alpha_context(transaction_id xid8,actor uuid,external_ref text,request_id uuid);
CREATE TABLE public.fixture_calls(id uuid PRIMARY KEY);
-- Downstream commercial command is deliberately a double, not real stock or financial execution.
CREATE FUNCTION public.marketplace116_server(uuid,text,text,jsonb) RETURNS jsonb LANGUAGE plpgsql AS $stub$
DECLARE oid uuid:=($4#>>'{order,requestId}')::uuid;
BEGIN
 IF $2<>'production' OR $3<>'import' OR $1 IS NULL THEN RAISE EXCEPTION 'Bad fixture caller'; END IF;
 IF EXISTS(SELECT FROM public.orders WHERE id=oid) THEN RETURN jsonb_build_object('id',oid,'duplicate',true); END IF;
 INSERT INTO public.fixture_calls VALUES(oid);
 INSERT INTO public.orders VALUES(oid);
 RETURN jsonb_build_object('id',oid,'duplicate',false);
END $stub$;
\ir legacy-import-original.sql
REVOKE ALL ON FUNCTION marketplace116a.import_reviewed(uuid,text,jsonb) FROM PUBLIC;
DO $baseline$ BEGIN
 IF md5(pg_get_functiondef('marketplace116a.import_reviewed(uuid,text,jsonb)'::regprocedure))<>'6f165b248a227f9cfdf15280aae2d41c' THEN RAISE EXCEPTION 'Original drift'; END IF;
END $baseline$;
CREATE TEMP TABLE baseline AS SELECT oid,proowner,proacl,prosecdef,proconfig FROM pg_proc WHERE oid='marketplace116a.import_reviewed(uuid,text,jsonb)'::regprocedure;
\ir legacy-import-identity-candidate.sql
DO $test$
DECLARE actor uuid:='00000000-0000-4000-8000-000000000001'; id uuid; payload jsonb; keys jsonb; r jsonb; n int; invalid jsonb;
BEGIN
 FOR n IN 1..3 LOOP
  id:=md5('fixture-order-'||n)::uuid;
  SELECT jsonb_agg(repeat(chr(96+i),64) ORDER BY i) INTO keys FROM generate_series(1,n) i;
  payload:=jsonb_build_object('order',jsonb_build_object('requestId',id,'channel','EBAY','items',jsonb_build_array()),'buyerKeys',keys);
  r:=marketplace116a.import_reviewed(actor,'production',payload);
  IF r->>'duplicate'<>'false' OR (SELECT count(*) FROM marketplace116a.buyer_links WHERE order_id=id)<>n THEN RAISE EXCEPTION 'Identity storage failed'; END IF;
  r:=marketplace116a.import_reviewed(actor,'production',payload);
  IF r->>'duplicate'<>'true' OR (SELECT count(*) FROM marketplace116a.buyer_links WHERE order_id=id)<>n THEN RAISE EXCEPTION 'Replay failed'; END IF;
 END LOOP;
 payload:=jsonb_build_object('order',jsonb_build_object('requestId',md5('bad')::uuid,'channel','EBAY','items',jsonb_build_array()));
 FOR invalid IN SELECT value FROM jsonb_array_elements(jsonb_build_array(null,'not array',jsonb_build_array(),jsonb_build_array('bad'),jsonb_build_array(repeat('a',64),repeat('a',64)),jsonb_build_array(repeat('a',64),repeat('b',64),repeat('c',64),repeat('d',64)),jsonb_build_array(repeat('a',64),1))) LOOP
  BEGIN
   PERFORM marketplace116a.import_reviewed(actor,'production',payload||jsonb_build_object('buyerKeys',invalid));
   RAISE EXCEPTION 'Invalid identity accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 END LOOP;
 INSERT INTO marketplace116a.privacy_events VALUES(ARRAY[repeat('a',64)]);
 BEGIN
  PERFORM marketplace116a.import_reviewed(actor,'production',payload||jsonb_build_object('buyerKeys',jsonb_build_array(repeat('a',64))));
  RAISE EXCEPTION 'Matched case accepted';
 EXCEPTION WHEN invalid_parameter_value THEN IF SQLERRM<>'Review the account privacy case before importing this order' THEN RAISE; END IF; END;
 IF (SELECT count(*) FROM public.fixture_calls)<>3 OR (SELECT count(*) FROM public.orders)<>3 OR (SELECT count(*) FROM marketplace116a.buyer_links)<>6 THEN RAISE EXCEPTION 'Unexpected downstream call or mutation'; END IF;
 IF EXISTS(SELECT FROM baseline b LEFT JOIN pg_proc p ON p.oid=b.oid WHERE p.oid IS NULL OR ROW(b.proowner,b.proacl,b.prosecdef,b.proconfig) IS DISTINCT FROM ROW(p.proowner,p.proacl,p.prosecdef,p.proconfig)) THEN RAISE EXCEPTION 'Permission or metadata drift'; END IF;
 RAISE NOTICE 'Actual legacy wrapper: one/two/three identity storage, duplicate replay, seven invalid identities, matching privacy hold, downstream call isolation and ACL preservation passed';
END $test$;
SELECT md5(pg_get_functiondef('marketplace116a.import_reviewed(uuid,text,jsonb)'::regprocedure)) AS candidate_fingerprint;
\ir legacy-import-original.sql
DO $recovery$ BEGIN
 IF md5(pg_get_functiondef('marketplace116a.import_reviewed(uuid,text,jsonb)'::regprocedure))<>'6f165b248a227f9cfdf15280aae2d41c' THEN RAISE EXCEPTION 'Recovery drift'; END IF;
END $recovery$;
