-- Actual intake/operator definitions with synthetic dependencies. No hosted use.
BEGIN;
DO $guard$ BEGIN
 IF current_database() NOT LIKE 'nexus_privacy_fixture%' OR current_setting('nexus.disposable_fixture',true) IS DISTINCT FROM 'yes' THEN RAISE EXCEPTION 'Disposable fixture required'; END IF;
END $guard$;
ALTER TABLE marketplace116a.privacy_events ADD COLUMN event_hash text UNIQUE, ADD COLUMN identity_keys text[], ADD COLUMN schema_version text, ADD COLUMN identity_secret uuid, ADD COLUMN arrived_at timestamptz DEFAULT now(), ADD COLUMN resolved_at timestamptz, ADD COLUMN resolution_reference text, ADD COLUMN resolved_by text, ADD COLUMN redacted_orders int DEFAULT 0;
CREATE TABLE marketplace116a.buyer_links(order_id uuid,identity_key text);
CREATE SCHEMA vault;
CREATE TABLE vault.secrets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),fixture_value text);
CREATE FUNCTION vault.create_secret(text,text,text) RETURNS uuid LANGUAGE sql AS $$INSERT INTO vault.secrets(fixture_value) VALUES($1) RETURNING id$$;
CREATE OR REPLACE FUNCTION marketplace116a.close_privacy_case(p_event text, p_result text, p_reference text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare prior_secret uuid;
begin
 if p_result is null or p_result not in ('erased','legal-retention','no-local-data','provider-test')
    or p_reference is null or p_reference!~'^PRIV-[A-Z0-9-]{4,60}$' then
  raise exception 'A reviewed decision and internal privacy reference are required' using errcode='22023';
 end if;
 select identity_secret into prior_secret from marketplace116a.privacy_events
   where event_hash=p_event and outcome='pending_review' for update;
 if not found then return false;end if;
 update marketplace116a.privacy_events set outcome=p_result,resolved_at=now(),
   resolution_reference=p_reference,resolved_by=session_user,identity_secret=null,identity_keys='{}',matched_orders='{}'
   where event_hash=p_event;
 delete from vault.secrets where id=prior_secret;
 return true;
end $function$;

CREATE OR REPLACE FUNCTION public.marketplace116b_privacy_intake(p_event text, p_identifiers text[], p_identity jsonb, p_schema text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare accepted text; secret_id uuid;
begin
 if p_event is null or p_event!~'^[0-9a-f]{64}$' or p_identifiers is null
  or cardinality(p_identifiers) not between 1 and 3
  or exists(select 1 from unnest(p_identifiers) x where x is null or x!~'^[0-9a-f]{64}$')
  or p_schema is null or p_schema!~'^1(\.[0-9]{1,3}){0,2}$'
  or jsonb_typeof(p_identity) is distinct from 'object' or p_identity='{}'::jsonb
 then raise exception 'Invalid Marketplace deletion envelope' using errcode='22023';end if;
 if exists(select 1 from jsonb_each(p_identity) i(key,value)
   where key not in ('userId','username','eiasToken') or jsonb_typeof(value)<>'string'
    or char_length(value#>>'{}') not between 1 and case when key='eiasToken' then 2048 else 150 end
    or (value#>>'{}')~'[[:cntrl:]]')
 then raise exception 'Invalid Marketplace deletion identity' using errcode='22023';end if;
 insert into marketplace116a.privacy_events(event_hash,identity_keys,matched_orders,outcome,schema_version)
 values(p_event,p_identifiers,
   coalesce((select array_agg(distinct b.order_id)
    from marketplace116a.buyer_links b join public.orders o on o.id=b.order_id
    where o.sales_channel='EBAY' and b.identity_key=any(p_identifiers)),'{}'::uuid[]),
   'pending_review',p_schema)
 on conflict(event_hash) do nothing returning event_hash into accepted;
 if accepted is null then return false;end if;
 secret_id:=vault.create_secret(p_identity::text,null,'Marketplace deletion case identity');
 update marketplace116a.privacy_events set identity_secret=secret_id where event_hash=accepted;
 return true;
end $function$;

CREATE OR REPLACE FUNCTION public.marketplace116b_privacy_operator(p_actor uuid, p_action text, p_event text DEFAULT NULL::text, p_reference text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '8s'
AS $function$
declare result_rows jsonb; closed boolean;
begin
 if not exists(select 1 from public.admin_members where user_id=p_actor) then
  raise exception 'Admin access required' using errcode='42501';
 end if;
 if p_action='status' then
  return jsonb_build_object(
   'testVerified',exists(select 1 from marketplace116a.privacy_events where outcome='provider-test' and resolved_at is not null and schema_version is not null),
   'pending',(select count(*) from marketplace116a.privacy_events where outcome='pending_review' or outcome is null));
 elsif p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(x) order by x.arrived_at desc),'[]'::jsonb) into result_rows from (
   select event_hash as "caseId",arrived_at,schema_version,outcome,cardinality(matched_orders) as matched_count,
    (outcome='pending_review' and schema_version is not null and identity_secret is not null and cardinality(matched_orders)=0) as test_candidate
   from marketplace116a.privacy_events order by arrived_at desc limit 100
  ) x;
  return result_rows;
 elsif p_action='close-test' then
  if p_event is null or p_event!~'^[0-9a-f]{64}$' or p_reference is null or p_reference!~'^PRIV-[A-Z0-9]{4,60}$' then
   raise exception 'Verified provider-test case and internal reference required' using errcode='22023';
  end if;
  perform 1 from marketplace116a.privacy_events where event_hash=p_event and outcome='pending_review' and
   schema_version is not null and identity_secret is not null and cardinality(matched_orders)=0 and redacted_orders=0 for update;
  if not found then raise exception 'Case is outside the authenticated provider-test workflow' using errcode='42501';end if;
  select marketplace116a.close_privacy_case(p_event,'provider-test',p_reference) into closed;
  if closed then
   update marketplace116a.privacy_events set resolved_by=p_actor::text where event_hash=p_event;
   insert into marketplace116.activity(actor,env,action,data)
    values(p_actor,'production','privacy-provider-test',jsonb_build_object('reference',p_reference));
  end if;
  return jsonb_build_object('closed',closed);
 end if;
 raise exception 'Unknown privacy operator action' using errcode='22023';
end $function$;
\ir privacy-late-match-candidate.sql
CREATE ROLE fixture_anon NOLOGIN;
CREATE ROLE fixture_authenticated NOLOGIN;
CREATE ROLE fixture_service NOLOGIN;
REVOKE ALL ON FUNCTION public.marketplace116b_privacy_intake(text,text[],jsonb,text),public.marketplace116b_privacy_operator(uuid,text,text,text),marketplace116a.close_privacy_case(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.marketplace116b_privacy_intake(text,text[],jsonb,text),public.marketplace116b_privacy_operator(uuid,text,text,text) TO fixture_service;
DO $tests$
DECLARE actor uuid:='00000000-0000-4000-8000-000000000001'; ord uuid:='00000000-0000-4000-8000-000000000004'; result jsonb;
BEGIN
 IF has_function_privilege('fixture_anon','public.marketplace116b_privacy_intake(text,text[],jsonb,text)','EXECUTE') OR has_function_privilege('fixture_authenticated','public.marketplace116b_privacy_operator(uuid,text,text,text)','EXECUTE') OR NOT has_function_privilege('fixture_service','public.marketplace116b_privacy_intake(text,text[],jsonb,text)','EXECUTE') OR has_function_privilege('fixture_service','marketplace116a.close_privacy_case(text,text,text)','EXECUTE') THEN RAISE EXCEPTION 'Fixture ACL mismatch'; END IF;
 IF NOT public.marketplace116b_privacy_intake(repeat('a',64),ARRAY[repeat('b',64)],'{"username":"synthetic-user"}','1.0') THEN RAISE EXCEPTION 'First intake failed'; END IF;
 IF public.marketplace116b_privacy_intake(repeat('a',64),ARRAY[repeat('b',64)],'{"username":"synthetic-user"}','1.0') THEN RAISE EXCEPTION 'Duplicate intake accepted'; END IF;
 IF (SELECT count(*) FROM vault.secrets)<>1 THEN RAISE EXCEPTION 'Duplicate secret'; END IF;
 IF (public.marketplace116b_privacy_operator(actor,'status',NULL,NULL)->>'pending')::int<>1 THEN RAISE EXCEPTION 'Pending status incorrect'; END IF;
 BEGIN
  PERFORM public.marketplace116b_privacy_intake(repeat('c',64),ARRAY['invalid'],'{"username":"synthetic-user"}','1.0');
  RAISE EXCEPTION 'Malformed accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.marketplace116b_privacy_intake(repeat('c',64),ARRAY[repeat('b',64)],'{"unrecognised":"synthetic"}','1.0');
  RAISE EXCEPTION 'Malformed identity accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 INSERT INTO marketplace116a.buyer_links VALUES(ord,repeat('d',64));
 IF NOT public.marketplace116b_privacy_intake(repeat('c',64),ARRAY[repeat('d',64),repeat('e',64),repeat('f',64)],'{"userId":"synthetic-id","username":"synthetic-user","eiasToken":"synthetic-token"}','1.0') THEN RAISE EXCEPTION 'Matched intake failed'; END IF;
 IF (SELECT matched_orders FROM marketplace116a.privacy_events WHERE event_hash=repeat('c',64)) IS DISTINCT FROM ARRAY[ord] THEN RAISE EXCEPTION 'Matched evidence missing'; END IF;
 BEGIN
  PERFORM public.marketplace116b_privacy_operator(actor,'close-test',repeat('c',64),'PRIV-FIXTURE');
  RAISE EXCEPTION 'Matched case classified as test';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.marketplace116b_privacy_operator('00000000-0000-4000-8000-000000000099','status',NULL,NULL);
  RAISE EXCEPTION 'Non-admin accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 -- A later link is not reflected in the original stored matched_orders. Verify the
 -- current-link evidence query detects it; no closure is performed.
 INSERT INTO marketplace116a.buyer_links VALUES(ord,repeat('b',64));
 IF NOT EXISTS(SELECT 1 FROM marketplace116a.privacy_events e JOIN marketplace116a.buyer_links b ON b.identity_key=ANY(e.identity_keys) WHERE e.event_hash=repeat('a',64)) THEN RAISE EXCEPTION 'Late match missing'; END IF;
 BEGIN
  PERFORM public.marketplace116b_privacy_operator(actor,'close-test',repeat('a',64),'PRIV-FIXTURE');
  RAISE EXCEPTION 'Late matched case incorrectly classified as test';
 EXCEPTION WHEN insufficient_privilege THEN IF SQLERRM<>'Current buyer identity matches this privacy case' THEN RAISE; END IF; END;
 IF (SELECT count(*) FROM marketplace116a.privacy_events)<>2 OR (SELECT count(*) FROM vault.secrets)<>2 THEN RAISE EXCEPTION 'Unexpected intake writes'; END IF;
 IF EXISTS(SELECT FROM marketplace116a.privacy_events WHERE outcome<>'pending_review') THEN RAISE EXCEPTION 'Unexpected disposition'; END IF;
 RAISE NOTICE 'Actual intake/operator: duplicate, malformed, recorded and current match closure denial, admin and fixture ACL acceptance passed; no case closed';
END $tests$;
ROLLBACK;
