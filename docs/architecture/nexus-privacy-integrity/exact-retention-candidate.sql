-- REVIEW ONLY. Exact candidate derived from production routine fingerprint 49e7c0f675d41c9e5b664fa6176f3e7b.
-- Do not install or execute on production until protected release, exact owner-approval row,
-- real authenticated admin session, recovery and complete isolated acceptance are established.
-- Existing normal retention logic and ACL remain unchanged. No approval row is created here.
CREATE OR REPLACE FUNCTION public.marketplace116c_order_retention(p_action text, p_order uuid DEFAULT NULL::uuid, p_confirmation text DEFAULT NULL::text, p_expected text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET statement_timeout TO '6s'
 SET lock_timeout TO '2s'
AS $function$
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

 -- Exact owner-approved fixture maintenance only; normal commercial deletion path unchanged.
 if o.reference='AI-010037' and allowed and approved.evidence_ref like 'NEXUS-EXACT-010037:%' then
   perform set_config('lock_timeout','2s',true);
   lock table convergence92.receipts,
     coronation122b.checkout_quotes,
     coronation122b.claims,
     dominion79.active_units,
     dominion79.hold_lines,
     dominion79.holds,
     dominion79.provenance,
     dominion79.provider_events,
     ironclad69.constituent_snapshots,
     ironclad69.cost_snapshots,
     ironclad69.order_average_cost,
     marketplace116.link,
     marketplace116.notification,
     marketplace116.outbound,
     marketplace116a.approved_test_deletions,
     marketplace116a.buyer_links,
     marketplace116a.import_attempts,
     marketplace116a.manual_sync_orders,
     marketplace116a.manual_sync_runs,
     marketplace116a.order_archive,
     marketplace116a.privacy_events,
     overseer_aftercare.messages,
     overseer_order_dates.corrections,
     public.order_aftercare,
     public.order_email_deliveries,
     public.order_financial_records,
     public.order_financial_requests,
     public.order_financial_revisions,
     public.partial_refund_reviews,
     public.stripe_refund_events,
     public.stripe_refunds,
     public.stripe_webhook_events,
     quartermaster79.historical_packaging,
     quartermaster79.movement,
     quartermaster79.packing,
     quartermaster79.pick_events,
     quartermaster79.pick_progress,
     quartermaster79.postage_evidence,
     quartermaster84w.command_log,
     quartermaster84w.finance_receipts,
     watchtower_b.test_orders in share row exclusive mode;
   select * into strict o from public.orders where id=p_order for update;
   select * into strict approved from marketplace116a.approved_test_deletions where order_id=o.id and owner_actor=v_actor and approved_until>clock_timestamp() for update;
   if o.reference is distinct from 'AI-010037' or o.sales_channel::text is distinct from 'EBAY' or o.status::text is distinct from 'completed' or o.total_pence<>749 or o.refunded_pence<>0 or o.stripe_checkout_session_id is not null or o.stripe_payment_intent_id is not null then
     raise exception 'Exact fixture changed' using errcode='40001';
   end if;
   if (select count(*) from convergence92.receipts where order_id=o.id)<>0 then raise exception 'Dependency changed: convergence92.receipts' using errcode='40001'; end if;
   if (select count(*) from coronation122b.checkout_quotes where order_id=o.id)<>0 then raise exception 'Dependency changed: coronation122b.checkout_quotes' using errcode='40001'; end if;
   if (select count(*) from coronation122b.claims where order_id=o.id)<>0 then raise exception 'Dependency changed: coronation122b.claims' using errcode='40001'; end if;
   if (select count(*) from dominion79.holds where order_id=o.id)<>0 then raise exception 'Dependency changed: dominion79.holds' using errcode='40001'; end if;
   if (select count(*) from dominion79.provenance where order_id=o.id)<>0 then raise exception 'Dependency changed: dominion79.provenance' using errcode='40001'; end if;
   if (select count(*) from dominion79.provider_events where order_id=o.id)<>0 then raise exception 'Dependency changed: dominion79.provider_events' using errcode='40001'; end if;
   if (select count(*) from ironclad69.constituent_snapshots where order_id=o.id)<>0 then raise exception 'Dependency changed: ironclad69.constituent_snapshots' using errcode='40001'; end if;
   if (select count(*) from ironclad69.cost_snapshots where order_id=o.id)<>0 then raise exception 'Dependency changed: ironclad69.cost_snapshots' using errcode='40001'; end if;
   if (select count(*) from ironclad69.order_average_cost where order_id=o.id)<>0 then raise exception 'Dependency changed: ironclad69.order_average_cost' using errcode='40001'; end if;
   if (select count(*) from marketplace116.link where order_id=o.id)<>0 then raise exception 'Dependency changed: marketplace116.link' using errcode='40001'; end if;
   if (select count(*) from marketplace116.notification where order_id=o.id)<>0 then raise exception 'Dependency changed: marketplace116.notification' using errcode='40001'; end if;
   if (select count(*) from marketplace116.outbound where order_id=o.id)<>0 then raise exception 'Dependency changed: marketplace116.outbound' using errcode='40001'; end if;
   if (select count(*) from marketplace116a.approved_test_deletions where order_id=o.id)<>1 then raise exception 'Dependency changed: marketplace116a.approved_test_deletions' using errcode='40001'; end if;
   if (select count(*) from marketplace116a.buyer_links where order_id=o.id)<>0 then raise exception 'Dependency changed: marketplace116a.buyer_links' using errcode='40001'; end if;
   if (select count(*) from marketplace116a.order_archive where order_id=o.id)<>1 then raise exception 'Dependency changed: marketplace116a.order_archive' using errcode='40001'; end if;
   if (select count(*) from overseer_aftercare.messages where order_id=o.id)<>0 then raise exception 'Dependency changed: overseer_aftercare.messages' using errcode='40001'; end if;
   if (select count(*) from overseer_order_dates.corrections where order_id=o.id)<>0 then raise exception 'Dependency changed: overseer_order_dates.corrections' using errcode='40001'; end if;
   if (select count(*) from public.order_aftercare where order_id=o.id)<>0 then raise exception 'Dependency changed: public.order_aftercare' using errcode='40001'; end if;
   if (select count(*) from public.order_email_deliveries where order_id=o.id)<>0 then raise exception 'Dependency changed: public.order_email_deliveries' using errcode='40001'; end if;
   if (select count(*) from public.order_financial_records where order_id=o.id)<>0 then raise exception 'Dependency changed: public.order_financial_records' using errcode='40001'; end if;
   if (select count(*) from public.partial_refund_reviews where order_id=o.id)<>0 then raise exception 'Dependency changed: public.partial_refund_reviews' using errcode='40001'; end if;
   if (select count(*) from public.stripe_refund_events where order_id=o.id)<>0 then raise exception 'Dependency changed: public.stripe_refund_events' using errcode='40001'; end if;
   if (select count(*) from public.stripe_refunds where order_id=o.id)<>0 then raise exception 'Dependency changed: public.stripe_refunds' using errcode='40001'; end if;
   if (select count(*) from public.stripe_webhook_events where order_id=o.id)<>0 then raise exception 'Dependency changed: public.stripe_webhook_events' using errcode='40001'; end if;
   if (select count(*) from quartermaster79.historical_packaging where order_id=o.id)<>1 then raise exception 'Dependency changed: quartermaster79.historical_packaging' using errcode='40001'; end if;
   if (select count(*) from quartermaster79.movement where order_id=o.id)<>1 then raise exception 'Dependency changed: quartermaster79.movement' using errcode='40001'; end if;
   if (select count(*) from quartermaster79.packing where order_id=o.id)<>0 then raise exception 'Dependency changed: quartermaster79.packing' using errcode='40001'; end if;
   if (select count(*) from quartermaster84w.command_log where order_id=o.id)<>0 then raise exception 'Dependency changed: quartermaster84w.command_log' using errcode='40001'; end if;
   if (select count(*) from quartermaster84w.finance_receipts where order_id=o.id)<>0 then raise exception 'Dependency changed: quartermaster84w.finance_receipts' using errcode='40001'; end if;
   if (select count(*) from watchtower_b.test_orders where order_id=o.id)<>0 then raise exception 'Dependency changed: watchtower_b.test_orders' using errcode='40001'; end if;
   if (select count(*) from marketplace116a.manual_sync_orders where order_id=o.id)<>6 then raise exception 'Dependency changed: marketplace116a.manual_sync_orders' using errcode='40001'; end if;
   if (select count(*) from marketplace116a.import_attempts where order_id=o.id)<>0 then raise exception 'Dependency changed: marketplace116a.import_attempts' using errcode='40001'; end if;
   if (select count(*) from public.order_financial_requests where order_id=o.id)<>0 then raise exception 'Dependency changed: public.order_financial_requests' using errcode='40001'; end if;
   if (select count(*) from public.order_financial_revisions where order_id=o.id)<>0 then raise exception 'Dependency changed: public.order_financial_revisions' using errcode='40001'; end if;
   if (select count(*) from quartermaster79.postage_evidence where order_id=o.id)<>0 then raise exception 'Dependency changed: quartermaster79.postage_evidence' using errcode='40001'; end if;
   if (select count(*) from quartermaster79.pick_events where order_id=o.id)<>0 then raise exception 'Dependency changed: quartermaster79.pick_events' using errcode='40001'; end if;
   if (select count(*) from quartermaster79.pick_progress where order_id=o.id)<>0 then raise exception 'Dependency changed: quartermaster79.pick_progress' using errcode='40001'; end if;
   if (select count(*) from dominion79.active_units where order_id=o.id)<>0 then raise exception 'Dependency changed: dominion79.active_units' using errcode='40001'; end if;
   if (select count(*) from dominion79.hold_lines where order_id=o.id)<>0 then raise exception 'Dependency changed: dominion79.hold_lines' using errcode='40001'; end if;
   if exists(select 1 from marketplace116a.manual_sync_orders s join marketplace116a.manual_sync_runs r on r.id=s.run_id where s.order_id=o.id and r.lease_until>clock_timestamp()) then
     raise exception 'Active sync lease' using errcode='40001';
   end if;
   if exists(select 1 from marketplace116a.privacy_events p where o.id=any(p.matched_orders)) then
     raise exception 'Privacy evidence references order' using errcode='40001';
   end if;
   if not exists(select 1 from quartermaster79.movement m where m.order_id=o.id and m.sku='PKG-BUBBLE-01' and m.kind='historical_adjustment' and m.quantity_delta=-1) then
     raise exception 'Stock movement changed' using errcode='40001';
   end if;
   v_basis:=md5(to_jsonb(o)::text||'|'||
     (select md5(to_jsonb(a)::text) from marketplace116a.order_archive a where a.order_id=o.id)||'|'||
     (select md5(jsonb_agg(to_jsonb(s) order by s.run_id)::text) from marketplace116a.manual_sync_orders s where s.order_id=o.id)||'|'||
     (select md5(to_jsonb(h)::text) from quartermaster79.historical_packaging h where h.order_id=o.id)||'|'||
     (select md5(to_jsonb(m)::text) from quartermaster79.movement m where m.order_id=o.id));
   if approved.evidence_ref is distinct from 'NEXUS-EXACT-010037:'||v_basis then
     raise exception 'Approved exact basis changed' using errcode='40001';
   end if;
   if p_action='preview' then
     return jsonb_build_object('reference',o.reference,'archived',true,'ownerApproved',true,'deletable',true,'checks',marketplace116a.test_deletion_checks(o),'basis',v_basis,'stockDisposition','preserve');
   end if;
   if p_action is distinct from 'delete-test' or p_confirmation is distinct from o.reference or p_expected is distinct from v_basis then
     raise exception 'Exact test confirmation required' using errcode='22023';
   end if;
   insert into marketplace116a.order_retention_audit(order_id,order_reference,action,actor,evidence_ref)
     select o.id,o.reference,'delete-test',v_actor,approved.evidence_ref||':preserved-movement:'||m.id::text from quartermaster79.movement m where m.order_id=o.id;
   update quartermaster79.movement set order_id=null where order_id=o.id;
   delete from marketplace116a.manual_sync_orders where order_id=o.id;
   delete from quartermaster79.historical_packaging where order_id=o.id;
   delete from marketplace116a.order_archive where order_id=o.id;
   delete from marketplace116a.approved_test_deletions where order_id=o.id;
   delete from public.orders where id=o.id and reference='AI-010037';
   if not found then raise exception 'Exact removal failed'; end if;
   return jsonb_build_object('deleted',true,'stockDisposition','preserved');
 end if;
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
end $function$;
