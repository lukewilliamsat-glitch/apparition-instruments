-- AI-010037 only. Read-only dependency counts; never deletes or changes eligibility.
WITH target AS (SELECT id FROM public.orders WHERE reference='AI-010037'), counts AS (
 SELECT 'convergence92.receipts' AS relation, count(*) AS rows FROM convergence92.receipts r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'coronation122b.checkout_quotes' AS relation, count(*) AS rows FROM coronation122b.checkout_quotes r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'coronation122b.claims' AS relation, count(*) AS rows FROM coronation122b.claims r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'dominion79.holds' AS relation, count(*) AS rows FROM dominion79.holds r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'dominion79.provenance' AS relation, count(*) AS rows FROM dominion79.provenance r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'dominion79.provider_events' AS relation, count(*) AS rows FROM dominion79.provider_events r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'ironclad69.constituent_snapshots' AS relation, count(*) AS rows FROM ironclad69.constituent_snapshots r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'ironclad69.cost_snapshots' AS relation, count(*) AS rows FROM ironclad69.cost_snapshots r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'ironclad69.order_average_cost' AS relation, count(*) AS rows FROM ironclad69.order_average_cost r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'marketplace116.link' AS relation, count(*) AS rows FROM marketplace116.link r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'marketplace116.notification' AS relation, count(*) AS rows FROM marketplace116.notification r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'marketplace116.outbound' AS relation, count(*) AS rows FROM marketplace116.outbound r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'marketplace116a.approved_test_deletions' AS relation, count(*) AS rows FROM marketplace116a.approved_test_deletions r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'marketplace116a.buyer_links' AS relation, count(*) AS rows FROM marketplace116a.buyer_links r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'marketplace116a.order_archive' AS relation, count(*) AS rows FROM marketplace116a.order_archive r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'overseer_aftercare.messages' AS relation, count(*) AS rows FROM overseer_aftercare.messages r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'overseer_order_dates.corrections' AS relation, count(*) AS rows FROM overseer_order_dates.corrections r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'public.order_aftercare' AS relation, count(*) AS rows FROM public.order_aftercare r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'public.order_email_deliveries' AS relation, count(*) AS rows FROM public.order_email_deliveries r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'public.order_financial_records' AS relation, count(*) AS rows FROM public.order_financial_records r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'public.partial_refund_reviews' AS relation, count(*) AS rows FROM public.partial_refund_reviews r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'public.stripe_refund_events' AS relation, count(*) AS rows FROM public.stripe_refund_events r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'public.stripe_refunds' AS relation, count(*) AS rows FROM public.stripe_refunds r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'public.stripe_webhook_events' AS relation, count(*) AS rows FROM public.stripe_webhook_events r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'quartermaster79.historical_packaging' AS relation, count(*) AS rows FROM quartermaster79.historical_packaging r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'quartermaster79.movement' AS relation, count(*) AS rows FROM quartermaster79.movement r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'quartermaster79.packing' AS relation, count(*) AS rows FROM quartermaster79.packing r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'quartermaster84w.command_log' AS relation, count(*) AS rows FROM quartermaster84w.command_log r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'quartermaster84w.finance_receipts' AS relation, count(*) AS rows FROM quartermaster84w.finance_receipts r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'watchtower_b.test_orders' AS relation, count(*) AS rows FROM watchtower_b.test_orders r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'marketplace116a.manual_sync_orders' AS relation, count(*) AS rows FROM marketplace116a.manual_sync_orders r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'marketplace116a.import_attempts' AS relation, count(*) AS rows FROM marketplace116a.import_attempts r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'public.order_financial_requests' AS relation, count(*) AS rows FROM public.order_financial_requests r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'public.order_financial_revisions' AS relation, count(*) AS rows FROM public.order_financial_revisions r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'quartermaster79.postage_evidence' AS relation, count(*) AS rows FROM quartermaster79.postage_evidence r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'quartermaster79.pick_events' AS relation, count(*) AS rows FROM quartermaster79.pick_events r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'quartermaster79.pick_progress' AS relation, count(*) AS rows FROM quartermaster79.pick_progress r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'dominion79.active_units' AS relation, count(*) AS rows FROM dominion79.active_units r JOIN target t ON r.order_id=t.id
 UNION ALL
 SELECT 'dominion79.hold_lines' AS relation, count(*) AS rows FROM dominion79.hold_lines r JOIN target t ON r.order_id=t.id
)
SELECT (SELECT count(*) FROM target) AS exact_target_count, count(*) AS inspected_relations, coalesce(jsonb_object_agg(relation,rows) FILTER (WHERE rows>0),'{}'::jsonb) AS nonempty_dependencies FROM counts;
