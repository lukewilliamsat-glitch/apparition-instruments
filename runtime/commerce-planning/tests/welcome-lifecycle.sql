\set ON_ERROR_STOP on
-- Run immediately after runtime/welcome-first-order/fixture.sql in its
-- disposable CI database. Provider events below are synthetic state inputs.
BEGIN;
DO $$
DECLARE
 buyer uuid:='10000000-0000-4000-8000-000000000031';
 duplicate_email uuid:='10000000-0000-4000-8000-000000000032';
 first_hold uuid:='20000000-0000-4000-8000-000000000031';
 second_hold uuid:='20000000-0000-4000-8000-000000000032';
 rule uuid:='00000000-0000-4000-8000-000000000001';
 totals jsonb;
 rejected boolean:=false;
BEGIN
 IF to_regprocedure('coronation122b.admin_actor()') IS NULL OR
    position('fixture.admin' in pg_get_functiondef('coronation122b.admin_actor()'::regprocedure))=0
 THEN RAISE EXCEPTION 'WELCOME isolated fixture required'; END IF;
 PERFORM set_config('fixture.admin','true',true);
 INSERT INTO auth.users VALUES (buyer,'Synthetic31@EXAMPLE.test',now()),(duplicate_email,' synthetic31@example.test ',now());
 INSERT INTO public.orders VALUES
  (first_hold,'WEBSITE',buyer,'unpaid','{}',558,0,null),
  (second_hold,'WEBSITE',buyer,'unpaid','{}',558,0,null);
 INSERT INTO coronation122b.checkout_quotes
 SELECT id,40,jsonb_build_array(jsonb_build_object('id',rule,'discountMinor',40))
 FROM public.orders WHERE id IN (first_hold,second_hold);
 IF public.welcome_first_order_eligible(buyer) IS DISTINCT FROM true THEN RAISE EXCEPTION 'Fresh buyer';END IF;
 INSERT INTO coronation122b.claims(order_id,rule_id,rule_revision) VALUES (first_hold,rule,3);
 IF public.welcome_first_order_eligible(buyer) OR public.welcome_first_order_eligible(duplicate_email)
 THEN RAISE EXCEPTION 'Pending reservation accepted twice'; END IF;
 BEGIN
  INSERT INTO coronation122b.claims(order_id,rule_id,rule_revision) VALUES (second_hold,rule,3);
 EXCEPTION WHEN SQLSTATE 'PT409' THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Duplicate hold admitted'; END IF;
 -- Model a verified expiry at the existing release boundary. Browser exit
 -- alone does not write this receipt. No production scheduler runs here.
 UPDATE coronation122b.claims SET released_at=now() WHERE order_id=first_hold;
 IF public.welcome_first_order_eligible(buyer) IS DISTINCT FROM true THEN RAISE EXCEPTION 'Expired hold blocked retry'; END IF;
 INSERT INTO coronation122b.claims(order_id,rule_id,rule_revision) VALUES (second_hold,rule,3);
 UPDATE public.orders SET payment_status='paid',paid_at='2026-08-08 23:15+00',customer='{"email":"synthetic31@example.test"}' WHERE id=second_hold;
 totals:=public.welcome_campaign_summary('2026-08-09','2026-08-09');
 IF (totals->>'redemptions')::int<>1 OR (totals->>'grossMinor')::int<>558 OR
    (totals->>'discountMinor')::int<>40 OR (totals->>'afterRefundsMinor')::int<>558
 THEN RAISE EXCEPTION 'Paid receipt or London reporting boundary %',totals; END IF;
 UPDATE public.orders SET payment_status='partially_refunded',refunded_pence=100 WHERE id=second_hold;
 totals:=public.welcome_campaign_summary('2026-08-09','2026-08-09');
 IF (totals->>'refundMinor')::int<>100 OR (totals->>'afterRefundsMinor')::int<>458
 THEN RAISE EXCEPTION 'Partial refund %',totals; END IF;
 UPDATE public.orders SET payment_status='refunded',refunded_pence=558 WHERE id=second_hold;
 totals:=public.welcome_campaign_summary('2026-08-09','2026-08-09');
 IF (totals->>'redemptions')::int<>1 OR (totals->>'refundMinor')::int<>558 OR (totals->>'afterRefundsMinor')::int<>0
 THEN RAISE EXCEPTION 'Refund report %',totals; END IF;
 -- Suppress the hold *only inside this disposable transaction* to isolate
 -- the independent historical purchase guard.
 UPDATE coronation122b.claims SET released_at=now() WHERE order_id=second_hold;
 IF public.welcome_first_order_eligible(buyer) IS DISTINCT FROM false OR
    public.welcome_first_order_eligible(duplicate_email) IS DISTINCT FROM false
 THEN RAISE EXCEPTION 'Refund reopened eligibility'; END IF;
 RAISE NOTICE 'PASS WELCOME III reservation expiry, retry, paid, partial and full refund, London reporting, repeat purchase';
END $$;
ROLLBACK;
