-- Uses fixture auth only. No actual approval or identity.
DO $tests$
DECLARE ord uuid:='00000000-0000-4000-8000-000000000037'; actor uuid:='00000000-0000-4000-8000-000000000001'; basis text; receipt jsonb;
BEGIN
 BEGIN
  PERFORM public.marketplace116c_order_retention('delete-test',ord,'AI-010037',NULL);
  RAISE EXCEPTION 'Unauthenticated accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.actor',actor::text,true);
 BEGIN
  PERFORM public.marketplace116c_order_retention('delete-test',ord,'AI-010037',NULL);
  RAISE EXCEPTION 'Unapproved accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 SELECT md5(to_jsonb(o)::text||'|'||
     (select md5(to_jsonb(a)::text) from marketplace116a.order_archive a where a.order_id=o.id)||'|'||
     (select md5(jsonb_agg(to_jsonb(s) order by s.run_id)::text) from marketplace116a.manual_sync_orders s where s.order_id=o.id)||'|'||
     (select md5(to_jsonb(h)::text) from quartermaster79.historical_packaging h where h.order_id=o.id)||'|'||
     (select md5(to_jsonb(m)::text) from quartermaster79.movement m where m.order_id=o.id)) INTO basis FROM public.orders o WHERE id=ord;
 INSERT INTO marketplace116a.approved_test_deletions VALUES(ord,actor,now()+interval '1 hour','NEXUS-EXACT-010037:'||basis);
 receipt:=public.marketplace116c_order_retention('preview',ord,NULL,NULL);
 IF receipt->>'deletable' IS DISTINCT FROM 'true' OR receipt->>'basis' IS DISTINCT FROM basis THEN RAISE EXCEPTION 'Preview mismatch'; END IF;
 BEGIN
  UPDATE marketplace116a.manual_sync_runs SET lease_until=now()+interval '1 minute' WHERE id=1;
  PERFORM public.marketplace116c_order_retention('delete-test',ord,'AI-010037',basis);
  RAISE EXCEPTION 'Active lease accepted';
 EXCEPTION WHEN serialization_failure THEN IF SQLERRM<>'Active sync lease' THEN RAISE; END IF; END;
 BEGIN
  INSERT INTO marketplace116a.privacy_events VALUES(ARRAY[ord]);
  PERFORM public.marketplace116c_order_retention('delete-test',ord,'AI-010037',basis);
  RAISE EXCEPTION 'Privacy reference accepted';
 EXCEPTION WHEN serialization_failure THEN IF SQLERRM<>'Privacy evidence references order' THEN RAISE; END IF; END;
 BEGIN
  UPDATE public.orders SET updated_at=updated_at+interval '1 second' WHERE id=ord;
  PERFORM public.marketplace116c_order_retention('delete-test',ord,'AI-010037',basis);
  RAISE EXCEPTION 'Stale accepted';
 EXCEPTION WHEN serialization_failure THEN IF SQLERRM<>'Approved exact basis changed' THEN RAISE; END IF; END;
 receipt:=public.marketplace116c_order_retention('delete-test',ord,'AI-010037',basis);
 IF receipt->>'deleted' IS DISTINCT FROM 'true' OR EXISTS(SELECT FROM public.orders WHERE id=ord) OR (SELECT count(*) FROM public.orders)<>1 OR (SELECT count(*) FROM marketplace116a.manual_sync_orders)<>1 OR (SELECT count(*) FROM marketplace116a.manual_sync_runs)<>6 OR (SELECT count(*) FROM marketplace116a.order_retention_audit)<>1 OR (SELECT quantity FROM quartermaster79.material)<>135 OR (SELECT remaining FROM quartermaster79.purchase)<>1 OR (SELECT order_id FROM quartermaster79.movement WHERE id=1) IS NOT NULL OR (SELECT count(*) FROM quartermaster79.movement)<>2 THEN RAISE EXCEPTION 'Deletion invariants failed'; END IF;
 RAISE NOTICE 'Exact production-shaped retention candidate passed authenticated approval, stale, privacy, lease, deletion and preservation cases';
END $tests$;
