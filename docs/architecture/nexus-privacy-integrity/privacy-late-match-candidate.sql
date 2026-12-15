-- REVIEW ONLY. Exact source baseline MD5 e468bcb5e390c3837c4783eb54c004a4. Preserve ACL and existing provider-test workflow. No production installation.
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
  -- Serialize against new buyer links and privacy intake before test disposition.
  lock table marketplace116a.privacy_events in share row exclusive mode;
  lock table marketplace116a.buyer_links in share mode;
  if exists(select 1 from marketplace116a.privacy_events e join marketplace116a.buyer_links b on b.identity_key=any(e.identity_keys) where e.event_hash=p_event) then
   raise exception 'Current buyer identity matches this privacy case' using errcode='42501';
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
