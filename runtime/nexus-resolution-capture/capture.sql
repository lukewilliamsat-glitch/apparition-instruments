-- Only a trusted server-side provider read can supply this evidence.
-- No case disposition, deletion, activation, or commerce writes.
CREATE OR REPLACE FUNCTION public.nexus_capture_stable_links(p_actor uuid,p_subject text,p_revision text,p_rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' SET statement_timeout TO '8s' SET lock_timeout TO '2s'
AS $function$
DECLARE current_rows jsonb; candidate jsonb; o uuid; n int; inserted int:=0; pending_count int; expected_count int; prior_count int;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.admin_members WHERE user_id=p_actor) OR NOT EXISTS(SELECT 1 FROM marketplace116.connection WHERE env='production' AND subject=p_subject AND expires_at>now()) THEN
  RAISE EXCEPTION 'Verified production Admin and seller required' USING ERRCODE='42501';
 END IF;
 IF p_revision IS NULL OR p_revision!~'^[0-9a-f]{32}$' OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid evidence revision'; END IF;
 n:=jsonb_array_length(p_rows);
 IF n NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Evidence outside bounded window'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_rows) x WHERE jsonb_typeof(x)<>'object' OR NOT (x ?& array['ref','usernameKey','eiasKey']) OR (SELECT count(*) FROM jsonb_object_keys(x))<>3 OR jsonb_typeof(x->'ref')<>'string' OR (x->>'ref')!~'^[0-9]{2}-[0-9]{5}-[0-9]{5}$' OR jsonb_typeof(x->'usernameKey')<>'string' OR (x->>'usernameKey')!~'^[0-9a-f]{64}$' OR jsonb_typeof(x->'eiasKey')<>'string' OR (x->>'eiasKey')!~'^[0-9a-f]{64}$' OR x->>'usernameKey'=x->>'eiasKey') THEN RAISE EXCEPTION 'Invalid typed linkage evidence'; END IF;
 IF (SELECT count(DISTINCT x->>'ref') FROM jsonb_array_elements(p_rows) x)<>n THEN RAISE EXCEPTION 'Duplicate evidence reference'; END IF;
 -- Same privacy lock order as import guard. Block concurrent changes to inventory/link set.
 LOCK TABLE marketplace116a.privacy_events IN SHARE ROW EXCLUSIVE MODE;
 LOCK TABLE public.orders IN SHARE MODE;
 LOCK TABLE marketplace116a.buyer_links IN SHARE ROW EXCLUSIVE MODE;
 SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id),'[]') INTO current_rows FROM (
  SELECT a.id,a.external_reference AS ref,coalesce((SELECT jsonb_agg(b.identity_key ORDER BY b.identity_key) FROM marketplace116a.buyer_links b WHERE b.order_id=a.id),'[]') AS keys
  FROM public.orders a WHERE a.sales_channel='EBAY' ORDER BY a.id LIMIT 101
 ) x;
 IF jsonb_array_length(current_rows)>100 THEN RAISE EXCEPTION 'Coverage exceeds bounded window'; END IF;
 IF md5(current_rows::text) IS DISTINCT FROM p_revision THEN RAISE EXCEPTION 'Inventory changed; obtain fresh provider evidence' USING ERRCODE='40001'; END IF;
 -- Full coverage of all linked orders; unlinked records stay explicitly outside capture.
 SELECT count(*) INTO expected_count FROM jsonb_array_elements(current_rows) x WHERE jsonb_array_length(x->'keys')>0;
 IF n<>expected_count THEN RAISE EXCEPTION 'Incomplete linked-order evidence'; END IF;
 FOR candidate IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
  SELECT a.id INTO o FROM public.orders a WHERE a.sales_channel='EBAY' AND a.external_reference=candidate->>'ref';
  IF NOT FOUND OR (SELECT count(*) FROM public.orders a WHERE a.sales_channel='EBAY' AND a.external_reference=candidate->>'ref')<>1 THEN RAISE EXCEPTION 'Evidence reference is not unique'; END IF;
  IF NOT EXISTS(SELECT 1 FROM marketplace116a.buyer_links b WHERE b.order_id=o AND b.identity_key=candidate->>'usernameKey') OR EXISTS(SELECT 1 FROM marketplace116a.buyer_links b WHERE b.order_id=o AND b.identity_key NOT IN (candidate->>'usernameKey',candidate->>'eiasKey')) THEN RAISE EXCEPTION 'Saved identity conflict'; END IF;
 END LOOP;
 SELECT count(*) INTO pending_count FROM marketplace116a.privacy_events e WHERE (e.outcome IS NULL OR e.outcome='pending_review') AND EXISTS(SELECT 1 FROM jsonb_array_elements(p_rows) x WHERE e.identity_keys && array[x->>'usernameKey',x->>'eiasKey']);
 IF pending_count>0 THEN RETURN jsonb_build_object('status','privacy-match-held','eligible',n,'inserted',0,'matchingNotifications',pending_count,'mayClose',false,'mayActivate',false); END IF;
 FOR candidate IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
  SELECT a.id INTO o FROM public.orders a WHERE a.sales_channel='EBAY' AND a.external_reference=candidate->>'ref';
  INSERT INTO marketplace116a.buyer_links(order_id,identity_key) VALUES(o,candidate->>'eiasKey') ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS prior_count=ROW_COUNT; inserted:=inserted+prior_count;
 END LOOP;
 RETURN jsonb_build_object('status','captured','eligible',n,'inserted',inserted,'matchingNotifications',0,'mayClose',false,'mayActivate',false);
END $function$;
REVOKE ALL ON FUNCTION public.nexus_capture_stable_links(uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.nexus_capture_stable_links(uuid,text,text,jsonb) TO service_role;
