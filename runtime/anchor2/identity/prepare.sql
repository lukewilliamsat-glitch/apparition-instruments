-- Disposable WELCOME dependencies and two identity-linked orders.
-- Auth has already populated auth.users. All other customer details are empty.
REVOKE ALL ON FUNCTION public.coronation122b_save_rule(uuid,integer,jsonb) FROM PUBLIC;
ALTER TABLE public.orders ADD FOREIGN KEY(owner_user_id) REFERENCES auth.users(id);
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY identity_fixture_own ON public.orders FOR SELECT TO authenticated
 USING (owner_user_id = nullif(current_setting('request.jwt.claim.sub',true),'')::uuid);
GRANT SELECT ON public.orders TO authenticated;
-- Resolve fixture admin access against an operator list, independent of user metadata.
CREATE TABLE coronation122b.fixture_operators(actor uuid PRIMARY KEY);
INSERT INTO coronation122b.fixture_operators SELECT id FROM auth.users WHERE email='new@example.test';
CREATE OR REPLACE FUNCTION coronation122b.admin_actor() RETURNS uuid
 LANGUAGE plpgsql SET search_path='' AS $$
DECLARE actor_id uuid;
BEGIN
 SELECT actor INTO actor_id FROM coronation122b.fixture_operators
  WHERE actor=nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;
 IF actor_id IS NULL THEN RAISE EXCEPTION 'Fixture admin required' USING ERRCODE='42501'; END IF;
 RETURN actor_id;
END$$;
INSERT INTO coronation122b.rules(id,code) VALUES
 ('00000000-0000-4000-8000-000000000001','APPARITION10');
INSERT INTO public.orders
 SELECT CASE WHEN email='new@example.test' THEN '20000000-0000-4000-8000-000000000001'::uuid
             ELSE '20000000-0000-4000-8000-000000000002'::uuid END,
        'WEBSITE',id,'unpaid','{}',558,0,NULL FROM auth.users;
INSERT INTO coronation122b.checkout_quotes
 SELECT id,40,'[{"id":"00000000-0000-4000-8000-000000000001","discountMinor":40}]'
 FROM public.orders;
DO $$
BEGIN
 IF (SELECT count(*) FROM auth.users) <> 2 OR (SELECT count(*) FROM auth.identities) <> 2 OR
    (SELECT count(*) FROM auth.users WHERE email_confirmed_at IS NOT NULL) <> 1 OR
    public.welcome_first_order_eligible((SELECT id FROM auth.users WHERE email='new@example.test'))
      IS DISTINCT FROM TRUE OR
    public.welcome_first_order_eligible((SELECT id FROM auth.users WHERE email='other@example.test'))
      IS DISTINCT FROM FALSE
 THEN RAISE EXCEPTION 'Unexpected source identity state'; END IF;
END$$;
INSERT INTO coronation122b.claims(order_id,rule_id,rule_revision)
 VALUES ('20000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001',1);
UPDATE public.orders SET payment_status='paid',paid_at='2026-09-12 12:00:00+00'
 WHERE id='20000000-0000-4000-8000-000000000001';
