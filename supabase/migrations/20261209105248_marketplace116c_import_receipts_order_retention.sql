-- The existing ticket remains the authority for an import. This table retains
-- only the operational result, independently of whether the order transaction succeeds.
create table marketplace116a.import_attempts (
 id uuid primary key,
 actor uuid not null,
 subject text not null,
 provider_ref text not null check (provider_ref ~ '^[A-Za-z0-9!_-]{1,80}$'),
 stock text not null check (stock in ('review','accounted','deduct')),
 state text not null default 'pending' check (state in ('pending','imported','existing','failed')),
 code text,
 order_id uuid,
 order_reference text,
 created_at timestamptz not null default clock_timestamp(),
 finished_at timestamptz
);
create index import_attempts_recent on marketplace116a.import_attempts (actor, subject, created_at desc);
alter table marketplace116a.import_attempts enable row level security;
revoke all on marketplace116a.import_attempts from public, anon, authenticated, service_role;

create function marketplace116a.import_attempt_result(a marketplace116a.import_attempts)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('requestId',a.id,'ref',a.provider_ref,'state',a.state,'code',a.code,
   'id',a.order_id,'reference',a.order_reference,'at',coalesce(a.finished_at,a.created_at))
$$;
revoke all on function marketplace116a.import_attempt_result(marketplace116a.import_attempts) from public,anon,authenticated,service_role;

create function public.marketplace116c_import_attempts(p_actor uuid,p_subject text,p_action text,
 p_rows jsonb default '[]'::jsonb,p_id uuid default null,p_code text default null)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='5s' as $$
declare x jsonb; a marketplace116a.import_attempts%rowtype;
begin
 if not exists(select 1 from public.admin_members where user_id=p_actor)
 or not exists(select 1 from marketplace116.connection where env='production' and subject=p_subject and expires_at>now())
 then raise exception 'Verified seller and Admin required' using errcode='42501'; end if;

 if p_action='recent' then
  return coalesce((select jsonb_agg(marketplace116a.import_attempt_result(r) order by r.created_at desc) from (
   select * from marketplace116a.import_attempts where actor=p_actor and subject=p_subject order by created_at desc limit 100
  ) r),'[]'::jsonb);
 end if;

 if p_action='open' then
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 10 then
   raise exception 'Select up to ten orders' using errcode='22023'; end if;
  for x in select value from jsonb_array_elements(p_rows) order by value->>'requestId' loop
   insert into marketplace116a.import_attempts(id,actor,subject,provider_ref,stock)
    values((x->>'requestId')::uuid,p_actor,p_subject,x->>'ref',x->>'stock') on conflict(id) do nothing;
   if not exists(select 1 from marketplace116a.import_attempts where id=(x->>'requestId')::uuid
    and actor=p_actor and subject=p_subject and provider_ref=x->>'ref' and stock=x->>'stock') then
    raise exception 'Import request no longer matches its original selection' using errcode='22023'; end if;
  end loop;
  return (select jsonb_agg(marketplace116a.import_attempt_result(r)) from marketplace116a.import_attempts r
   where r.id in(select (value->>'requestId')::uuid from jsonb_array_elements(p_rows)));
 end if;

 if p_action='fail' and p_code in ('stock-review','provider-unavailable','missing-order','review-changed',
   'staging-failed','retry-after-check') then
  update marketplace116a.import_attempts set state='failed',code=p_code,finished_at=clock_timestamp()
   where id=p_id and actor=p_actor and subject=p_subject and state='pending';
  select * into a from marketplace116a.import_attempts where id=p_id and actor=p_actor and subject=p_subject;
  if found then return marketplace116a.import_attempt_result(a); end if;
 end if;

 raise exception 'Import outcome unavailable' using errcode='22023';
end $$;
revoke all on function public.marketplace116c_import_attempts(uuid,text,text,jsonb,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116c_import_attempts(uuid,text,text,jsonb,uuid,text) to service_role;

create function public.marketplace116c_commit_import(p_attempt uuid,p_ticket uuid)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='12s' set lock_timeout='3s' as $$
declare a marketplace116a.import_attempts%rowtype;
 t marketplace116a.commercial_tickets%rowtype; result jsonb; reason text; detail text;
begin
 if auth.uid() is null or not exists(select 1 from public.admin_members where user_id=auth.uid())
 then raise exception 'Admin required' using errcode='42501'; end if;

 select * into a from marketplace116a.import_attempts where id=p_attempt and actor=auth.uid() for update;
 if not found or not exists(select 1 from marketplace116.connection where env='production' and subject=a.subject and expires_at>now())
 then raise exception 'Verified seller and original import selection required' using errcode='42501'; end if;
 if a.state<>'pending' then return marketplace116a.import_attempt_result(a); end if;
 select * into t from marketplace116a.commercial_tickets where id=p_ticket and actor=a.actor and subject=a.subject
  and provider_ref=a.provider_ref and proof#>>'{order,requestId}'=a.id::text and receipt is null for update;
 if not found or a.stock='review' then raise exception 'Matching stock review ticket required' using errcode='22023'; end if;

 -- A subtransaction rolls back the order, stock and financial side effects
 -- together while the outer transaction can still save a safe failure result.
 begin
  result:=public.marketplace116b_commit_commercial(p_ticket,a.stock);
  if result->>'id' is null or result->>'reference' is null
  then raise exception 'Import did not return a receipt'; end if;
 exception
  when lock_not_available or deadlock_detected or serialization_failure then reason:='stock-busy';
  when others then
   get stacked diagnostics detail = message_text;
   reason:=case
     when detail in ('Insufficient stock','Insufficient stock for paid Order; manual fulfilment required') then 'insufficient-stock'
     when detail='Review the account privacy case before importing this order' then 'privacy-review'
     when sqlstate='22023' then 'review-changed'
     else 'transaction-rejected' end;
 end;

 if reason is not null then
  update marketplace116a.import_attempts set state='failed',code=reason,finished_at=clock_timestamp()
   where id=a.id returning * into a;
  delete from marketplace116a.commercial_tickets where id=p_ticket and receipt is null;
 else
  update marketplace116a.import_attempts set state=case when result->>'duplicate'='true' then 'existing' else 'imported' end,
   order_id=(result->>'id')::uuid,order_reference=result->>'reference',finished_at=clock_timestamp() where id=a.id returning * into a;
 end if;
 return marketplace116a.import_attempt_result(a);
end $$;
revoke all on function public.marketplace116c_commit_import(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116c_commit_import(uuid,uuid) to authenticated;
-- Administrative visibility lives separately from the commercial order and its
-- external identity. Archive/restore never advances fulfilment or changes totals.
create table marketplace116a.order_archive (
 order_id uuid primary key references public.orders(id) on delete restrict,
 archived_at timestamptz not null default clock_timestamp(),
 actor uuid not null
);
create table marketplace116a.order_retention_audit (
 id bigint generated always as identity primary key,
 order_id uuid not null,
 order_reference text not null,
 action text not null check(action in ('archive','restore','delete-test')),
 actor uuid not null,
 occurred_at timestamptz not null default clock_timestamp(),
 evidence_ref text
);
-- Registration is a protected operator action tied to separate owner approval
-- for a specific order. The Orders API cannot add records to this register.
create table marketplace116a.approved_test_deletions (
 order_id uuid primary key references public.orders(id) on delete restrict,
 owner_actor uuid not null,
 approved_until timestamptz not null,
 evidence_ref text not null check(evidence_ref ~ '^[a-zA-Z0-9._/-]{4,120}$')
);
alter table marketplace116a.order_archive enable row level security;
alter table marketplace116a.order_retention_audit enable row level security;
alter table marketplace116a.approved_test_deletions enable row level security;
revoke all on marketplace116a.order_archive,marketplace116a.order_retention_audit,marketplace116a.approved_test_deletions
 from public,anon,authenticated,service_role;

create function marketplace116a.test_deletion_checks(o public.orders)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object(
  'payment', o.payment_status::text not in ('unpaid','failed','cancelled') or o.paid_at is not null or
   o.refunded_pence<>0 or o.stripe_checkout_session_id is not null or o.stripe_payment_intent_id is not null or
   exists(select 1 from public.stripe_webhook_events where order_id=o.id) or
   exists(select 1 from public.stripe_refund_events where order_id=o.id) or
   exists(select 1 from public.stripe_refunds where order_id=o.id) or
   exists(select 1 from public.partial_refund_reviews where order_id=o.id),
  'stock',o.fulfillment_applied_at is not null or jsonb_array_length(o.items)>0 or
   exists(select 1 from ironclad69.cost_snapshots where order_id=o.id) or
   exists(select 1 from ironclad69.constituent_snapshots where order_id=o.id) or
   exists(select 1 from ironclad69.order_average_cost where order_id=o.id),
  'reservations',exists(select 1 from dominion79.holds where order_id=o.id) or
   exists(select 1 from dominion79.hold_lines where order_id=o.id) or
   exists(select 1 from dominion79.provider_events where order_id=o.id),
  'exactUnits',exists(select 1 from dominion79.active_units where order_id=o.id) or
   exists(select 1 from dominion79.provenance where order_id=o.id),
  'packing',exists(select 1 from quartermaster79.packing where order_id=o.id) or
   exists(select 1 from quartermaster79.historical_packaging where order_id=o.id) or
   exists(select 1 from quartermaster79.movement where order_id=o.id) or
   exists(select 1 from quartermaster79.pick_events where order_id=o.id) or
   exists(select 1 from quartermaster79.pick_progress where order_id=o.id) or
   exists(select 1 from quartermaster79.postage_evidence where order_id=o.id) or
   coalesce(o.dispatch_details,'{}'::jsonb)<>'{}'::jsonb,
  'finance',o.total_pence<>0 or o.subtotal_pence<>0 or o.delivery_pence<>0 or
   exists(select 1 from public.order_financial_records where order_id=o.id) or
   exists(select 1 from public.order_financial_requests where order_id=o.id) or
   exists(select 1 from public.order_financial_revisions where order_id=o.id),
  'provider',o.sales_channel::text not in ('DIRECT','WEBSITE') or o.external_reference is not null or
   exists(select 1 from marketplace116.link where order_id=o.id) or
   exists(select 1 from marketplace116.notification where order_id=o.id) or
   exists(select 1 from marketplace116.outbound where order_id=o.id) or
   exists(select 1 from marketplace116a.buyer_links where order_id=o.id) or
   exists(select 1 from marketplace116a.manual_sync_orders where order_id=o.id),
  'customer',o.owner_user_id is not null or o.confirmation_email_sent_at is not null or
   exists(select 1 from public.order_email_deliveries where order_id=o.id) or
   exists(select 1 from public.order_aftercare where order_id=o.id),
  'fulfilment',o.status::text not in ('pending','cancelled')
 )
$$;
revoke all on function marketplace116a.test_deletion_checks(public.orders) from public,anon,authenticated,service_role;

create function public.marketplace116c_order_retention(p_action text,p_order uuid default null,
 p_confirmation text default null,p_expected text default null)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='6s' set lock_timeout='2s' as $$
declare v_actor uuid:=auth.uid(); o public.orders%rowtype; approved marketplace116a.approved_test_deletions%rowtype;
 v_archived_at timestamptz; v_checks jsonb; v_basis text; allowed boolean; changed boolean;
begin
 if v_actor is null or not exists(select 1 from public.admin_members where user_id=v_actor) then
  raise exception 'Admin required' using errcode='42501'; end if;

 if p_action='list' then
  return coalesce((select jsonb_agg(order_id) from marketplace116a.order_archive),'[]'::jsonb);
 end if;
 if p_action not in ('preview','archive','restore','delete-test') then
  raise exception 'Unsupported order action' using errcode='22023'; end if;

 if p_action='preview' then
  select * into o from public.orders where id=p_order;
 else
  select * into o from public.orders where id=p_order for update;
 end if;
 if not found then raise exception 'Order unavailable' using errcode='22023'; end if;
 select archived_at into v_archived_at from marketplace116a.order_archive where order_id=o.id;

 if p_action in ('archive','restore') then
  if p_action='archive' then
   insert into marketplace116a.order_archive(order_id,actor) values(o.id,v_actor) on conflict do nothing;
   changed:=found;
  else
   delete from marketplace116a.order_archive where order_id=o.id;
   changed:=found;
  end if;
  if changed then
   insert into marketplace116a.order_retention_audit(order_id,order_reference,action,actor) values(o.id,o.reference,p_action,v_actor);
  end if;
  return jsonb_build_object('archived',p_action='archive');
 end if;

 select * into approved from marketplace116a.approved_test_deletions
  where order_id=o.id and owner_actor=v_actor and approved_until>clock_timestamp();
 allowed:=found;
 if p_action='delete-test' and not allowed then
  raise exception 'This test order has no specific owner approval' using errcode='42501'; end if;
 v_checks:=marketplace116a.test_deletion_checks(o);
 allowed:=allowed and v_checks <@ '{"payment":false,"stock":false,"reservations":false,"exactUnits":false,
  "packing":false,"finance":false,"provider":false,"customer":false,"fulfilment":false}'::jsonb;
 v_basis:=md5(o.id::text||'|'||coalesce(o.updated_at::text,'')||'|'||v_checks::text||'|'||coalesce(approved.approved_until::text,''));
 if p_action='preview' then
  return jsonb_build_object('reference',o.reference,'archived',v_archived_at is not null,
   'ownerApproved',approved.order_id is not null,'deletable',allowed,'checks',v_checks,'basis',v_basis);
 end if;

 if not allowed or p_confirmation is distinct from o.reference or p_expected is distinct from v_basis then
  raise exception 'The order changed or has commercial evidence. Review its current impact.' using errcode='22023'; end if;
 perform 1 from marketplace116a.approved_test_deletions where order_id=o.id and owner_actor=v_actor
  and approved_until=approved.approved_until and approved_until>clock_timestamp() for update;
 if not found then raise exception 'The test deletion approval changed' using errcode='40001'; end if;

 insert into marketplace116a.order_retention_audit(order_id,order_reference,action,actor,evidence_ref)
  values(o.id,o.reference,'delete-test',v_actor,approved.evidence_ref);
 delete from marketplace116a.order_archive where order_id=o.id;
 delete from marketplace116a.approved_test_deletions where order_id=o.id;
 delete from public.orders where id=o.id;
 return jsonb_build_object('deleted',true);
end $$;
revoke all on function public.marketplace116c_order_retention(text,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.marketplace116c_order_retention(text,uuid,text,text) to authenticated;
