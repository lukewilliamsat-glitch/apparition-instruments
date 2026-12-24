\set ON_ERROR_STOP on
-- Only in a new disposable PostgreSQL database. No network or live credentials.
DO $check$
BEGIN
  IF current_user <> 'postgres' OR current_database() IN ('postgres','template0','template1')
     OR EXISTS (SELECT FROM pg_namespace WHERE nspname IN ('auth','coronation122b'))
     OR EXISTS (SELECT FROM pg_class WHERE relnamespace = 'public'::regnamespace)
     OR EXISTS (SELECT FROM pg_proc WHERE pronamespace = 'public'::regnamespace)
  THEN RAISE EXCEPTION 'Run the WELCOME IV fixture in a new empty CI database as postgres';
  END IF;
END $check$;

-- Roles can already exist in a cluster that ran other release tests.
SELECT format('CREATE ROLE %I NOLOGIN', candidate)
FROM (VALUES ('anon'),('authenticated'),('service_role')) AS roles(candidate)
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = candidate)
\gexec

CREATE SCHEMA auth;
CREATE SCHEMA coronation122b;
REVOKE ALL ON SCHEMA coronation122b FROM PUBLIC, anon, authenticated;
CREATE TABLE public.admin_members(user_id uuid PRIMARY KEY);
CREATE TABLE public.components(id text PRIMARY KEY);
CREATE TABLE coronation122b.rules(
  id uuid PRIMARY KEY, revision integer NOT NULL, kind text, state text,
  name text, description text, starts_at timestamptz, ends_at timestamptz,
  code text, priority integer, data jsonb
);
CREATE TABLE coronation122b.rule_versions(
  id uuid, revision integer, actor uuid NOT NULL, body jsonb NOT NULL,
  PRIMARY KEY (id,revision)
);
-- Only the auth provider is simulated. The released role check, rule validation,
-- lifecycle and price calculation are exercised directly.
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $uid$
  SELECT nullif(current_setting('fixture.uid', true),'')::uuid
$uid$;
INSERT INTO public.admin_members VALUES ('1d77b12c-9393-4c97-85bc-1041528f79da');
\ir authority.sql
REVOKE ALL ON FUNCTION public.welcome_campaign_config(text,integer),
  public.coronation122b_save_rule(uuid,integer,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.welcome_campaign_config(text,integer) TO authenticated;

-- Exercise deployments where new functions inherit extra grants.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
\ir migration.sql

DO $check$
DECLARE f pg_proc%ROWTYPE; role_name text;
BEGIN
  SELECT * INTO STRICT f FROM pg_proc WHERE oid = 'public.welcome_offer_available()'::regprocedure;
  IF f.pronargs <> 0 OR f.prorettype <> 'boolean'::regtype OR f.proretset
     OR f.provolatile <> 's' OR NOT f.prosecdef OR NOT EXISTS (
       SELECT FROM unnest(f.proconfig) AS opts(opt) WHERE opt IN ('search_path=""','search_path='))
  THEN RAISE EXCEPTION 'Expected a scalar stable no-argument function with a fixed empty path'; END IF;
  IF EXISTS (
    SELECT FROM aclexplode(f.proacl) AS a WHERE a.grantee NOT IN
      (f.proowner,'anon'::regrole::oid,'authenticated'::regrole::oid)
      OR (a.grantee <> f.proowner AND a.is_grantable)
  ) THEN RAISE EXCEPTION 'Unexpected execute or grant authority'; END IF;
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF NOT has_function_privilege(role_name, f.oid, 'EXECUTE')
       OR has_schema_privilege(role_name,'coronation122b','USAGE')
       OR has_table_privilege(role_name,'coronation122b.rules','SELECT,INSERT,UPDATE,DELETE')
       OR has_table_privilege(role_name,'coronation122b.rule_versions','SELECT,INSERT,UPDATE,DELETE')
    THEN RAISE EXCEPTION 'Incorrect privileges for %', role_name; END IF;
  END LOOP;
  IF public.welcome_offer_available() IS DISTINCT FROM false OR EXISTS (SELECT FROM coronation122b.rules)
  THEN RAISE EXCEPTION 'Migration should leave an unconfigured system dormant'; END IF;
END $check$;

SET ROLE anon;
DO $check$
BEGIN
  IF public.welcome_offer_available() IS DISTINCT FROM false THEN RAISE EXCEPTION 'Unconfigured offer visible'; END IF;
  BEGIN
    PERFORM public.welcome_campaign_config('draft',0);
    RAISE EXCEPTION 'Anonymous campaign change allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM * FROM coronation122b.rules;
    RAISE EXCEPTION 'Anonymous rule read allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $check$;
RESET ROLE;

SET ROLE authenticated;
SET fixture.uid = '99eb0027-3427-4e20-a1de-8cddc70634a3';
DO $check$
BEGIN
  BEGIN
    PERFORM public.welcome_campaign_config('draft',0);
    RAISE EXCEPTION 'Non-admin campaign change allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $check$;
SET fixture.uid = '1d77b12c-9393-4c97-85bc-1041528f79da';
DO $check$
BEGIN
  BEGIN
    PERFORM public.welcome_campaign_config('active',0);
    RAISE EXCEPTION 'Activated without a draft' USING ERRCODE = 'XX000';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Create a draft before activation' THEN RAISE; END IF;
  END;
  IF public.welcome_campaign_config('draft',0) IS DISTINCT FROM '{"state":"draft","revision":1}'::jsonb
  THEN RAISE EXCEPTION 'Draft creation failed'; END IF;
  IF public.welcome_offer_available() IS DISTINCT FROM false THEN RAISE EXCEPTION 'Draft visible'; END IF;
  BEGIN
    PERFORM public.welcome_campaign_config('active',0);
    RAISE EXCEPTION 'Stale activation succeeded';
  EXCEPTION WHEN serialization_failure THEN NULL; END;
  IF public.welcome_campaign_config('active',1) IS DISTINCT FROM '{"state":"active","revision":2}'::jsonb
  THEN RAISE EXCEPTION 'Activation failed'; END IF;
END $check$;
RESET ROLE;
RESET fixture.uid;

BEGIN READ ONLY;
SET LOCAL ROLE anon;
DO $check$
BEGIN
  IF public.welcome_offer_available() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Guest cannot see active offer'; END IF;
END $check$;
SET LOCAL ROLE authenticated;
DO $check$
BEGIN
  IF public.welcome_offer_available() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Signed-in customer cannot see active offer'; END IF;
  BEGIN
    PERFORM public.welcome_campaign_config('paused',2);
    RAISE EXCEPTION 'Missing actor passed administration guard';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $check$;
COMMIT;

DO $check$
DECLARE offer coronation122b.rules; result jsonb; kind text;
BEGIN
  SELECT * INTO STRICT offer FROM coronation122b.rules;
  FOREACH kind IN ARRAY ARRAY['component','kit','bundle','addon'] LOOP
    result := coronation122b.apply_offer(jsonb_build_array(jsonb_build_object(
      'type',kind,'productId','example','gross',399,'remaining',399)),offer);
    IF kind IN ('component','kit') THEN
      IF result->'discount' IS DISTINCT FROM '40'::jsonb OR result#>'{units,0,remaining}' IS DISTINCT FROM '359'::jsonb
      THEN RAISE EXCEPTION 'Unexpected 399p calculation for %',kind; END IF;
    ELSIF result IS NOT NULL THEN RAISE EXCEPTION 'Unexpected discount on %',kind; END IF;
  END LOOP;
END $check$;

-- Simulate malformed or competing definitions without retaining test drift.
BEGIN;
DO $check$
DECLARE active_rule coronation122b.rules; patch jsonb; other_id uuid := gen_random_uuid();
BEGIN
  SELECT * INTO STRICT active_rule FROM coronation122b.rules;
  FOR patch IN SELECT value FROM jsonb_array_elements('[
    {"state":"scheduled"},{"state":"archived"},{"state":null},{"kind":"bundle"},
    {"starts_at":"2025-01-01T00:00:00Z"},{"ends_at":"2099-01-01T00:00:00Z"},
    {"priority":1},{"code":"apparition10"},{"code":"OTHER"},{"name":"Unexpected"},
    {"description":"Changed terms"},{"data":null}
  ]'::jsonb) LOOP
    DELETE FROM coronation122b.rules;
    INSERT INTO coronation122b.rules SELECT * FROM jsonb_populate_record(active_rule, patch);
    IF public.welcome_offer_available() IS DISTINCT FROM false THEN RAISE EXCEPTION 'Accepted %',patch; END IF;
  END LOOP;
  DELETE FROM coronation122b.rules;
  INSERT INTO coronation122b.rules SELECT (active_rule).*;
  FOR patch IN SELECT value FROM jsonb_array_elements('[
    {"maximumRedemptions":17},{"minimumSpendMinor":500},{"stacking":"stackable"},
    {"tiers":[{"minimum":1,"type":"percent","value":999}]},
    {"tiers":[{"minimum":1,"type":"percent","value":1000.0}]},
    {"tiers":[{"minimum":2,"type":"percent","value":1000}]},
    {"tiers":[{"minimum":1,"type":"fixed","value":1000}]},
    {"products":["extra"]},{"categories":["switches"]},{"exclude":["sku"]},{"all":false}
  ]'::jsonb) LOOP
    UPDATE coronation122b.rules SET data = active_rule.data || patch;
    IF public.welcome_offer_available() IS DISTINCT FROM false THEN RAISE EXCEPTION 'Accepted terms %',patch; END IF;
  END LOOP;
  UPDATE coronation122b.rules SET data=active_rule.data;
  INSERT INTO coronation122b.rules SELECT * FROM jsonb_populate_record(active_rule,jsonb_build_object('id',other_id));
  IF public.welcome_offer_available() IS DISTINCT FROM false THEN RAISE EXCEPTION 'Duplicate active rules'; END IF;
  UPDATE coronation122b.rules SET state='paused' WHERE id=other_id;
  IF public.welcome_offer_available() IS DISTINCT FROM false THEN RAISE EXCEPTION 'Duplicate live definitions'; END IF;
  UPDATE coronation122b.rules SET state='archived' WHERE id=other_id;
  IF public.welcome_offer_available() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Archived history interfered'; END IF;
  UPDATE coronation122b.rules SET state='active', code='OTHER' WHERE id=other_id;
  IF public.welcome_offer_available() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Unrelated campaign interfered'; END IF;
END $check$;
ROLLBACK;

SET ROLE authenticated;
SET fixture.uid = '1d77b12c-9393-4c97-85bc-1041528f79da';
DO $check$
BEGIN
  IF public.welcome_campaign_config('paused',2) IS DISTINCT FROM '{"state":"paused","revision":3}'::jsonb
  THEN RAISE EXCEPTION 'Pause failed'; END IF;
  IF public.welcome_offer_available() IS DISTINCT FROM false THEN RAISE EXCEPTION 'Pause not reflected'; END IF;
END $check$;
RESET ROLE;
RESET fixture.uid;

\ir rollback.sql
DO $check$
BEGIN
  IF to_regprocedure('public.welcome_offer_available()') IS NOT NULL
     OR (SELECT count(*) FROM coronation122b.rule_versions WHERE actor='1d77b12c-9393-4c97-85bc-1041528f79da') <> 3
     OR (SELECT count(*) FROM coronation122b.rules WHERE state='paused' AND revision=3) <> 1
  THEN RAISE EXCEPTION 'Unexpected rollback effects'; END IF;
END $check$;
\ir migration.sql
DO $check$
BEGIN
  IF public.welcome_offer_available() IS DISTINCT FROM false THEN RAISE EXCEPTION 'Reinstall changed campaign'; END IF;
END $check$;
\echo 'PASS WELCOME IV visibility, admin and version guards, draft, activation, 399p to 359p, conflicts, pause, rollback and reinstall'
