do $$
declare a uuid:='11000000-1111-4111-8111-000000000001';c uuid:='11000000-1111-4111-8111-000000000003';
 t bigint:=floor(extract(epoch from clock_timestamp()));event jsonb;refund jsonb;expire jsonb;v jsonb;rev timestamptz;
begin
 event:=jsonb_build_object('object','event','id','evt_SIGNED0001','type','checkout.session.completed','livemode',true,'created',t,'data',jsonb_build_object('object',
 jsonb_build_object('object','checkout.session','livemode',true,'id','cs_live_FIXTURE001','client_reference_id',a::text,'metadata',jsonb_build_object('dominion_binding',repeat('a',64)),
 'amount_total',399,'currency','gbp','status','complete','payment_status','paid','payment_intent','pi_FIXTURE001',
 'customer_details',jsonb_build_object('name','Fixture Customer','email','fixture@example.invalid'),
 'shipping_details',jsonb_build_object('name','Fixture Customer','address',jsonb_build_object('line1','Fixture Street','city','Fixture','postal_code','XX1 1XX','country','GB')))));
 begin perform public.fixture_signed(event,true);raise exception 'bad signature accepted';exception when invalid_authorization_specification then null;end;
 begin perform public.fixture_signed(jsonb_set(event,'{data,object,amount_total}','400'));raise exception 'wrong amount accepted';exception when check_violation then null;end;
 begin perform public.fulfil_paid_stripe_checkout('evt_DIRECT0001','checkout.session.completed',a,'AI-1','cs_live_FIXTURE001','pi_FIXTURE001',399,'gbp');raise exception 'managed bypass accepted';exception when check_violation then null;end;
 assert (select quantity=2 from public.inventory where component_id='fixture-cap');
 v:=public.fixture_signed(event);assert v->>'outcome'='paid';
 assert (select quantity=1 from public.inventory where component_id='fixture-cap');
 assert (select state='consumed' from dominion79.holds where order_id=a);
 assert (select payment_status='paid' and fulfillment_applied_at is not null from public.orders where id=a);
 assert (select count(*)=1 from dominion79.provenance where order_id=a);
 assert not exists(select from dominion79.consuming);
 v:=public.fixture_signed(event);assert v->>'outcome'='duplicate';
 assert (select quantity=1 from public.inventory where component_id='fixture-cap');
 begin perform public.fixture_signed(jsonb_set(event,'{data,object,amount_total}','400'));raise exception 'changed event accepted';exception when unique_violation then null;end;
 refund:=jsonb_build_object('object','event','id','evt_SIGNED0002','type','refund.created','livemode',true,'created',t,'data',jsonb_build_object('object',
 jsonb_build_object('object','refund','id','re_FIXTURE001','payment_intent','pi_FIXTURE001','amount',100,'currency','gbp','status','succeeded','created',t)));
 v:=public.fixture_signed(refund);assert v->>'outcome'='partially_refunded';
 select updated_at into rev from public.orders where id=a;
 v:=public.fixture_signed(refund);assert v->>'outcome'='duplicate';
 assert (select refunded_pence=100 and updated_at=rev from public.orders where id=a);
 expire:=jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(jsonb_set(event,'{id}','"evt_SIGNED0003"'),'{type}','"checkout.session.expired"'),'{data,object,id}','"cs_live_FIXTURE003"'),'{data,object,client_reference_id}',to_jsonb(c::text)),'{data,object,status}','"expired"'),'{data,object,payment_status}','"unpaid"');
 v:=public.fixture_signed(expire);assert v->>'outcome'='expired';
 assert (select state='expired' from dominion79.holds where order_id=c);
 assert (select payment_status='unpaid' from public.orders where id=c);
 assert (select quantity=1 from public.inventory where component_id='fixture-cap');
 assert (select count(*)=3 from convergence92.receipts);
 assert (select count(*)=1 from dominion79.provider_events);
end $$;
select 'BRIDGE actual HMAC receiver -> DOMINION consume -> guarded settlement -> actual inventory command; refund replay, expiry and conflicting event passed' result;
