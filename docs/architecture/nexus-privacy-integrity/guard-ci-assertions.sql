-- Runs inside the candidate transaction. Actual five source routines, synthetic dependencies.
DO $tests$
DECLARE actor uuid:='00000000-0000-4000-8000-000000000001'; imp uuid:='00000000-0000-4000-8000-000000000002'; fin uuid:='00000000-0000-4000-8000-000000000003'; ord uuid:='00000000-0000-4000-8000-000000000004'; proof jsonb; stamp timestamptz:=clock_timestamp(); state text; receipt jsonb;
BEGIN
 proof:=jsonb_build_object('mode','new','refund','0','dispatch','{}'::jsonb,'order',jsonb_build_object('channel','EBAY','orderDate',((stamp at time zone 'Europe/London')::date)::text,'externalReference','fixture-new','requestId',md5('autonomy-import:'||imp::text||':fixture-new')::uuid),'document',jsonb_build_object('feesComplete',false),'keys',jsonb_build_array(repeat('a',64)));
 IF (SELECT count(*) FROM marketplace116a.autonomy_fee_plan(clock_timestamp()))<>1 THEN RAISE EXCEPTION 'Fee positive control missing'; END IF;
 IF (public.marketplace116a_admin(actor,'production','overview','{}')->>'privacyPending')::int<>0 THEN RAISE EXCEPTION 'Admin positive control'; END IF;
 FOREACH state IN ARRAY ARRAY['pending_review',NULL::text] LOOP
  INSERT INTO marketplace116a.privacy_events VALUES(state,'{}');
  IF (SELECT count(*) FROM marketplace116a.autonomy_fee_plan(clock_timestamp()))<>0 THEN RAISE EXCEPTION 'Fee privacy hold absent'; END IF;
  IF (public.marketplace116a_admin(actor,'production','overview','{}')->>'privacyPending')::int<>1 THEN RAISE EXCEPTION 'Admin pending mismatch'; END IF;
  BEGIN
   PERFORM public.marketplace116a_activate_local(actor,'fixture-seller','Order import',1,5);
   RAISE EXCEPTION 'Activation was not blocked';
  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'Privacy review pending' THEN RAISE; END IF; END;
  BEGIN
   PERFORM public.marketplace116a_autonomy_finance(fin);
   RAISE EXCEPTION 'Finance was not blocked';
  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'Privacy review pending' THEN RAISE; END IF; END;
  BEGIN
   PERFORM public.marketplace116a_autonomy_import(imp,'fixture-seller',stamp,stamp,proof,'[]','[]');
   RAISE EXCEPTION 'Import was not blocked';
  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'Privacy review pending' THEN RAISE; END IF; END;
  DELETE FROM marketplace116a.privacy_events;
 END LOOP;
 INSERT INTO marketplace116a.privacy_events VALUES('legal-retention',ARRAY[ord]);
 IF (SELECT count(*) FROM marketplace116a.autonomy_fee_plan(clock_timestamp()))<>0 THEN RAISE EXCEPTION 'Independent matched order exclusion lost'; END IF;
 DELETE FROM marketplace116a.privacy_events;
 INSERT INTO marketplace116a.privacy_events VALUES('no-local-data','{}');
 IF (SELECT count(*) FROM marketplace116a.autonomy_fee_plan(clock_timestamp()))<>1 THEN RAISE EXCEPTION 'Resolved case blocked fee positive control'; END IF;
 IF (public.marketplace116a_admin(actor,'production','overview','{}')->>'privacyPending')::int<>0 THEN RAISE EXCEPTION 'Resolved status count mismatch'; END IF;
 receipt:=public.marketplace116a_autonomy_finance(fin);
 IF receipt->>'applied'<>'1' THEN RAISE EXCEPTION 'Finance fixture positive control failed: %',receipt; END IF;
 receipt:=public.marketplace116a_autonomy_import(imp,'fixture-seller',stamp,stamp,proof,'[]','[]');
 IF receipt->>'state'<>'existing' THEN RAISE EXCEPTION 'Import fixture positive control failed'; END IF;
 -- Activation should get beyond privacy guard and reject enabled setting; not full activation acceptance.
 BEGIN
  PERFORM public.marketplace116a_activate_local(actor,'fixture-seller','Order import',1,5);
  RAISE EXCEPTION 'Activation should reject already enabled setting';
 EXCEPTION WHEN serialization_failure THEN IF SQLERRM<>'Setting changed; refresh' THEN RAISE; END IF; END;
 RAISE NOTICE 'Actual five-routine guard fixture passed: pending/null, resolved, matched exclusion, finance/import stubbed positive paths';
END;
$tests$;
