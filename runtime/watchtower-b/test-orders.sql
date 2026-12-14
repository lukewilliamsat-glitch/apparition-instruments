-- WATCHTOWER B candidate: additive test-order classification.
-- Apply only via protected release after native fixture acceptance.
begin;
create schema if not exists watchtower_b;
revoke all on schema watchtower_b from public,anon,authenticated,service_role;
create table watchtower_b.test_orders (
 order_id uuid primary key references public.orders(id) on delete cascade,
 actor uuid not null, marked_at timestamptz not null default clock_timestamp()
);
create table watchtower_b.test_order_audit (
 id bigint generated always as identity primary key,
 order_id uuid not null, order_reference text not null,
 actor uuid not null, action text not null check(action in ('mark','unmark')),
 recorded_at timestamptz not null default clock_timestamp()
);
alter table watchtower_b.test_orders enable row level security;
alter table watchtower_b.test_order_audit enable row level security;
revoke all on watchtower_b.test_orders,watchtower_b.test_order_audit from public,anon,authenticated,service_role;
create function public.watchtower_b_test_orders(p_action text,p_order uuid default null,p_confirmation text default null)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='6s' set lock_timeout='2s' as $$
declare actor_id uuid:=auth.uid(); o public.orders%rowtype; changed boolean;
begin
 if actor_id is null or not exists(select 1 from public.admin_members where user_id=actor_id)
 then raise exception 'Admin required' using errcode='42501'; end if;
 if p_action='list' then
  return coalesce((select jsonb_agg(order_id order by order_id) from watchtower_b.test_orders),'[]'::jsonb);
 end if;
 if p_action is null or p_action not in ('mark','unmark') then
  raise exception 'Unsupported action' using errcode='22023'; end if;
 select * into o from public.orders where id=p_order for update;
 if not found then raise exception 'Order unavailable' using errcode='22023'; end if;
 if p_confirmation is distinct from o.reference then raise exception 'Confirm the exact order reference' using errcode='22023'; end if;
 if p_action='mark' then
  if o.sales_channel is null or o.sales_channel::text not in ('DIRECT','WEBSITE') or o.external_reference is not null then
   raise exception 'External commercial orders cannot be classified as tests' using errcode='22023'; end if;
  insert into watchtower_b.test_orders(order_id,actor) values(o.id,actor_id) on conflict do nothing;
  changed:=found;
 else
  delete from watchtower_b.test_orders where order_id=o.id;
  changed:=found;
 end if;
 if changed then
  insert into watchtower_b.test_order_audit(order_id,order_reference,actor,action)
  values(o.id,o.reference,actor_id,p_action);
 end if;
 return jsonb_build_object('test',p_action='mark','changed',changed);
end $$;
revoke all on function public.watchtower_b_test_orders(text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.watchtower_b_test_orders(text,uuid,text) to authenticated;
create or replace function marketplace116a.test_deletion_checks(o public.orders)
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
   exists(select 1 from marketplace116a.manual_sync_orders where order_id=o.id)
   or exists(select 1 from coronation122b.checkout_quotes where order_id=o.id)
   or exists(select 1 from coronation122b.claims where order_id=o.id)
   or exists(select 1 from convergence92.receipts where order_id=o.id)
   or exists(select 1 from quartermaster84w.command_log where order_id=o.id)
   or exists(select 1 from quartermaster84w.finance_receipts where order_id=o.id)
   or exists(select 1 from overseer_order_dates.corrections where order_id=o.id)
   or exists(select 1 from overseer_aftercare.messages where order_id=o.id),
  'customer',o.owner_user_id is not null or o.confirmation_email_sent_at is not null or
   exists(select 1 from public.order_email_deliveries where order_id=o.id) or
   exists(select 1 from public.order_aftercare where order_id=o.id),
  'fulfilment',o.status::text not in ('pending','cancelled')
 )
$$;

-- Batch archive is deliberately limited to previously classified test orders.
create function public.watchtower_b_archive_tests(p_orders jsonb)
returns jsonb language plpgsql security definer set search_path='' set statement_timeout='6s' set lock_timeout='2s' as $$
declare actor_id uuid:=auth.uid(); item record; o public.orders%rowtype; n integer; count_new integer:=0; receipt jsonb;
begin
 if actor_id is null or not exists(select 1 from public.admin_members where user_id=actor_id)
 then raise exception 'Admin required' using errcode='42501'; end if;
 if p_orders is null or jsonb_typeof(p_orders)<>'array' then raise exception 'Expected order list' using errcode='22023'; end if;
 n:=jsonb_array_length(p_orders);
 if n<1 or n>100 then raise exception 'Choose 1 to 100 test orders' using errcode='22023'; end if;
 if exists(select 1 from jsonb_array_elements(p_orders) x where jsonb_typeof(x)<>'object' or nullif(x->>'id','') is null or nullif(x->>'reference','') is null)
 then raise exception 'Order identity and reference required' using errcode='22023'; end if;
 if (select count(distinct (x->>'id')::uuid) from jsonb_array_elements(p_orders) x)<>n then
  raise exception 'Duplicate order selection' using errcode='22023'; end if;
 for item in select (x->>'id')::uuid as id,x->>'reference' as reference from jsonb_array_elements(p_orders) x order by 1 loop
  select * into o from public.orders where id=item.id for update;
  if not found or o.reference is distinct from item.reference then raise exception 'Order identity changed' using errcode='22023'; end if;
  if not exists(select 1 from watchtower_b.test_orders where order_id=o.id) then
   raise exception 'Selection contains an unclassified order' using errcode='22023'; end if;
  if not exists(select 1 from marketplace116a.order_archive where order_id=o.id) then
   receipt:=public.marketplace116c_order_retention('archive',o.id,null,null);
   if receipt->>'archived' is distinct from 'true' then raise exception 'Archive not confirmed'; end if;
   count_new:=count_new+1;
  end if;
 end loop;
 return jsonb_build_object('selected',n,'newlyArchived',count_new);
end $$;
revoke all on function public.watchtower_b_archive_tests(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.watchtower_b_archive_tests(jsonb) to authenticated;

commit;
