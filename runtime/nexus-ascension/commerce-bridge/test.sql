\set ON_ERROR_STOP on
do $$
declare a uuid:='11000000-1111-4111-8111-000000000001';b uuid:='11000000-1111-4111-8111-000000000002';c uuid:='11000000-1111-4111-8111-000000000003';
 t timestamptz:='2026-12-10T12:00:00Z';v text;rev timestamptz;rf timestamptz;
begin
 begin perform public.fulfil_paid_stripe_checkout('evt_FIXTURE001','checkout.session.completed',a,'AI-1','cs_live_FIXTURE001','pi_FIXTURE001',399,'gbp');raise exception 'direct managed settlement accepted';exception when check_violation then null;end;
 begin perform public.fulfil_paid_stripe_checkout('evt_FIXTURE003','checkout.session.completed',c,'AI-3','cs_live_FIXTURE003','pi_FIXTURE003',399,'gbp');raise exception 'direct plan settlement accepted';exception when check_violation then null;end;
 assert (select n=10 from public.fixture_inventory);
 -- Synthetic current-transaction marker models the actual DOMINION caller. No claim of full provider E2E.
 insert into dominion79.consuming values(a,pg_current_xact_id());
 v:=public.fulfil_paid_stripe_checkout('evt_FIXTURE001','checkout.session.completed',a,'AI-1','cs_live_FIXTURE001','pi_FIXTURE001',399,'gbp');assert v='paid';
 delete from dominion79.consuming where order_id=a;
 v:=public.fulfil_paid_stripe_checkout('evt_FIXTURE001','checkout.session.completed',a,'AI-1','cs_live_FIXTURE001','pi_FIXTURE001',399,'gbp');assert v='already_paid';
 assert (select n=9 from public.fixture_inventory);
 v:=public.fulfil_paid_stripe_checkout('evt_FIXTURE002','checkout.session.completed',b,'AI-2','cs_live_FIXTURE002','pi_FIXTURE002',399,'gbp');assert v='paid';
 assert (select n=8 from public.fixture_inventory);
 begin perform public.fulfil_paid_stripe_checkout(null,'checkout.session.completed',c,'AI-3','cs_live_FIXTURE003','pi_FIXTURE003',399,'gbp');raise exception 'null event accepted';exception when invalid_parameter_value then null;end;
 v:=public.record_verified_stripe_refund('evt_REFUND0001','refund.created','re_FIXTURE001','pi_FIXTURE001',100,'gbp','pending',t,t);assert v='paid';
 update public.orders set updated_at=t where id=a;
 v:=public.record_verified_stripe_refund('evt_REFUND0002','refund.updated','re_FIXTURE001','pi_FIXTURE001',100,'gbp','succeeded',t,t+interval '1 second');assert v='partially_refunded';
 assert (select refunded_pence=100 from public.orders where id=a);
 update public.orders set updated_at=t+interval '5 seconds' where id=a;
 select updated_at,latest_refund_at into rev,rf from public.orders where id=a;
 v:=public.record_verified_stripe_refund('evt_REFUND0002','refund.updated','re_FIXTURE001','pi_FIXTURE001',100,'gbp','succeeded',t,t+interval '2 seconds');assert v='partially_refunded';
 assert (select updated_at=rev from public.orders where id=a);
 v:=public.record_verified_stripe_refund('evt_REFUND0003','refund.created','re_FIXTURE001','pi_FIXTURE001',100,'gbp','pending',t,t);assert v='partially_refunded';
 assert (select updated_at=rev and refunded_pence=100 from public.orders where id=a);
 begin perform public.record_verified_stripe_refund('evt_REFUND0004','refund.updated','re_FIXTURE001','pi_FIXTURE001',100,'gbp','failed',t,t+interval '3 seconds');raise exception 'cash reversal accepted';exception when sqlstate 'PT409' then null;end;
 assert (select refunded_pence=100 from public.orders where id=a);
 perform set_config('request.jwt.claim.sub','11000000-1111-4111-8111-111111111111',true);
 begin perform public.nocturne91_advance_order(a,rev,'pending','in_production');raise exception 'unreviewed refund accepted';exception when invalid_parameter_value then null;end;
 perform public.acknowledge_partial_refund(a,100,rf);
 assert public.nocturne91_advance_order(a,rev,'pending','in_production')->>'status'='in_production';
 begin perform public.nocturne91_advance_order(a,rev,'pending','in_production');raise exception 'stale fulfilment accepted';exception when sqlstate 'PT409' then null;end;
 select updated_at into rev from public.orders where id=a;
 begin perform public.correct_order_fulfilment(a,rev,'in_production','pending','Fixture reason');raise exception 'pending notification correction accepted';exception when sqlstate 'PT409' then null;end;
 update public.order_email_deliveries set state='sent' where order_id=a;
 assert public.correct_order_fulfilment(a,rev,'in_production','pending','Fixture reason');
 v:=public.record_verified_stripe_refund('evt_REFUND0005','refund.created','re_FIXTURE002','pi_FIXTURE001',299,'gbp','succeeded',t+interval '10 seconds',t+interval '10 seconds');assert v='refunded';
 assert (select refunded_pence=399 from public.orders where id=a);
 assert (select count(*)=1 from public.order_email_deliveries where order_id=a and kind='full_refund');
 begin perform public.record_verified_stripe_refund('evt_REFUND0006','refund.created','re_FIXTURE003','pi_FIXTURE001',1,'gbp','succeeded',t,t+interval '11 seconds');raise exception 'overrefund accepted';exception when invalid_parameter_value then null;end;
 assert not exists(select from public.stripe_refunds where refund_id='re_FIXTURE003');
 assert (select n=8 from public.fixture_inventory);
 assert not has_function_privilege('authenticated','public.record_verified_stripe_refund(text,text,text,text,bigint,text,text,timestamptz,timestamptz)','execute');
 assert not has_function_privilege('anon','public.fulfil_paid_stripe_checkout(text,text,uuid,text,text,text,bigint,text)','execute');
end $$;
select 'COMMERCE / BRIDGE managed settlement guard, legacy compatibility, replay, stale refund, cash reversal hold, partial review, full refund and CHAIN PT409 passed' result;
