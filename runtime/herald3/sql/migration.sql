-- HERALD III. No subscription, historical consent, payment or discount is updated here.
BEGIN;
SET LOCAL lock_timeout='4s';
DO $check$
BEGIN
 IF md5(pg_get_functiondef('public.apparition_letters(text,jsonb,uuid)'::regprocedure)) <> '950025ec0f9d435c5eaa98647c7e66e1'
    OR has_function_privilege('anon','public.apparition_letters(text,jsonb,uuid)','EXECUTE')
    OR has_function_privilege('authenticated','public.apparition_letters(text,jsonb,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'Check original subscription service first'; END IF;
END $check$;
CREATE TABLE bulletin.welcome_config (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false,
 revision integer NOT NULL DEFAULT 1,
 changed_by uuid, changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE bulletin.welcome_receipts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 member uuid NOT NULL REFERENCES bulletin.members(id) ON DELETE CASCADE,
 requested timestamptz NOT NULL, confirmed timestamptz NOT NULL,
 consent text NOT NULL, outcome text NOT NULL CHECK(outcome IN ('held','ready','skipped','accepted','failed','unknown')),
 offer boolean NOT NULL DEFAULT false,
 last_change timestamptz NOT NULL DEFAULT now(), UNIQUE(member,confirmed)
);
ALTER TABLE bulletin.welcome_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE bulletin.welcome_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON bulletin.welcome_config,bulletin.welcome_receipts FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO bulletin.welcome_config DEFAULT VALUES;
CREATE FUNCTION public.herald3_letters(p_action text,p_data jsonb,p_actor uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $body$
DECLARE
 m bulletin.members; w bulletin.welcome_receipts; cfg bulletin.welcome_config;
 result jsonb; send_id uuid; live boolean;
BEGIN
 IF p_action='join' THEN
  result:=public.apparition_letters('join',p_data,NULL);
  IF result ? 'ticket' THEN
   UPDATE bulletin.members SET consent='I’d like workshop news, product releases and offers by email from Apparition Instruments Ltd.'
    WHERE email=lower(btrim(p_data->>'email')) AND proof=sha256(convert_to(result->>'ticket','UTF8'));
   IF NOT FOUND THEN RAISE EXCEPTION 'Signup was not recorded'; END IF;
  END IF;
  RETURN result;
 ELSIF p_action='stop' THEN
  RETURN public.apparition_letters('stop',p_data,NULL);
 ELSIF p_action='confirm' THEN
  -- Lock the pending proof. Concurrent clicks cannot claim the same welcome.
  SELECT * INTO m FROM bulletin.members WHERE proof=sha256(convert_to(p_data->>'token','UTF8'))
    AND state IN ('pending','removed') AND requested>now()-interval '24 hours' FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false); END IF;
  result:=public.apparition_letters('confirm',p_data,NULL);
  IF result->'ok' IS DISTINCT FROM 'true'::jsonb THEN RETURN jsonb_build_object('ok',false); END IF;
  SELECT * INTO STRICT cfg FROM bulletin.welcome_config WHERE singleton FOR SHARE;
  INSERT INTO bulletin.welcome_receipts(member,requested,confirmed,consent,outcome)
   SELECT id,requested,confirmed,coalesce(consent,'Earlier signup'),CASE WHEN cfg.enabled THEN 'ready' ELSE 'held' END
    FROM bulletin.members WHERE id=m.id AND state='active' RETURNING id INTO STRICT send_id;
  IF cfg.enabled THEN RETURN jsonb_build_object('ok',true,'receipt',send_id); END IF;
  RETURN jsonb_build_object('ok',true);
 ELSIF p_action='welcome_claim' THEN
  SELECT * INTO w FROM bulletin.welcome_receipts WHERE id=(p_data->>'receipt')::uuid AND outcome='ready' FOR UPDATE;
  IF NOT FOUND THEN RETURN '{}'; END IF;
  SELECT * INTO m FROM bulletin.members WHERE id=w.member FOR UPDATE;
  SELECT * INTO STRICT cfg FROM bulletin.welcome_config WHERE singleton FOR SHARE;
  IF NOT cfg.enabled OR m.state IS DISTINCT FROM 'active' OR m.confirmed IS DISTINCT FROM w.confirmed
     OR m.stop IS NULL OR w.confirmed < clock_timestamp()-interval '5 minutes'
     OR cfg.changed_at>w.confirmed THEN
   UPDATE bulletin.welcome_receipts SET outcome='skipped',last_change=clock_timestamp() WHERE id=w.id;
   RETURN '{}';
  END IF;
  live:=coalesce(public.welcome_offer_available(),false);
  -- Mark uncertain BEFORE SMTP. A timeout can never trigger a duplicate.
  UPDATE bulletin.welcome_receipts SET outcome='unknown',offer=live,last_change=clock_timestamp() WHERE id=w.id;
  RETURN jsonb_build_object('email',m.email,'token',m.stop,'offer',live);
 ELSIF p_action='welcome_finish' THEN
  IF p_data->>'result' IN ('accepted','failed','unknown') THEN
   UPDATE bulletin.welcome_receipts SET outcome=p_data->>'result',last_change=clock_timestamp()
    WHERE id=(p_data->>'receipt')::uuid AND outcome='unknown';
  END IF;
  RETURN '{}';
 END IF;
 IF NOT EXISTS(SELECT FROM public.admin_members WHERE user_id=p_actor) THEN RAISE EXCEPTION 'Admin only' USING ERRCODE='42501'; END IF;
 IF p_action='welcome_config' THEN
  IF jsonb_typeof(p_data->'enabled') IS DISTINCT FROM 'boolean' OR jsonb_typeof(p_data->'revision') IS DISTINCT FROM 'number'
   THEN RAISE EXCEPTION 'Check welcome settings'; END IF;
  UPDATE bulletin.welcome_config SET enabled=(p_data->>'enabled')::boolean, revision=revision+1,changed_at=clock_timestamp(),changed_by=p_actor
   WHERE singleton AND revision=(p_data->>'revision')::integer AND enabled<>(p_data->>'enabled')::boolean;
  IF NOT FOUND THEN RAISE EXCEPTION 'Refresh welcome settings'; END IF;
  RETURN jsonb_build_object('ok',true);
 ELSIF p_action='desk' THEN
  result:=public.apparition_letters('desk',p_data,p_actor);
  SELECT * INTO STRICT cfg FROM bulletin.welcome_config WHERE singleton;
  RETURN result || jsonb_build_object(
   'welcomeConfig',jsonb_build_object('enabled',cfg.enabled,'revision',cfg.revision,'offer',coalesce(public.welcome_offer_available(),false)),
   'members',(SELECT coalesce(jsonb_agg(x.item||jsonb_build_object('welcome',CASE WHEN a.outcome='ready' THEN 'unknown' ELSE a.outcome END)
       ORDER BY x.position),'[]'::jsonb)
    FROM jsonb_array_elements(result->'members') WITH ORDINALITY AS x(item,position)
    LEFT JOIN bulletin.welcome_receipts a ON a.member=(x.item->>'id')::uuid AND a.confirmed=(x.item->>'confirmed')::timestamptz),
   'welcomeCounts',(SELECT coalesce(jsonb_object_agg(t.label,t.total),'{}'::jsonb)
    FROM (SELECT CASE WHEN outcome='ready' THEN 'unknown' ELSE outcome END AS label,count(*) AS total
      FROM bulletin.welcome_receipts GROUP BY 1) t));
 ELSIF p_action IN ('remove','save','discard','launch','claim','finish') THEN
  RETURN public.apparition_letters(p_action,p_data,p_actor);
 END IF;
 RAISE EXCEPTION 'Unsupported';
END;
$body$;
REVOKE ALL ON FUNCTION public.herald3_letters(text,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.herald3_letters(text,jsonb,uuid) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
