-- Exact current match evidence supplements, rather than replaces, the signed
-- intake record. No account identifier or order/customer content leaves this RPC.
create table marketplace116a.privacy_review_audit (
 id bigint generated always as identity primary key,
 event_hash text not null references marketplace116a.privacy_events(event_hash) on delete restrict,
 actor uuid not null,
 reference text not null check(reference ~ '^PRIV-[A-Z0-9]{4,60}$'),
 outcome text not null check(outcome in ('legacy-coverage','retention-review','linked-records-reviewed','other-data-source')),
 order_count integer not null,
 evidence jsonb not null,
 created_at timestamptz not null default clock_timestamp(),
 unique(event_hash,reference)
);
alter table marketplace116a.privacy_review_audit enable row level security;
revoke all on marketplace116a.privacy_review_audit from public,anon,authenticated,service_role;
create index if not exists marketplace116c_privacy_buyer_key_idx on marketplace116a.buyer_links(identity_key,order_id);

create function marketplace116a.privacy_review_evidence(p_case text)
returns jsonb language sql stable set search_path='' as $$
 with matched as materialized (
  select distinct b.order_id from marketplace116a.privacy_events e
   join marketplace116a.buyer_links b on b.identity_key=any(e.identity_keys)
   join public.orders o on o.id=b.order_id and o.sales_channel='EBAY'
   where e.event_hash=p_case and e.outcome='pending_review'
 ), sources as (
  select count(*)::integer as orders,
   count(*) filter(where exists(select from public.order_email_deliveries d where d.order_id=m.order_id)
    or exists(select from public.order_aftercare a where a.order_id=m.order_id)
    or exists(select from overseer_aftercare.messages h where h.order_id=m.order_id))::integer as communications,
   count(*) filter(where exists(select from quartermaster79.packing p where p.order_id=m.order_id)
    or exists(select from quartermaster79.historical_packaging p where p.order_id=m.order_id))::integer as fulfilment,
   count(*) filter(where exists(select from public.order_financial_records f where f.order_id=m.order_id)
    or exists(select from public.order_financial_revisions f where f.order_id=m.order_id))::integer as finance
  from matched m
 )
 select jsonb_build_object('orderMatches',s.orders,'communicationsMatches',s.communications,'fulfilmentMatches',s.fulfilment,
  'financialMatches',s.finance,'legacyOrderCoverageGap',(select count(*) from public.orders o where o.sales_channel='EBAY'
  and not exists(select from marketplace116a.buyer_links b where b.order_id=o.id)),
  'otherSourceReviewRequired',true)
 from sources s
$$;
revoke all on function marketplace116a.privacy_review_evidence(text) from public,anon,authenticated,service_role;

create function public.marketplace116c_privacy_review(p_action text,p_case text default null,
 p_reference text default null,p_outcome text default null)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='6s' as $$
declare v_actor uuid:=auth.uid(); evidence jsonb; event marketplace116a.privacy_events%rowtype;
begin
 if v_actor is null or not exists (select from public.admin_members where user_id=v_actor) then
  raise exception 'Admin required' using errcode='42501';
 end if;
 if p_case is null or p_case!~'^[0-9a-f]{64}$' or p_action not in ('preview','record') then
  raise exception 'Signed privacy case and review action required' using errcode='22023';
 end if;
 if p_action='record' then
  select * into event from marketplace116a.privacy_events where event_hash=p_case and outcome='pending_review' for update;
 else
  select * into event from marketplace116a.privacy_events where event_hash=p_case and outcome='pending_review';
 end if;
 if not found then raise exception 'Pending signed privacy case required' using errcode='22023'; end if;
 evidence:=marketplace116a.privacy_review_evidence(p_case);
 if p_action='record' then
  if p_reference is null or p_reference!~'^PRIV-[A-Z0-9]{4,60}$' or p_outcome is null
   or p_outcome not in ('legacy-coverage','retention-review','linked-records-reviewed','other-data-source')
   or p_outcome='linked-records-reviewed' and (evidence->>'orderMatches')::int=0 then
   raise exception 'Valid audit reference and supported evidence outcome required' using errcode='22023'; end if;
  insert into marketplace116a.privacy_review_audit(event_hash,actor,reference,outcome,order_count,evidence)
   values(p_case,v_actor,p_reference,p_outcome,(evidence->>'orderMatches')::int,evidence)
   on conflict(event_hash,reference) do nothing;
  if not found and not exists(select from marketplace116a.privacy_review_audit where event_hash=p_case
   and reference=p_reference and actor=v_actor and outcome=p_outcome) then
   raise exception 'This audit reference was used for another decision' using errcode='23505'; end if;
 end if;
 return jsonb_build_object('evidence',evidence,'review',(
  select jsonb_build_object('outcome',a.outcome,'reference',a.reference,'at',a.created_at)
  from marketplace116a.privacy_review_audit a where a.event_hash=p_case order by a.id desc limit 1));
end $$;
revoke all on function public.marketplace116c_privacy_review(text,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116c_privacy_review(text,text,text,text) to authenticated;
