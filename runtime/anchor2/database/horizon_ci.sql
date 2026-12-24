BEGIN;
DO $$ BEGIN
 ASSERT (SELECT count(*)=100 FROM public.orders);
 ASSERT (SELECT count(*)=100 FROM public.order_financial_records);
 ASSERT (SELECT count(*)>=2 FROM public.order_financial_requests);
 ASSERT (SELECT count(*)>=2 FROM public.order_financial_revisions);
 ASSERT (SELECT count(*)>=26000 FROM marketplace116a.privacy_events);
 ASSERT (SELECT refunded_pence=650 AND payment_status='refunded' FROM public.orders WHERE reference='DEMO-5');
 ASSERT (SELECT count(*)=1 FROM marketplace116.activity WHERE action='autonomy-refund-reconciled');
 ASSERT (SELECT count(*)>0 FROM marketplace116a.jobs);
 ASSERT NOT EXISTS(SELECT FROM quartermaster79.movement);
 ASSERT NOT EXISTS(SELECT FROM pg_extension WHERE extname IN ('pg_cron','pg_net','http','dblink','postgres_fdw'));
END $$;
ROLLBACK;
