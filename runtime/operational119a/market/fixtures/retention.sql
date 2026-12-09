alter table public.orders add column stripe_checkout_session_id text,add column stripe_payment_intent_id text,
 add column owner_user_id uuid,add column confirmation_email_sent_at timestamptz;
create schema dominion79;
do $$
declare relation text;
begin
 foreach relation in array array[
  'public.stripe_webhook_events','public.stripe_refund_events','public.stripe_refunds','public.partial_refund_reviews',
  'ironclad69.cost_snapshots','ironclad69.constituent_snapshots','ironclad69.order_average_cost',
  'dominion79.holds','dominion79.hold_lines','dominion79.provider_events','dominion79.active_units','dominion79.provenance',
  'quartermaster79.historical_packaging','quartermaster79.movement','quartermaster79.pick_events',
  'quartermaster79.pick_progress','quartermaster79.postage_evidence','public.order_financial_records',
  'public.order_financial_requests','public.order_financial_revisions','marketplace116.notification',
  'marketplace116.outbound','public.order_email_deliveries','public.order_aftercare']
 loop
  execute 'create table '||relation||'(order_id uuid references public.orders(id))';
 end loop;
end $$;
