BEGIN;
DO $$ BEGIN
 ASSERT NOT has_function_privilege('anon','public.ironclad69_checks()','EXECUTE');
 BEGIN
  PERFORM public.ironclad69_checks();
  RAISE EXCEPTION 'Membership check failed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL test.actor='00000000-0000-4000-8000-000000000001';
DO $$
DECLARE r record; n bigint;
BEGIN
 SELECT count(*) INTO n FROM ironclad69.movements;
 ASSERT n>0 AND (SELECT count(*)=2 FROM ironclad69.foundry_runs);
 FOR r IN SELECT body,request_id FROM ironclad69.foundry_runs LOOP
  ASSERT public.ironclad69_history(r.body,r.request_id)->>'replayed'='true';
 END LOOP;
 ASSERT (SELECT count(*)=n FROM ironclad69.movements);
 ASSERT (SELECT array_agg(quantity ORDER BY component_id)=ARRAY[0,0,3,2]::bigint[] FROM public.inventory);
 ASSERT ironclad69.weighted_pool('t') @> '{"units":2,"costedUnits":2,"knownValueMinor":249}'::jsonb;
 ASSERT (SELECT last_value >= (SELECT max(id) FROM ironclad69.movements) FROM ironclad69.movements_id_seq);
END $$;
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 ASSERT public.ironclad69_checks() @> '{"movementErrors":0,"receiptErrors":0,"orderCount":1}'::jsonb;
END $$;
ROLLBACK;
