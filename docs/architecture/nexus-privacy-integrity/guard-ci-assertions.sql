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

-- Full positive and negative local activation, with actual admin settings and fixture retrieval receipts.
DO $activation$
DECLARE actor uuid:='00000000-0000-4000-8000-000000000001'; op text; reader text; proof_id uuid; receipt jsonb; t timestamptz:=clock_timestamp(); rev int;
BEGIN
 DELETE FROM marketplace116a.privacy_events;
 DELETE FROM marketplace116a.jobs;
 DELETE FROM marketplace116a.capabilities;
 DELETE FROM marketplace116.activity;
 UPDATE marketplace116.automation SET enabled=false;
 INSERT INTO marketplace116.activity(actor,env,action,data,at) VALUES(actor,'production','seller-consent','{}',t-interval '5 minutes');
 FOREACH op IN ARRAY ARRAY['Order import','Financial reconciliation'] LOOP
  reader:=CASE WHEN op='Order import' THEN 'Order retrieval' ELSE 'Financial retrieval' END;
  proof_id:=md5(reader)::uuid;
  INSERT INTO marketplace116.automation(operation,enabled,revision,minutes,last_success,failures) VALUES(reader,true,1,60,t-interval '1 minute',0);
  INSERT INTO marketplace116a.capabilities(operation,authorizer,provider_verified_at,evidence) VALUES(reader,actor,t-interval '1 minute','synthetic receipt');
  SELECT revision INTO rev FROM marketplace116.automation WHERE operation=op;
  BEGIN
   PERFORM public.marketplace116a_activate_local(actor,'fixture-seller',op,rev,5);
   RAISE EXCEPTION 'Missing proof accepted';
  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'Fresh successful authorised retrieval required' THEN RAISE; END IF; END;
  INSERT INTO marketplace116a.jobs(id,operation,status,lease_until,code,finished_at) VALUES(proof_id,reader,'succeeded',NULL,'OK',t-interval '1 minute');
  BEGIN
   UPDATE marketplace116.automation SET failures=1 WHERE operation=reader;
   PERFORM public.marketplace116a_activate_local(actor,'fixture-seller',op,rev,5);
   RAISE EXCEPTION 'Failed reader accepted';
  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'Fresh successful authorised retrieval required' THEN RAISE; END IF; END;
  BEGIN
   PERFORM public.marketplace116a_activate_local(actor,'different-seller',op,rev,5);
   RAISE EXCEPTION 'Wrong seller accepted';
  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'Current seller consent required' THEN RAISE; END IF; END;
  receipt:=public.marketplace116a_activate_local(actor,'fixture-seller',op,rev,5);
  IF receipt->>'enabled' IS DISTINCT FROM 'true' OR (receipt->>'revision')::int<>rev+1 OR NOT EXISTS(SELECT FROM marketplace116.automation a WHERE a.operation=op AND a.enabled AND a.next_due>clock_timestamp()) OR NOT EXISTS(SELECT FROM marketplace116a.capabilities c WHERE c.operation=op AND c.authorizer=actor AND c.provider_verified_at=t-interval '1 minute') THEN RAISE EXCEPTION 'Activation receipt or capability mismatch'; END IF;
  IF NOT EXISTS(SELECT FROM marketplace116.activity a WHERE a.action='autonomy-local-authorized' AND a.data->>'operation'=op AND a.data->>'proofJob'=proof_id::text) THEN RAISE EXCEPTION 'Audit missing'; END IF;
  INSERT INTO marketplace116a.privacy_events VALUES('pending_review','{}');
  -- Disabling must remain available. Existing capability must not permit re-enabling.
  receipt:=public.marketplace116a_admin(actor,'production','settings',jsonb_build_object('operation',op,'enabled',false,'minutes',5,'revision',rev+1));
  IF receipt->>'enabled' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Emergency disable failed'; END IF;
  BEGIN
   PERFORM public.marketplace116a_admin(actor,'production','settings',jsonb_build_object('operation',op,'enabled',true,'minutes',5,'revision',rev+2));
   RAISE EXCEPTION 'Existing capability bypassed privacy hold';
  EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'Privacy review pending' THEN RAISE; END IF; END;
  -- Read-only retrieval remains available during privacy hold.
  receipt:=public.marketplace116a_admin(actor,'production','settings',jsonb_build_object('operation',reader,'enabled',true,'minutes',60,'revision',1));
  IF receipt->>'enabled' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Reader unnecessarily blocked'; END IF;
  DELETE FROM marketplace116a.privacy_events;
  receipt:=public.marketplace116a_admin(actor,'production','settings',jsonb_build_object('operation',op,'enabled',true,'minutes',5,'revision',rev+2));
  IF receipt->>'enabled' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Existing capability resume failed'; END IF;
 END LOOP;
 RAISE NOTICE 'Both local writer activation lifecycles passed: fresh proof, bad proof/seller denial, capability/audit, disable, pending resume denial, reader continuity, resolved resume';
END $activation$;
