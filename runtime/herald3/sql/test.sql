\set ON_ERROR_STOP on
-- Disposable PostgreSQL only. Nothing here calls an Edge Function, a mail
-- transport, a live database, a payment provider or a real customer address.
DO $check$
BEGIN
 IF current_database() <> 'herald3_mail' OR current_user <> 'postgres'
    OR EXISTS (SELECT FROM pg_namespace WHERE nspname IN ('auth','bulletin','coronation122b'))
    OR EXISTS (SELECT FROM pg_class WHERE relnamespace='public'::regnamespace)
    OR EXISTS (SELECT FROM pg_proc WHERE pronamespace='public'::regnamespace)
 THEN RAISE EXCEPTION 'Use an empty local herald3_mail database as postgres'; END IF;
END $check$;

SELECT format('CREATE ROLE %I NOLOGIN',candidate)
FROM (VALUES ('anon'),('authenticated'),('service_role')) AS roles(candidate)
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname=candidate)
\gexec

CREATE SCHEMA bulletin;
REVOKE ALL ON SCHEMA bulletin FROM PUBLIC,anon,authenticated,service_role;
CREATE SCHEMA fixture;
CREATE SCHEMA coronation122b;
CREATE TABLE public.admin_members(user_id uuid PRIMARY KEY);
INSERT INTO public.admin_members VALUES ('10000000-0000-0000-0000-000000000001');
CREATE TABLE bulletin.members(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email text NOT NULL UNIQUE,
 state text DEFAULT 'pending',requested timestamptz DEFAULT now(),confirmed timestamptz,withdrawn timestamptz,
 proof bytea,stop uuid UNIQUE DEFAULT gen_random_uuid(),
 consent text DEFAULT 'Workshop news, product releases and offers by email · v1'
);
CREATE TABLE bulletin.issues(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),subject text NOT NULL,body text NOT NULL,
 editor uuid NOT NULL,revision uuid DEFAULT gen_random_uuid(),edited timestamptz DEFAULT now(),started timestamptz
);
CREATE TABLE bulletin.outbox(
 issue uuid NOT NULL REFERENCES bulletin.issues(id),member uuid NOT NULL REFERENCES bulletin.members(id),
 consent_at timestamptz,state text DEFAULT 'waiting',touched timestamptz,PRIMARY KEY(issue,member)
);
CREATE INDEX outbox_issue_state_idx ON bulletin.outbox(issue,state);
ALTER TABLE bulletin.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE bulletin.issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE bulletin.outbox ENABLE ROW LEVEL SECURITY;
CREATE TABLE coronation122b.rules(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),revision integer,kind text,state text,name text,description text,
 starts_at timestamptz,ends_at timestamptz,code text,priority integer,data jsonb
);
INSERT INTO coronation122b.rules(revision,kind,state,name,description,code,priority,data)
VALUES (1,'offer','paused','Apparition Welcome Offer',
 '10% off eligible first direct order merchandise, verified email required. Cannot be combined with other offers.',
 'APPARITION10',0,'{"all":true,"products":[],"categories":[],"exclude":[],"stacking":"exclusive",
 "tiers":[{"minimum":1,"type":"percent","value":1000}]}');
\ir ../../welcome4/sql/migration.sql
\ir prior.sql

-- Model the state at rollout. A subscriber, a withdrawn address and two
-- pending tickets all predate the wrapper. No one should be mailed at install.
INSERT INTO bulletin.members(email,state,requested,confirmed,withdrawn) VALUES
 ('previous@example.test','active',now()-interval '2 days',now()-interval '47 hours',NULL),
 ('former@example.test','removed',now()-interval '4 days',now()-interval '3 days',now()-interval '2 days');
CREATE TABLE fixture.tickets AS
 SELECT address,public.apparition_letters('join',jsonb_build_object('email',address))->>'ticket' AS token
 FROM (VALUES ('old-valid@example.test'),('old-expired@example.test')) AS addresses(address);
UPDATE bulletin.members SET requested=now()-interval '25 hours' WHERE email='old-expired@example.test';
CREATE TABLE fixture.before_install AS TABLE bulletin.members;

-- Supabase projects can grant default access to new public functions.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA bulletin GRANT ALL ON TABLES TO anon,authenticated,service_role;
\ir migration.sql

CREATE FUNCTION fixture.check_ok(b boolean,msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF b IS DISTINCT FROM true THEN RAISE EXCEPTION 'HERALD III fixture failed: %',msg; END IF; END $$;
CREATE FUNCTION fixture.admin(action_name text,payload jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE sql AS $$
 SELECT public.herald3_letters(action_name,payload,'10000000-0000-0000-0000-000000000001')
$$;
CREATE FUNCTION fixture.request_mail(address text) RETURNS text LANGUAGE sql AS $$
 SELECT public.herald3_letters('join',jsonb_build_object('email',address))->>'ticket'
$$;
CREATE FUNCTION fixture.enable(state boolean,version integer) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM fixture.check_ok(fixture.admin('welcome_config',jsonb_build_object('enabled',state,'revision',version))
   = '{"ok":true}'::jsonb,'settings write');
END $$;
CREATE FUNCTION fixture.confirm_mail(ticket text) RETURNS jsonb LANGUAGE sql AS $$
 SELECT public.herald3_letters('confirm',jsonb_build_object('token',ticket))
$$;
CREATE FUNCTION fixture.stop_mail(address text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE stop_key uuid;
BEGIN
 SELECT stop INTO STRICT stop_key FROM bulletin.members WHERE email=address;
 PERFORM fixture.check_ok(public.herald3_letters('stop',jsonb_build_object('token',stop_key))='{"ok":true}'::jsonb,'stop');
END $$;

DO $test$
DECLARE u text; a text; desk jsonb; token_value text;
BEGIN
 PERFORM fixture.check_ok(NOT EXISTS(
   (SELECT * FROM bulletin.members EXCEPT SELECT * FROM fixture.before_install)
   UNION ALL (SELECT * FROM fixture.before_install EXCEPT SELECT * FROM bulletin.members)
 ),'recipient state or existing proof modified at install');
 PERFORM fixture.check_ok(NOT EXISTS(SELECT FROM bulletin.welcome_receipts)
  AND NOT EXISTS(SELECT FROM bulletin.outbox) AND NOT public.welcome_offer_available(),'no initial send, offer or receipt');
 PERFORM fixture.check_ok((SELECT count(*)=2 FROM pg_class WHERE relnamespace='bulletin'::regnamespace
  AND relname IN ('welcome_config','welcome_receipts') AND relrowsecurity),'private tables use RLS');
 FOREACH u IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  PERFORM fixture.check_ok(has_function_privilege(u,'public.herald3_letters(text,jsonb,uuid)','EXECUTE')=(u='service_role')
   AND NOT has_table_privilege(u,'bulletin.welcome_config','SELECT,INSERT,UPDATE,DELETE')
   AND NOT has_table_privilege(u,'bulletin.welcome_receipts','SELECT,INSERT,UPDATE,DELETE'),'privileges for '||u);
 END LOOP;
 FOREACH a IN ARRAY ARRAY['desk','welcome_config','remove','save','discard','launch','claim','finish'] LOOP
  BEGIN
   PERFORM public.herald3_letters(a,'{}','10000000-0000-0000-0000-000000000002');
   RAISE EXCEPTION 'Non-admin accepted for %',a;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
   PERFORM public.herald3_letters(a,'{}',NULL);
   RAISE EXCEPTION 'Missing actor accepted for %',a;
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
 desk:=fixture.admin('desk');
 PERFORM fixture.check_ok(desk @> '{"active":1,"removed":1,"pending":2,"welcomeConfig":{"revision":1,"enabled":false,"offer":false}}'
  AND desk->'welcomeCounts'='{}'::jsonb,'initial dashboard');
 PERFORM fixture.check_ok(NOT EXISTS(SELECT FROM jsonb_array_elements(desk->'members') m
   WHERE m ?| ARRAY['proof','stop','receipt','token','consent'] OR m->'welcome' IS DISTINCT FROM 'null'::jsonb),
   'no secret or invented status for existing subscribers');
 SELECT token INTO STRICT token_value FROM fixture.tickets WHERE address='old-expired@example.test';
 PERFORM fixture.check_ok(fixture.confirm_mail(token_value)='{"ok":false}'::jsonb,'expired old ticket');
 SELECT token INTO STRICT token_value FROM fixture.tickets WHERE address='old-valid@example.test';
 PERFORM fixture.check_ok(fixture.confirm_mail(token_value)='{"ok":true}'::jsonb,'valid pre-rollout ticket remains usable');
 PERFORM fixture.check_ok(fixture.confirm_mail(token_value)='{"ok":false}'::jsonb,'consumed old ticket replay');
 PERFORM fixture.check_ok((SELECT count(*)=1 FROM bulletin.welcome_receipts
   WHERE outcome='held' AND consent='Workshop news, product releases and offers by email · v1'),'prior consent and held outcome');
END $test$;
\echo 'PASS service permissions, admin roles, prior consent, valid and expired old links, replay and non-retroactive installation'

-- Use the same limited RPC entry point as the Edge Function.
SET ROLE service_role;
DO $test$
BEGIN
 IF public.herald3_letters('join','{"email":"  New@EXAMPLE.TEST " }')->>'ticket' IS NULL
 THEN RAISE EXCEPTION 'Expected new confirmation ticket'; END IF;
END $test$;
RESET ROLE;

DO $test$
DECLARE req text; receipt_id uuid; ack jsonb; item jsonb; desk jsonb;
BEGIN
 PERFORM fixture.check_ok((SELECT count(*)=1 FROM bulletin.members
  WHERE email='new@example.test' AND state='pending' AND proof IS NOT NULL AND confirmed IS NULL
    AND consent='I’d like workshop news, product releases and offers by email from Apparition Instruments Ltd.'),
    'normalised pending consent');
 PERFORM fixture.check_ok(fixture.request_mail('new@example.test') IS NULL
  AND fixture.request_mail('previous@example.test') IS NULL,'cooldown and active subscriber suppression');
 PERFORM fixture.check_ok(fixture.confirm_mail(gen_random_uuid()::text)='{"ok":false}'::jsonb,'wrong proof rejected');
 UPDATE bulletin.members SET requested=now()-interval '16 minutes' WHERE email='new@example.test';
 req:=fixture.request_mail('new@example.test');
 PERFORM fixture.check_ok(req IS NOT NULL AND fixture.confirm_mail(req)='{"ok":true}'::jsonb,'paused welcome does not block confirmation');
 PERFORM fixture.enable(true,1);
 BEGIN
  PERFORM fixture.enable(false,1);
  RAISE EXCEPTION 'Stale configuration accepted' USING ERRCODE='XX000';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Refresh welcome settings' THEN RAISE; END IF; END;
 BEGIN
  PERFORM fixture.admin('welcome_config','{"enabled":"false","revision":2}');
  RAISE EXCEPTION 'String boolean accepted' USING ERRCODE='XX000';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Check welcome settings' THEN RAISE; END IF; END;
 PERFORM fixture.check_ok((SELECT count(*)=2 FROM bulletin.welcome_receipts WHERE outcome='held'),'two held receipts');
 FOR receipt_id IN SELECT id FROM bulletin.welcome_receipts LOOP
  PERFORM fixture.check_ok(public.herald3_letters('welcome_claim',jsonb_build_object('receipt',receipt_id))='{}'::jsonb,
   'enabling must not release held mail');
 END LOOP;
 PERFORM fixture.check_ok(NOT EXISTS(SELECT FROM bulletin.welcome_receipts r JOIN bulletin.members m ON r.member=m.id
  WHERE m.email='previous@example.test'),'no historical backfill');
 req:=fixture.request_mail('first@example.test');
 ack:=fixture.confirm_mail(req);
 PERFORM fixture.check_ok(ack->>'ok'='true' AND ack ? 'receipt' AND NOT ack ?| ARRAY['email','token'],'eligible confirmation receipt');
 PERFORM fixture.check_ok(fixture.confirm_mail(req)='{"ok":false}'::jsonb,'no second receipt on replay');
 desk:=fixture.admin('desk','{"search":"first@","filter":"active","offset":0}');
 PERFORM fixture.check_ok(desk #>> '{members,0,welcome}'='unknown' AND desk #>> '{welcomeCounts,unknown}'='1'
  AND jsonb_array_length(desk->'members')=1,'pending claim shown as unconfirmed delivery');
 item:=public.herald3_letters('welcome_claim',ack);
 PERFORM fixture.check_ok(item @> '{"email":"first@example.test","offer":false}' AND item->>'token' IS NOT NULL,
   'generic welcome when offer is off');
 PERFORM fixture.check_ok(public.herald3_letters('welcome_claim',ack)='{}'::jsonb,'unknown outcome never retried');
 PERFORM public.herald3_letters('welcome_finish',ack||'{"result":"accepted"}');
 PERFORM public.herald3_letters('welcome_finish',ack||'{"result":"failed"}');
 PERFORM fixture.check_ok((SELECT outcome='accepted' AND NOT offer FROM bulletin.welcome_receipts
   WHERE id=(ack->>'receipt')::uuid),'first definitive outcome retained');

 ack:=fixture.confirm_mail(fixture.request_mail('offer@example.test'));
 UPDATE coronation122b.rules SET state='active';
 item:=public.herald3_letters('welcome_claim',ack);
 PERFORM fixture.check_ok(item @> '{"email":"offer@example.test","offer":true}','live rule read at claim time');
 PERFORM public.herald3_letters('welcome_finish',ack||'{"result":"failed"}');
 PERFORM fixture.check_ok(public.herald3_letters('welcome_claim',ack)='{}'::jsonb,'failed welcome cannot be claimed again');
 ack:=fixture.confirm_mail(fixture.request_mail('timeout@example.test'));
 UPDATE coronation122b.rules SET state='paused';
 item:=public.herald3_letters('welcome_claim',ack);
 PERFORM fixture.check_ok(item @> '{"offer":false}','pause between confirmation and dispatch');
 PERFORM public.herald3_letters('welcome_finish',ack||'{"result":"unknown"}');
 PERFORM fixture.check_ok(public.herald3_letters('welcome_claim',ack)='{}'::jsonb,'ambiguous transport outcome cannot be re-sent');
 desk:=fixture.admin('desk','{"search":"offer@","filter":"active"}');
 PERFORM fixture.check_ok(desk #>> '{members,0,welcome}'='failed'
    AND desk->'welcomeCounts' @> '{"held":2,"accepted":1,"failed":1,"unknown":1}'
    AND desk->'welcomeConfig' @> '{"enabled":true,"revision":2,"offer":false}','per-member and global delivery status');
END $test$;
\echo 'PASS double opt-in, throttling, replay, config revisions, held and uncertain mail, offer at claim, status and filtering'

DO $test$
DECLARE old_ack jsonb; new_ack jsonb; pending_ack jsonb; paused_ack jsonb; stop_key uuid; desk jsonb;
BEGIN
 old_ack:=fixture.confirm_mail(fixture.request_mail('withdraw@example.test'));
 SELECT stop INTO STRICT stop_key FROM bulletin.members WHERE email='withdraw@example.test';
 PERFORM fixture.stop_mail('withdraw@example.test');
 PERFORM fixture.stop_mail('withdraw@example.test');
 PERFORM fixture.check_ok(public.herald3_letters('welcome_claim',old_ack)='{}'::jsonb,
   'withdrawal immediately before welcome claim');
 PERFORM fixture.check_ok((SELECT outcome='skipped' FROM bulletin.welcome_receipts
   WHERE id=(old_ack->>'receipt')::uuid),'skipped receipt recorded');
 -- A removed address may rejoin only by proving a new request.
 UPDATE bulletin.members SET requested=now()-interval '16 minutes' WHERE email='withdraw@example.test';
 new_ack:=fixture.confirm_mail(fixture.request_mail('withdraw@example.test'));
 PERFORM fixture.check_ok(new_ack ? 'receipt' AND (new_ack->>'receipt')<>(old_ack->>'receipt'),'separate consent receipt');
 PERFORM fixture.check_ok(public.herald3_letters('stop',jsonb_build_object('token',stop_key))='{"ok":false}'::jsonb,
   'old unsubscribe link cannot withdraw new consent');
 PERFORM fixture.check_ok(public.herald3_letters('welcome_claim',new_ack)->>'email'='withdraw@example.test',
   'new confirmed signup may receive a welcome');
 old_ack:=fixture.confirm_mail(fixture.request_mail('superseded@example.test'));
 PERFORM fixture.stop_mail('superseded@example.test');
 UPDATE bulletin.members SET requested=now()-interval '16 minutes' WHERE email='superseded@example.test';
 new_ack:=fixture.confirm_mail(fixture.request_mail('superseded@example.test'));
 PERFORM fixture.check_ok(public.herald3_letters('welcome_claim',old_ack)='{}'::jsonb,
   'prior confirmation cannot be claimed against rejoined address');
 PERFORM fixture.check_ok(public.herald3_letters('welcome_claim',new_ack)->>'email'='superseded@example.test',
   'current confirmation still works');
 pending_ack:=fixture.confirm_mail(fixture.request_mail('pending@example.test'));
 paused_ack:=fixture.confirm_mail(fixture.request_mail('paused@example.test'));
 PERFORM fixture.enable(false,2);
 PERFORM fixture.check_ok(public.herald3_letters('welcome_claim',paused_ack)='{}'::jsonb,'pause blocks in-flight welcome');
 PERFORM fixture.enable(true,3);
 PERFORM fixture.check_ok(public.herald3_letters('welcome_claim',pending_ack)='{}'::jsonb,'resume does not release old mail');
 PERFORM fixture.check_ok((SELECT count(*)=2 FROM bulletin.welcome_receipts
   WHERE id IN ((pending_ack->>'receipt')::uuid,(paused_ack->>'receipt')::uuid) AND outcome='skipped'),'pause evidence');
 desk:=fixture.admin('desk','{"search":"withdraw@","filter":"active"}');
 PERFORM fixture.check_ok(jsonb_array_length(desk->'members')=1 AND desk #>> '{members,0,welcome}'='unknown'
    AND desk->'welcomeCounts' @> '{"skipped":4,"held":2}','rejoined user has one dashboard record and historical totals');
END $test$;
\echo 'PASS withdrawal, repeat opt-out, fresh consent, stale ticket suppression and pause/resume'

DO $test$
DECLARE issue_id uuid; rev uuid; payload jsonb; current_desk jsonb; row_data jsonb; n int:=0;
BEGIN
 -- Launch is never a send. All of these SQL claims stay inside this test DB.
 issue_id:=(fixture.admin('save','{"subject":"Fixture test","body":"Workshop update"}')->>'id')::uuid;
 SELECT revision INTO STRICT rev FROM bulletin.issues WHERE id=issue_id;
 current_desk:=fixture.admin('desk');
 payload:=jsonb_build_object('id',issue_id,'revision',rev,'count',current_desk->'active','audience',current_desk->'audience');
 PERFORM fixture.stop_mail('previous@example.test');
 BEGIN
  PERFORM fixture.admin('launch',payload);
  RAISE EXCEPTION 'Stale audience accepted' USING ERRCODE='XX000';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'Audience changed' THEN RAISE; END IF; END;
 PERFORM fixture.check_ok(NOT EXISTS(SELECT FROM bulletin.outbox),'no rows queued for stale audience');
 current_desk:=fixture.admin('desk');
 payload:=jsonb_build_object('id',issue_id,'revision',rev,'count',current_desk->'active','audience',current_desk->'audience');
 PERFORM fixture.admin('launch',payload);
 PERFORM fixture.check_ok((SELECT count(*)=(current_desk->>'active')::integer FROM bulletin.outbox WHERE issue=issue_id)
   AND NOT EXISTS(SELECT FROM bulletin.outbox o JOIN bulletin.members m ON m.id=o.member
    WHERE o.issue=issue_id AND (m.state<>'active' OR o.consent_at IS DISTINCT FROM m.confirmed)),
   'only subscribers with current consent queued');
 -- A withdrawal and a withdrawal plus reconfirmation must both nullify
 -- pre-existing queue entries, even when they happen just before claim.
 PERFORM fixture.stop_mail('first@example.test');
 PERFORM fixture.stop_mail('new@example.test');
 UPDATE bulletin.members SET requested=now()-interval '16 minutes' WHERE email='new@example.test';
 PERFORM fixture.confirm_mail(fixture.request_mail('new@example.test'));
 LOOP
  row_data:=fixture.admin('claim',jsonb_build_object('id',issue_id));
  EXIT WHEN NOT row_data ? 'member';
  n:=n+1;
  PERFORM fixture.check_ok(n<50 AND row_data->>'email' NOT IN ('previous@example.test','first@example.test','new@example.test')
    AND row_data->>'token' IS NOT NULL,'stale or unsubscribed member claimed');
  PERFORM fixture.admin('finish',jsonb_build_object('id',issue_id,'member',row_data->'member','result','accepted'));
 END LOOP;
 PERFORM fixture.check_ok(n=(current_desk->>'active')::integer-2 AND n>0
    AND (SELECT count(*)=2 FROM bulletin.outbox WHERE issue=issue_id AND state='skipped')
    AND NOT EXISTS(SELECT FROM bulletin.outbox WHERE issue=issue_id AND state NOT IN ('accepted','skipped')),
    'late opt-outs excluded and other recipients accounted for');
 PERFORM fixture.check_ok(fixture.admin('claim',jsonb_build_object('id',issue_id))='{}'::jsonb,'no duplicate issue claims');
END $test$;
\echo 'PASS stale audience rejected, opt-outs before launch or claim skipped, reconfirmation excluded from an old issue'

-- Simulate a stalled delivery worker without sleeping or changing the clock.
BEGIN;
DO $test$
DECLARE stale jsonb; age timestamptz:=now()-interval '6 minutes';
BEGIN
 UPDATE bulletin.welcome_config SET changed_at=now()-interval '30 minutes';
 stale:=fixture.confirm_mail(fixture.request_mail('slow@example.test'));
 UPDATE bulletin.members SET confirmed=age,requested=age-interval '1 minute' WHERE email='slow@example.test';
 UPDATE bulletin.welcome_receipts SET confirmed=age,requested=age-interval '1 minute' WHERE id=(stale->>'receipt')::uuid;
 PERFORM fixture.check_ok(public.herald3_letters('welcome_claim',stale)='{}'::jsonb,'delayed claim suppressed');
 PERFORM fixture.check_ok((SELECT outcome='skipped' FROM bulletin.welcome_receipts
    WHERE id=(stale->>'receipt')::uuid),'delayed claim permanently skipped');
END $test$;
ROLLBACK;
\echo 'PASS stale welcome never sent'
