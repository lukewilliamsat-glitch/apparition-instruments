begin;
set local lock_timeout='3s';

alter table marketplace116a.privacy_events
 add column identity_secret uuid,
 add column schema_version text,
 add column resolved_at timestamptz,
 add column resolution_reference text,
 add column resolved_by text,
 add column redacted_orders integer not null default 0;

-- The vendor callback may create a case only. The project owner reviews it in the private SQL console.
create function public.marketplace116b_privacy_intake(p_event text,p_identifiers text[],p_identity jsonb,p_schema text)
returns boolean
language plpgsql security definer set search_path='' set statement_timeout='8s' as $$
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
end $$;
revoke all on function public.marketplace116b_privacy_intake(text,text[],jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116b_privacy_intake(text,text[],jsonb,text) to service_role;

-- Project owner only. Opening a case is separate from inventory, fulfilment and accounting.
create function marketplace116a.privacy_case(p_event text)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('received_at',e.arrived_at,'outcome',e.outcome,
  'matches',e.matched_orders,'redacted_orders',e.redacted_orders,'identity',v.decrypted_secret::jsonb)
 from marketplace116a.privacy_events e
 left join vault.decrypted_secrets v on v.id=e.identity_secret
 where e.event_hash=p_event
$$;
revoke all on function marketplace116a.privacy_case(text) from public,anon,authenticated,service_role;

-- Project owner only, after direct eBay account-to-order evidence and a scope/retention review.
-- A signed event cannot call this function. Typed order reference and proof reference are mandatory.
create function marketplace116a.redact_completed_ebay_order(p_event text,p_order uuid,p_external_reference text,p_reference text)
returns boolean language plpgsql set search_path='' as $$
declare prior public.orders%rowtype; candidate_ids uuid[];
begin
 if p_external_reference is null or length(p_external_reference) not between 1 and 100
  or p_reference is null or p_reference!~'^PRIV-[A-Z0-9-]{4,60}$' then
  raise exception 'Provider order evidence and internal privacy reference are required' using errcode='22023';
 end if;
 select matched_orders into candidate_ids from marketplace116a.privacy_events
   where event_hash=p_event and outcome='pending_review' and identity_secret is not null for update;
 if not found then raise exception 'Open signed Marketplace privacy case required' using errcode='42501';end if;
 select * into prior from public.orders where id=p_order and sales_channel='EBAY'
   and external_reference=p_external_reference and status='completed' and owner_user_id is null
   and stripe_checkout_session_id is null and stripe_payment_intent_id is null for update;
 if not found or (cardinality(candidate_ids)>0 and not(p_order=any(candidate_ids))) then
  raise exception 'Order is outside the supported Marketplace erasure scope' using errcode='42501';
 end if;
 if exists(select 1 from public.order_email_deliveries d where d.order_id=p_order and d.state<>'sent')
   or exists(select 1 from overseer_aftercare.messages m where m.order_id=p_order)
   or exists(select 1 from public.order_aftercare a where a.order_id=p_order)
   or exists(select 1 from quartermaster79.packing p where p.order_id=p_order and p.tracking is not null) then
  raise exception 'Review active delivery or Aftercare records before erasure' using errcode='55000';
 end if;
 if prior.customer='{}'::jsonb and prior.delivery='{}'::jsonb then return false;end if;
 update public.orders set customer='{}',delivery='{}',dispatch_details=jsonb_strip_nulls(
   jsonb_build_object('carrier',prior.dispatch_details->'carrier')),internal_notes='',confirmation_email_failure=null
   where id=p_order;
 update public.order_email_deliveries set
  recipient_email=case when external_requested_by is not null then 'erased@privacy.invalid' else null end,
  order_snapshot=case when external_requested_by is not null then '{}'::jsonb else null end,
  failure_reason=null,resend_reason=case when resend_of is not null then 'Privacy erasure' else null end
  where order_id=p_order;
 delete from marketplace116a.buyer_links where order_id=p_order;
 update marketplace116a.privacy_events set redacted_orders=redacted_orders+1,resolution_reference=p_reference
   where event_hash=p_event;
 return true;
end $$;
revoke all on function marketplace116a.redact_completed_ebay_order(text,uuid,text,text) from public,anon,authenticated,service_role;

-- Close only after an authorised operator has completed and recorded the decision.
-- The callback cannot call this function. Clear matching hints and the temporary Vault entry.
create function marketplace116a.close_privacy_case(p_event text,p_result text,p_reference text)
returns boolean language plpgsql set search_path='' as $$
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
end $$;
revoke all on function marketplace116a.close_privacy_case(text,text,text) from public,anon,authenticated,service_role;
commit;
