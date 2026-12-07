begin;
set local lock_timeout='3s';

create function public.marketplace116b_privacy_operator(p_actor uuid,p_action text,p_event text default null,p_reference text default null)
returns jsonb
language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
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
end $$;
revoke all on function public.marketplace116b_privacy_operator(uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116b_privacy_operator(uuid,text,text,text) to service_role;
commit;
