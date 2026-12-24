-- Run unchanged before and after the restore. All probe changes are rolled back.
BEGIN;
SET LOCAL ROLE anon;
DO $$
BEGIN
 BEGIN PERFORM public.welcome_first_order_eligible(null);
       RAISE EXCEPTION 'Anonymous eligibility grant';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.welcome_campaign_summary(current_date,current_date);
       RAISE EXCEPTION 'Anonymous report grant';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM 1 FROM public.orders;
       RAISE EXCEPTION 'Anonymous order read';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF has_function_privilege('public.welcome_campaign_config(text,integer)','execute')
 OR has_function_privilege('public.welcome_campaign_summary(date,date)','execute')
 THEN RAISE EXCEPTION 'Anonymous campaign grant'; END IF;
END$$;
RESET ROLE;
SET LOCAL ROLE authenticated;
DO $$
BEGIN
 BEGIN PERFORM 1 FROM auth.users;
       RAISE EXCEPTION 'Client read of auth users';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.welcome_first_order_eligible(null);
       RAISE EXCEPTION 'Client eligibility access';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF EXISTS (SELECT FROM public.orders) THEN RAISE EXCEPTION 'No subject should see no orders'; END IF;
END$$;
SET LOCAL request.jwt.claim.sub = :'ordinary';
DO $$
BEGIN
 IF (SELECT count(*) FROM public.orders)<>1 OR
    NOT EXISTS (SELECT FROM public.orders WHERE id='20000000-0000-4000-8000-000000000002')
 THEN RAISE EXCEPTION 'Incorrect owner visibility'; END IF;
 BEGIN UPDATE public.orders SET total_pence=0; RAISE EXCEPTION 'Client write';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.welcome_campaign_summary(current_date,current_date);
       RAISE EXCEPTION 'Report leaked to regular user';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.welcome_campaign_config('paused',1);
       RAISE EXCEPTION 'Campaign changed by regular user';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$$;
SET LOCAL request.jwt.claim.sub = :'operator';
DO $$
DECLARE receipt jsonb;
BEGIN
 IF (SELECT count(*) FROM public.orders)<>1 OR
    NOT EXISTS (SELECT FROM public.orders WHERE id='20000000-0000-4000-8000-000000000001')
 THEN RAISE EXCEPTION 'Incorrect operator order visibility'; END IF;
 receipt:=public.welcome_campaign_summary('2026-09-12','2026-09-12');
 IF NOT receipt @> '{"redemptions":1,"grossMinor":558,"discountMinor":40,"afterRefundsMinor":558}'
 THEN RAISE EXCEPTION 'Missing operator report'; END IF;
END$$;
RESET ROLE;
-- The existing trigger must still reject a second claim for the returning buyer.
INSERT INTO public.orders SELECT '20000000-0000-4000-8000-000000000003',sales_channel,
 owner_user_id,'unpaid',customer,total_pence,0,NULL FROM public.orders WHERE payment_status='paid';
INSERT INTO coronation122b.checkout_quotes SELECT '20000000-0000-4000-8000-000000000003',
 discount_minor,offers FROM coronation122b.checkout_quotes WHERE order_id='20000000-0000-4000-8000-000000000001';
DO $$
BEGIN
 BEGIN
  INSERT INTO coronation122b.claims(order_id,rule_id,rule_revision)
   VALUES ('20000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001',1);
  RAISE EXCEPTION 'Duplicate redemption admitted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END$$;
ROLLBACK;
