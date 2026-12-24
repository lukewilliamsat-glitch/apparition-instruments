\set ON_ERROR_STOP on
DO $test$ BEGIN
 IF current_database() !~ '^herald3_offer_ci_[0-9]+$'
    OR current_user <> 'postgres'
    OR public.welcome_offer_available()
    OR (SELECT count(*) FROM coronation122b.rules WHERE state='paused' AND revision=3) <> 1
 THEN RAISE EXCEPTION 'Expected a disposable WELCOME IV database'; END IF;
END $test$;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon,authenticated,service_role;
CREATE SCHEMA fixture;
CREATE SCHEMA dominion79;
CREATE SCHEMA ironclad69;

-- Synthetic tables contain only fields touched by the released functions.
CREATE TABLE auth.users(id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz);
CREATE TABLE public.orders(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_user_id uuid, sales_channel text NOT NULL DEFAULT 'WEBSITE',
 customer jsonb NOT NULL DEFAULT '{}', payment_status text NOT NULL DEFAULT 'unpaid', paid_at timestamptz,
 total_pence bigint NOT NULL DEFAULT 0, refunded_pence bigint NOT NULL DEFAULT 0, subtotal_pence bigint,
 delivery_pence bigint, currency text DEFAULT 'GBP', request_id uuid UNIQUE, request_hash text,
 delivery jsonb, delivery_service jsonb, items jsonb, reference text DEFAULT 'FIXTURE'
);
CREATE TABLE coronation122b.checkout_quotes(
 order_id uuid PRIMARY KEY REFERENCES public.orders, quote_id text NOT NULL, original_minor bigint NOT NULL,
 discount_minor bigint NOT NULL, offers jsonb NOT NULL
);
CREATE TABLE coronation122b.claims(
 order_id uuid NOT NULL REFERENCES public.orders, rule_id uuid NOT NULL REFERENCES coronation122b.rules,
 rule_revision integer NOT NULL, claimed_at timestamptz NOT NULL DEFAULT now(), released_at timestamptz,
 welcome_email_sha256 bytea, welcome_owner uuid
);
ALTER TABLE public.components ADD COLUMN category text, ADD COLUMN sku text, ADD COLUMN active boolean,
 ADD COLUMN individually boolean, ADD COLUMN sale_price bigint;
CREATE TABLE public.inventory(component_id text PRIMARY KEY, quantity bigint, stock_unit text);
CREATE TABLE dominion79.lifecycle_control(singleton boolean PRIMARY KEY, mode text);
CREATE TABLE dominion79.holds(
 order_id uuid PRIMARY KEY REFERENCES public.orders, owner_key text NOT NULL, components jsonb, selection jsonb,
 order_items_hash bytea, ends_at timestamptz, state text NOT NULL DEFAULT 'held'
);
CREATE TABLE dominion79.hold_lines(order_id uuid, component_id text, quantity bigint, picked_units uuid[]);
CREATE TABLE dominion79.active_units(unit_id uuid PRIMARY KEY, order_id uuid);
CREATE TABLE ironclad69.measurements(id uuid, batch_id uuid, quality text);
CREATE TABLE ironclad69.batches(id uuid, component_id text);
CREATE TABLE ironclad69.set_members(set_id uuid, unit_id uuid, active boolean);
CREATE TABLE ironclad69.sets(id uuid, component_id text, state text);
INSERT INTO dominion79.lifecycle_control VALUES (true,'accepting');
INSERT INTO public.components VALUES ('fixture-cap','capacitors','FIXTURE-CAP',true,true,399);
INSERT INTO public.inventory VALUES ('fixture-cap',100,'item');

-- Boundaries are fixed. Price, offer, eligibility and reservation logic are not mocked.
CREATE FUNCTION public.assert_store_accepting_orders() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION ironclad69.reservations(text) RETURNS bigint LANGUAGE sql AS $$ SELECT 0::bigint $$;
CREATE FUNCTION public.overseer_delivery_options(bigint,jsonb) RETURNS jsonb LANGUAGE sql AS $$
 SELECT '[{"id":"standard","price":199}]'::jsonb
$$;
CREATE FUNCTION coronation122b.catalogue_lines(jsonb) RETURNS jsonb LANGUAGE sql AS $$
 SELECT '[{"name":"Fixture capacitor","productId":"fixture-cap","sku":"FIXTURE-CAP","type":"component","quantity":1,"unitPrice":399,"currency":"GBP"}]'::jsonb
$$;
-- Stop at the reservation. Do not create a payment session.
CREATE FUNCTION public.convergence92_prepare(p_order uuid,p_owner text,p_expiration bigint)
 RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
 PERFORM dominion79.reserve(p_order,p_owner,to_timestamp(p_expiration));
 RETURN '{}'::jsonb;
END $$;

\ir released.sql
REVOKE ALL ON FUNCTION public.welcome_first_order_eligible(uuid),
 public.coronation122b_quote(jsonb,text), public.coronation122b_checkout(jsonb,text,bigint)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.welcome_first_order_eligible(uuid),
 public.coronation122b_quote(jsonb,text), public.coronation122b_checkout(jsonb,text,bigint) TO service_role;

-- Synthetic identities are UUIDs with a readable suffix. The two owners who share
-- an email simulate a deleted and recreated login, never a Gmail alias heuristic.
CREATE FUNCTION fixture.person(n int) RETURNS uuid LANGUAGE sql IMMUTABLE STRICT AS $$
 SELECT ('00000000-0000-0000-0000-' || lpad(n::text,12,'0'))::uuid
$$;
INSERT INTO auth.users VALUES
 (fixture.person(1),'owner@example.test',now()), (fixture.person(2),'unverified@example.test',NULL),
 (fixture.person(3),' NOT-AN-EMAIL ',now()), (fixture.person(4),' Owner@EXAMPLE.test ',now()),
 (fixture.person(5),'prior@example.test',now()), (fixture.person(6),'prior-guest@example.test',now()),
 (fixture.person(7),'ebay@example.test',now()), (fixture.person(8),'race@example.test',now()),
 (fixture.person(9),' Race@example.test ',now()), (fixture.person(10),'stack@example.test',now());

CREATE FUNCTION fixture.request(n int, code text DEFAULT 'APPARITION10') RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE items jsonb := '[{"product":"component","sku":"fixture-cap","quantity":1}]'; quote jsonb;
BEGIN
 quote:=public.coronation122b_quote(items,code);
 RETURN jsonb_build_object('items',items,'code',code,'ownerUserId',fixture.person(n),
   'quoteId',quote->'quoteId','requestId',gen_random_uuid(),'deliveryMethod','standard','expectedDeliveryPence',199);
END $$;
CREATE FUNCTION fixture.buy(request jsonb, deadline bigint) RETURNS jsonb LANGUAGE sql AS $$
 SELECT public.coronation122b_checkout(request,coalesce('account:'||(request->>'ownerUserId'),'guest:checkout'),deadline)
$$;
CREATE FUNCTION fixture.block(n int, expected_message text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM fixture.buy(fixture.request(n),extract(epoch FROM now())::bigint+3600);
 RAISE EXCEPTION 'Unexpected discount for fixture %',n USING ERRCODE='XX000';
EXCEPTION WHEN SQLSTATE 'PT409' THEN
 IF SQLERRM IS DISTINCT FROM expected_message THEN RAISE; END IF;
END $$;

-- Start from paused state restored by the WELCOME IV fixture.
DO $test$
BEGIN
 BEGIN
  PERFORM fixture.request(1);
  RAISE EXCEPTION 'Inactive code accepted' USING ERRCODE='XX000';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM<>'Code is unavailable for this basket' THEN RAISE; END IF;
 END;
END $test$;
SET fixture.uid = '1d77b12c-9393-4c97-85bc-1041528f79da';
SELECT public.welcome_campaign_config('active',3);
DO $test$
DECLARE
 denied text := 'Welcome code is not available for this customer';
 no_id text := 'Welcome code requires a verified email identity';
 n int; p text; request jsonb; result jsonb;
BEGIN
 IF public.welcome_offer_available() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Expected active test rule'; END IF;
 FOREACH n IN ARRAY ARRAY[NULL,2,3,404] LOOP
  IF public.welcome_first_order_eligible(fixture.person(n)) IS DISTINCT FROM false THEN RAISE EXCEPTION 'Invalid identity eligible'; END IF;
  PERFORM fixture.block(n,no_id);
 END LOOP;
 IF EXISTS (SELECT FROM public.orders) THEN RAISE EXCEPTION 'Blocked checkout left a partial order'; END IF;
 -- Guest checkout is still available without a discount.
 request:=fixture.request(NULL,NULL);
 result:=fixture.buy(request,extract(epoch FROM now())::bigint+3600);
 IF result->>'totalPence' IS DISTINCT FROM '598' OR EXISTS (SELECT FROM coronation122b.claims)
 THEN RAISE EXCEPTION 'Unexpected standard basket or claim'; END IF;
 UPDATE dominion79.holds SET state='expired' WHERE order_id=(result->>'id')::uuid;
 -- A previous website order on the same account or a guest order matching
 -- the current verified address disqualifies, even after a refund.
 FOREACH p IN ARRAY ARRAY['paid','partially_refunded','refunded'] LOOP
  INSERT INTO public.orders(owner_user_id,customer,payment_status) VALUES
   (fixture.person(5),'{"email":"old-address@example.test"}',p),
   (NULL,'{"email":"  PRIOR-guest@example.test "}',p);
  FOREACH n IN ARRAY ARRAY[5,6] LOOP
   IF public.welcome_first_order_eligible(fixture.person(n)) IS DISTINCT FROM false THEN RAISE EXCEPTION 'Prior sale accepted'; END IF;
   PERFORM fixture.block(n,denied);
  END LOOP;
  DELETE FROM public.orders WHERE payment_status=p;
 END LOOP;
 INSERT INTO public.orders(owner_user_id,customer,payment_status,sales_channel)
 VALUES (fixture.person(7),'{"email":"ebay@example.test"}','paid','EBAY');
 IF public.welcome_first_order_eligible(fixture.person(7)) IS DISTINCT FROM true THEN RAISE EXCEPTION 'Marketplace order blocked direct offer'; END IF;
 -- Non-website attempts are denied even if the account is new to the webstore.
 BEGIN
  PERFORM coronation122b.claim_code(o.id,r.id,r.revision) FROM public.orders o CROSS JOIN coronation122b.rules r WHERE o.sales_channel='EBAY';
  RAISE EXCEPTION 'Non-web claim accepted' USING ERRCODE='XX000';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN
  IF SQLERRM<>no_id THEN RAISE; END IF;
 END;
END $test$;
\echo 'PASS paused offer, guest total, unverified or invalid identity, prior account and guest orders, refunds and marketplace separation'

DO $test$
DECLARE
 request jsonb; result jsonb; replay jsonb; report jsonb; id_value uuid;
 deadline bigint:=extract(epoch FROM now())::bigint+3600;
 denied text := 'Welcome code is not available for this customer';
 stop_state text; n int; today date := (now() AT TIME ZONE 'Europe/London')::date;
BEGIN
 -- No signup, mailing list or consent record is required for this test owner.
 FOREACH stop_state IN ARRAY ARRAY['expired','released','consumed'] LOOP
  IF NOT public.welcome_first_order_eligible(fixture.person(1)) THEN RAISE EXCEPTION 'New or released owner blocked'; END IF;
  request:=fixture.request(1,' apparition10 ');
  result:=fixture.buy(request,deadline);
  id_value:=(result->>'id')::uuid;
  IF result->>'totalPence' IS DISTINCT FROM '558' OR NOT EXISTS(
   SELECT FROM public.orders o
   JOIN coronation122b.checkout_quotes q ON q.order_id=o.id
   JOIN coronation122b.claims c ON c.order_id=o.id
   JOIN dominion79.holds h ON h.order_id=o.id
   WHERE o.id=id_value AND q.original_minor=399 AND q.discount_minor=40
     AND o.subtotal_pence=359 AND o.delivery_pence=199 AND o.total_pence=558
     AND c.welcome_owner=fixture.person(1) AND c.welcome_email_sha256 IS NOT NULL AND c.released_at IS NULL
     AND h.state='held' AND h.components='{"fixture-cap":1}'
  ) THEN RAISE EXCEPTION 'Discount, delivery, claim or stock reservation differs'; END IF;
  replay:=fixture.buy(request,deadline);
  IF replay IS DISTINCT FROM result OR (SELECT count(*) FROM coronation122b.claims WHERE released_at IS NULL)<>1
     OR dominion79.unavailable('fixture-cap')<>1
  THEN RAISE EXCEPTION 'Retry duplicated a discount or stock hold'; END IF;
  -- Same account, and a new identity attached to the normalised email.
  FOREACH n IN ARRAY ARRAY[1,4] LOOP
   IF public.welcome_first_order_eligible(fixture.person(n)) IS DISTINCT FROM false THEN RAISE EXCEPTION 'Held identity still eligible'; END IF;
   PERFORM fixture.block(n,denied);
  END LOOP;
  report:=public.welcome_campaign_summary(today,today);
  IF report->>'redemptions' IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'Unpaid claim counted'; END IF;
  UPDATE dominion79.holds SET state=stop_state WHERE order_id=id_value;
  IF stop_state IN ('expired','released') THEN
   IF EXISTS (SELECT FROM coronation122b.claims WHERE released_at IS NULL)
      OR dominion79.unavailable('fixture-cap')<>0
      OR public.welcome_first_order_eligible(fixture.person(4)) IS DISTINCT FROM true
   THEN RAISE EXCEPTION 'Closed unpaid reservation still blocks a new order'; END IF;
  END IF;
 END LOOP;
 IF NOT EXISTS (SELECT FROM coronation122b.claims WHERE order_id=id_value AND released_at IS NULL)
 THEN RAISE EXCEPTION 'Consumed reservation released a discount'; END IF;
 UPDATE public.orders SET payment_status='paid',paid_at=now(),customer='{"email":"owner@example.test"}' WHERE id=id_value;
 PERFORM fixture.block(1,denied);
 PERFORM fixture.block(4,denied);
 report:=public.welcome_campaign_summary(today,today);
 IF (report @> '{"state":"active","redemptions":1,"discountMinor":40,"grossMinor":558,"afterRefundsMinor":558}'::jsonb)
    IS DISTINCT FROM true THEN RAISE EXCEPTION 'Expected one paid discounted order'; END IF;
 UPDATE public.orders SET payment_status='refunded',refunded_pence=558 WHERE id=id_value;
 report:=public.welcome_campaign_summary(today,today);
 IF (report @> '{"redemptions":1,"discountMinor":40,"refundMinor":558,"afterRefundsMinor":0}'::jsonb)
    IS DISTINCT FROM true THEN RAISE EXCEPTION 'Refund accounting differs'; END IF;
 PERFORM fixture.block(1,denied);
END $test$;
\echo 'PASS live pricing routines, 399p to 359p plus 199p delivery, idempotent replay, expiry, release, consumed hold, paid and refunded redemption reporting'

-- Save mismatched quote evidence only in this disposable transaction. Even a
-- valid identity is denied when pack savings or a second offer are included.
BEGIN;
DO $test$
DECLARE
 r coronation122b.rules; oid uuid; offers jsonb; quote_kind text;
BEGIN
 SELECT * INTO STRICT r FROM coronation122b.rules WHERE code='APPARITION10';
 INSERT INTO public.orders(owner_user_id) VALUES (fixture.person(10)) RETURNING id INTO oid;
 FOREACH quote_kind IN ARRAY ARRAY['pack','second_offer'] LOOP
  offers:=jsonb_build_array(jsonb_build_object('id',r.id,'discountMinor',40));
  IF quote_kind='second_offer' THEN
   offers:=offers||jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'discountMinor',10));
  END IF;
  INSERT INTO coronation122b.checkout_quotes VALUES(oid,'fixture',399,50,offers);
  BEGIN
   PERFORM coronation122b.claim_code(oid,r.id,r.revision);
   RAISE EXCEPTION 'Unexpected stacked offer' USING ERRCODE='XX000';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN
   IF SQLERRM<>'Welcome code cannot be combined with other offers' THEN RAISE; END IF;
  END;
  DELETE FROM coronation122b.checkout_quotes WHERE order_id=oid;
 END LOOP;
END $test$;
ROLLBACK;
\echo 'PASS non-combinable code rejects both other offers and pack savings'
