-- Isolated gateway acceptance only; no provider delivery or real emails.
create or replace function auth.uid() returns uuid language sql stable as $$
 select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub',nullif(current_setting('request.jwt.claim.sub',true),''))::uuid
$$;
create role authenticator login noinherit password 'fixture_gateway_only';
grant anon,authenticated to authenticator;
grant usage on schema public to anon,authenticated;
revoke all on public.orders,public.order_email_deliveries,public.stripe_refunds,public.partial_refund_reviews from public,anon,authenticated;
select public.fulfil_paid_stripe_checkout('evt_GATEWAY001','checkout.session.completed','11000000-1111-4111-8111-000000000002','AI-2','cs_live_FIXTURE002','pi_GATEWAY001',399,'gbp');
select public.record_verified_stripe_refund('evt_GATEWAY002','refund.created','re_GATEWAY001','pi_GATEWAY001',100,'gbp','succeeded','2026-12-10T12:00:00Z','2026-12-10T12:00:01Z');
