drop function public.request_external_dispatch(uuid,boolean,boolean,text);
alter table public.orders add customer jsonb default '{}',add dispatch_details jsonb default '{}';
alter table public.order_email_deliveries add id uuid default gen_random_uuid() primary key,add created_at timestamptz default clock_timestamp(),add claim_id uuid,add claimed_at timestamptz,add recipient_email text,add order_snapshot jsonb,add operation_id uuid unique,add resend_reason text;
-- The live schema computes automatic eligibility for external requests; emulate this in the fixture.
alter table public.order_email_deliveries drop column automatic_delivery_eligible;
alter table public.order_email_deliveries add automatic_delivery_eligible boolean generated always as (external_requested_by is null) stored;
update public.orders set sales_channel='EBAY',customer='{"email":"fixture@members.ebay.com"}',status='ready_to_dispatch',payment_status='paid',paid_at=now(),fulfillment_applied_at=now() where reference='AI-1';
update public.orders set sales_channel='DIRECT',customer='{"email":"fixture@example.invalid"}',status='dispatched' where reference='AI-3';
