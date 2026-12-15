-- Review-only read-only evidence adapter. No privacy disposition or business writes.
-- Requires separate protected release, existing verified production seller and server-side caller.
BEGIN;
CREATE FUNCTION public.nexus_resolution_coverage(p_actor uuid,p_subject text,p_action text,p_keys jsonb DEFAULT '[]'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET statement_timeout='8s' AS $fn$
DECLARE rows jsonb; keys text[];
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.admin_members WHERE user_id=p_actor)
 OR NOT EXISTS(SELECT 1 FROM marketplace116.connection WHERE env='production' AND subject=p_subject AND expires_at>now())
 THEN RAISE EXCEPTION 'Verified production Admin and seller required' USING errcode='42501'; END IF;
 IF p_action='inventory' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id),'[]') INTO rows FROM (
   SELECT o.id,o.external_reference AS ref,coalesce((SELECT jsonb_agg(b.identity_key ORDER BY b.identity_key) FROM marketplace116a.buyer_links b WHERE b.order_id=o.id),'[]') AS keys
   FROM public.orders o WHERE o.sales_channel='EBAY' ORDER BY o.id LIMIT 101
  ) x;
  IF jsonb_array_length(rows)>100 THEN RAISE EXCEPTION 'Coverage exceeds bounded review window'; END IF;
  RETURN jsonb_build_object('revision',md5(rows::text),'rows',rows);
 ELSIF p_action='matches' THEN
  IF jsonb_typeof(p_keys) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Typed evidence array required'; END IF;
  IF jsonb_array_length(p_keys)>300 OR EXISTS(SELECT FROM jsonb_array_elements(p_keys) k WHERE jsonb_typeof(k)<>'string' OR (k#>>'{}')!~'^[a-f0-9]{64}$') THEN RAISE EXCEPTION 'Invalid typed evidence'; END IF;
  SELECT array_agg(DISTINCT value) INTO keys FROM jsonb_array_elements_text(p_keys);
  RETURN jsonb_build_object('pending',(SELECT count(*) FROM marketplace116a.privacy_events WHERE outcome IS NULL OR outcome='pending_review'),
   'observedMatches',(SELECT count(*) FROM marketplace116a.privacy_events WHERE (outcome IS NULL OR outcome='pending_review') AND identity_keys && coalesce(keys,'{}'::text[])),
   'recordedMatches',(SELECT count(*) FROM marketplace116a.privacy_events WHERE (outcome IS NULL OR outcome='pending_review') AND cardinality(matched_orders)>0));
 END IF;
 RAISE EXCEPTION 'Unsupported evidence action';
END $fn$;
REVOKE ALL ON FUNCTION public.nexus_resolution_coverage(uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.nexus_resolution_coverage(uuid,text,text,jsonb) TO service_role;
COMMIT;
