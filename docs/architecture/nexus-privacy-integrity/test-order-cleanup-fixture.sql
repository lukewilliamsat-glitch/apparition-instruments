-- AI-010037 exact-order removal rehearsal. NOT a production installer.
-- Existing owner-authenticated deletion gate does not support this commercial-shaped fixture.
-- This candidate exercises deletion and retention of the stock ledger only.
-- A production version requires a specifically reviewed maintenance approval, exact live
-- dependency and row fingerprints, and a real authorised actor (never a simulated JWT).
BEGIN;
DO $guard$
BEGIN
 IF current_database() NOT LIKE 'nexus_privacy_fixture%' OR current_setting('nexus.disposable_fixture',true) IS DISTINCT FROM 'yes' THEN
  RAISE EXCEPTION 'Disposable fixture required';
 END IF;
END
$guard$;
-- Synthetic schema, matching the relevant observed production relationships.
CREATE SCHEMA cleanup_fixture;
CREATE TABLE cleanup_fixture.orders(id uuid PRIMARY KEY,reference text UNIQUE NOT NULL,channel text NOT NULL,status text NOT NULL,total_pence int NOT NULL);
CREATE TABLE cleanup_fixture.archive(order_id uuid PRIMARY KEY REFERENCES cleanup_fixture.orders(id));
CREATE TABLE cleanup_fixture.sync_orders(id int PRIMARY KEY,order_id uuid NOT NULL);
CREATE TABLE cleanup_fixture.packaging(order_id uuid PRIMARY KEY REFERENCES cleanup_fixture.orders(id),packaging_minor int NOT NULL);
CREATE TABLE cleanup_fixture.material(sku text PRIMARY KEY,quantity int NOT NULL);
CREATE TABLE cleanup_fixture.purchase(id int PRIMARY KEY,remaining int NOT NULL);
CREATE TABLE cleanup_fixture.movement(id int PRIMARY KEY,sku text NOT NULL REFERENCES cleanup_fixture.material(sku),quantity_delta int NOT NULL,resulting int NOT NULL,kind text NOT NULL,purchase_id int NOT NULL REFERENCES cleanup_fixture.purchase(id),order_id uuid REFERENCES cleanup_fixture.orders(id));
CREATE TABLE cleanup_fixture.audit(order_id uuid NOT NULL,reference text NOT NULL,action text NOT NULL,stock_disposition text NOT NULL,movement_id int NOT NULL);
INSERT INTO cleanup_fixture.orders VALUES
 ('00000000-0000-4000-8000-000000000037','AI-010037','EBAY','completed',749),
 ('00000000-0000-4000-8000-000000000038','FIXTURE-OTHER','EBAY','completed',1000);
INSERT INTO cleanup_fixture.archive VALUES ('00000000-0000-4000-8000-000000000037');
INSERT INTO cleanup_fixture.sync_orders SELECT i,'00000000-0000-4000-8000-000000000037' FROM generate_series(1,6) i;
INSERT INTO cleanup_fixture.sync_orders VALUES (7,'00000000-0000-4000-8000-000000000038');
INSERT INTO cleanup_fixture.packaging VALUES ('00000000-0000-4000-8000-000000000037',10);
INSERT INTO cleanup_fixture.material VALUES ('PKG-BUBBLE-01',135);
INSERT INTO cleanup_fixture.purchase VALUES(1,1);
INSERT INTO cleanup_fixture.movement VALUES
 (1,'PKG-BUBBLE-01',-1,136,'historical_adjustment',1,'00000000-0000-4000-8000-000000000037'),
 (2,'PKG-BUBBLE-01',-1,135,'packed',1,'00000000-0000-4000-8000-000000000038');
CREATE FUNCTION cleanup_fixture.remove_exact_test(p_reference text)
RETURNS boolean LANGUAGE plpgsql AS $body$
DECLARE t cleanup_fixture.orders%ROWTYPE; m cleanup_fixture.movement%ROWTYPE; n int;
BEGIN
 IF p_reference IS DISTINCT FROM 'AI-010037' THEN RAISE EXCEPTION 'Outside exact test scope'; END IF;
 SELECT * INTO t FROM cleanup_fixture.orders WHERE reference=p_reference FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF t.channel<>'EBAY' OR t.status<>'completed' OR t.total_pence<>749
 OR (SELECT count(*) FROM cleanup_fixture.archive WHERE order_id=t.id)<>1
 OR (SELECT count(*) FROM cleanup_fixture.sync_orders WHERE order_id=t.id)<>6
 OR (SELECT count(*) FROM cleanup_fixture.packaging WHERE order_id=t.id AND packaging_minor=10)<>1
 OR (SELECT count(*) FROM cleanup_fixture.movement WHERE order_id=t.id)<>1 THEN RAISE EXCEPTION 'Unexpected fixture state'; END IF;
 SELECT * INTO STRICT m FROM cleanup_fixture.movement WHERE order_id=t.id FOR UPDATE;
 IF m.sku<>'PKG-BUBBLE-01' OR m.quantity_delta<>-1 OR m.kind<>'historical_adjustment' THEN RAISE EXCEPTION 'Unexpected stock effect'; END IF;
 -- Do not replenish unverified physical stock. Preserve original movement and batch.
 INSERT INTO cleanup_fixture.audit VALUES(t.id,t.reference,'delete-test','preserve-stock-unverified-physical-use',m.id);
 UPDATE cleanup_fixture.movement SET order_id=NULL WHERE id=m.id AND order_id=t.id;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Movement mismatch'; END IF;
 DELETE FROM cleanup_fixture.sync_orders WHERE order_id=t.id;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>6 THEN RAISE EXCEPTION 'Sync mismatch'; END IF;
 DELETE FROM cleanup_fixture.packaging WHERE order_id=t.id;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Packaging mismatch'; END IF;
 DELETE FROM cleanup_fixture.archive WHERE order_id=t.id;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Archive mismatch'; END IF;
 DELETE FROM cleanup_fixture.orders WHERE id=t.id AND reference=p_reference;
 GET DIAGNOSTICS n=ROW_COUNT; IF n<>1 THEN RAISE EXCEPTION 'Order mismatch'; END IF;
 RETURN true;
END
$body$;
DO $tests$
DECLARE before_other jsonb; before_move jsonb;
BEGIN
 SELECT to_jsonb(o) INTO before_other FROM cleanup_fixture.orders o WHERE reference='FIXTURE-OTHER';
 SELECT to_jsonb(m)-'order_id' INTO before_move FROM cleanup_fixture.movement m WHERE id=1;
 BEGIN
  PERFORM cleanup_fixture.remove_exact_test('FIXTURE-OTHER');
  RAISE EXCEPTION 'Wrong target unexpectedly accepted';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Outside exact test scope' THEN RAISE; END IF; END;
 -- Inject stale shape; rejection must preserve order and ledger.
 BEGIN
  UPDATE cleanup_fixture.orders SET total_pence=750 WHERE reference='AI-010037';
  PERFORM cleanup_fixture.remove_exact_test('AI-010037');
  RAISE EXCEPTION 'Stale fixture unexpectedly accepted';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Unexpected fixture state' THEN RAISE; END IF; END;
 IF NOT cleanup_fixture.remove_exact_test('AI-010037') THEN RAISE EXCEPTION 'Removal failed'; END IF;
 IF cleanup_fixture.remove_exact_test('AI-010037') THEN RAISE EXCEPTION 'Replay must be no-op'; END IF;
 IF EXISTS(SELECT FROM cleanup_fixture.orders WHERE reference='AI-010037')
 OR EXISTS(SELECT FROM cleanup_fixture.archive)
 OR EXISTS(SELECT FROM cleanup_fixture.packaging)
 OR EXISTS(SELECT FROM cleanup_fixture.sync_orders WHERE id<7)
 OR (SELECT count(*) FROM cleanup_fixture.audit)<>1
 OR (SELECT quantity FROM cleanup_fixture.material WHERE sku='PKG-BUBBLE-01')<>135
 OR (SELECT remaining FROM cleanup_fixture.purchase WHERE id=1)<>1
 OR (SELECT order_id FROM cleanup_fixture.movement WHERE id=1) IS NOT NULL
 OR (SELECT to_jsonb(m)-'order_id' FROM cleanup_fixture.movement m WHERE id=1) IS DISTINCT FROM before_move
 OR (SELECT to_jsonb(o) FROM cleanup_fixture.orders o WHERE reference='FIXTURE-OTHER') IS DISTINCT FROM before_other
 OR (SELECT count(*) FROM cleanup_fixture.sync_orders WHERE id=7)<>1 THEN
  RAISE EXCEPTION 'Cleanup invariant failed';
 END IF;
 RAISE NOTICE 'Exact target, stale rejection, removal, replay, stock and other order preservation passed';
END
$tests$;
ROLLBACK;
