-- PRIVACY BRIDGE: read-only evidence snapshot, no identity values or case identifiers emitted.
-- A candidate bucket is not a disposition. No provider provenance or completeness inferred.
WITH orders AS (
 SELECT o.id,o.order_date,
  (coalesce(o.customer,'{}'::jsonb)<>'{}'::jsonb OR coalesce(o.delivery,'{}'::jsonb)<>'{}'::jsonb) AS has_personal_fields,
  (SELECT count(DISTINCT b.identity_key) FROM marketplace116a.buyer_links b WHERE b.order_id=o.id) AS keys
 FROM public.orders o WHERE upper(o.sales_channel)='EBAY'
), evidence AS (
 SELECT e.arrived_at,
  coalesce(cardinality(e.matched_orders),0) AS recorded_matches,
  (SELECT count(DISTINCT b.order_id) FROM marketplace116a.buyer_links b
   WHERE b.identity_key=ANY(e.identity_keys)) AS current_matches,
  coalesce(cardinality(e.identity_keys),0) AS key_count,
  e.identity_secret IS NOT NULL AS retained_reference,
  e.schema_version IS NOT NULL AS has_schema
 FROM marketplace116a.privacy_events e
 WHERE e.outcome IS NULL OR e.outcome='pending_review'
), triage AS (
 SELECT CASE
 WHEN recorded_matches>0 OR current_matches>0 THEN 'matched-review'
 WHEN NOT retained_reference OR NOT has_schema OR key_count<1 THEN 'intake-evidence-incomplete'
 ELSE 'hold-unverified-coverage'
 END AS category, count(*) AS cases FROM evidence GROUP BY 1
)
SELECT jsonb_build_object(
 'observed_at',statement_timestamp(),
 'pending',(SELECT count(*) FROM evidence),
 'classification_counts',(SELECT coalesce(jsonb_object_agg(category,cases),'{}'::jsonb) FROM triage),
 'orders',(SELECT count(*) FROM orders),
 'orders_without_identity',(SELECT count(*) FROM orders WHERE keys=0),
 'orders_with_personal_fields_without_identity',(SELECT count(*) FROM orders WHERE keys=0 AND has_personal_fields),
 'orders_with_one_identity',(SELECT count(*) FROM orders WHERE keys=1),
 'orders_older_than_90_days',(SELECT count(*) FROM orders WHERE order_date<current_date-90),
 'unknown_order_date',(SELECT count(*) FROM orders WHERE order_date IS NULL),
 'retained_sync_rows',(SELECT count(*) FROM marketplace116a.manual_sync_orders),
 'retained_sync_rows_with_keys',(SELECT count(*) FROM marketplace116a.manual_sync_orders WHERE coalesce(cardinality(buyer_keys),0)>0),
 'signed_intake_provenance_verified',false,
 'complete_identity_coverage_verified',false,
 'complete_store_coverage_verified',false,
 'closure_authorised',false,
 'activation_authorised',false
) AS bridge_snapshot;
