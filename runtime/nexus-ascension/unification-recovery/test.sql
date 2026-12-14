-- Disposable failure injection: prove transaction rollback and successful retry, not a new return writer.
insert into public.inventory(component_id,quantity) values('recovery-a',1),('recovery-b',1);
insert into ironclad69.tracking(component_id) values('recovery-a'),('recovery-b');
insert into ironclad69.batches(id,component_id,remaining,cost_minor,quantity,origin) values
 ('11000000-1111-4111-8111-000000000221','recovery-a',1,30,1,'receipt'),
 ('11000000-1111-4111-8111-000000000222','recovery-b',1,40,1,'receipt');
insert into public.orders(id,subtotal_pence,delivery_pence,total_pence,items) values
 ('11000000-1111-4111-8111-000000000601',798,91,889,'[{"type":"component","productId":"recovery-a","quantity":1},{"type":"component","productId":"recovery-b","quantity":1}]');
create function public.fixture_fail_second() returns trigger language plpgsql as $$
begin
 if new.component_id='recovery-b' and new.quantity<old.quantity then
  if not exists(select from ironclad69.movements where component_id='recovery-a') then raise exception 'First component not yet consumed';end if;
  raise exception 'Fixture second-component failure' using errcode='23514';
 end if;
 return new;
end $$;
create trigger zz_fixture_fail_second before update of quantity on public.inventory for each row execute function public.fixture_fail_second();
do $$
declare o uuid:='11000000-1111-4111-8111-000000000601';p jsonb;e jsonb;f jsonb;v jsonb;t bigint:=floor(extract(epoch from clock_timestamp()));before_stock jsonb;before_provenance jsonb;
begin
 p:=public.convergence92_prepare(o,'fixture:recovery',t+2700);
 assert public.convergence92_attach(o,p->>'binding','cs_live_RECOVERY01');
 e:=jsonb_build_object('object','event','id','evt_RECOVERY01','type','checkout.session.completed','livemode',true,'created',t,'data',jsonb_build_object('object',
 jsonb_build_object('object','checkout.session','livemode',true,'id','cs_live_RECOVERY01','client_reference_id',o::text,'metadata',jsonb_build_object('dominion_binding',p->>'binding'),
 'amount_total',889,'currency','gbp','status','complete','payment_status','paid','payment_intent','pi_RECOVERY01',
 'customer_details',jsonb_build_object('name','Fixture Customer','email','fixture@example.invalid'),
 'shipping_details',jsonb_build_object('name','Fixture Customer','address',jsonb_build_object('line1','Fixture Street','city','Fixture','postal_code','XX1 1XX','country','GB')))));
 begin perform public.fixture_signed(e);raise exception 'Failure injection did not stop settlement';exception when check_violation then if sqlerrm<>'Fixture second-component failure' then raise;end if;end;
 assert (select sum(quantity)=2 from public.inventory where component_id in ('recovery-a','recovery-b'));
 assert (select sum(remaining)=2 from ironclad69.batches where component_id in ('recovery-a','recovery-b'));
 assert not exists(select from ironclad69.movements where component_id in ('recovery-a','recovery-b'));
 assert (select payment_status='unpaid' and customer='{}'::jsonb from public.orders where id=o);
 assert (select state='held' from dominion79.holds where order_id=o);
 assert not exists(select from dominion79.provenance where order_id=o);
 assert not exists(select from convergence92.receipts where order_id=o);
 assert not exists(select from dominion79.provider_events where order_id=o);
 assert not exists(select from dominion79.consuming);
 drop trigger zz_fixture_fail_second on public.inventory;
 v:=public.fixture_signed(e);assert v->>'outcome'='paid';
 assert (select sum(quantity)=0 from public.inventory where component_id in ('recovery-a','recovery-b'));
 assert (select count(*)=2 from ironclad69.movements where component_id in ('recovery-a','recovery-b'));
 assert (select count(*)=2 from dominion79.provenance where order_id=o);
 assert public.fixture_signed(e)->>'outcome'='duplicate';
 select jsonb_agg(to_jsonb(i) order by component_id) into before_stock from public.inventory i;
 select jsonb_agg(to_jsonb(pr) order by component_id) into before_provenance from dominion79.provenance pr where order_id=o;
 f:=jsonb_build_object('object','event','id','evt_RECOVERY02','type','refund.created','livemode',true,'created',t,'data',jsonb_build_object('object',
 jsonb_build_object('object','refund','id','re_RECOVERY01','payment_intent','pi_RECOVERY01','amount',889,'currency','gbp','status','succeeded','created',t)));
 v:=public.fixture_signed(f);assert v->>'outcome'='refunded';
 assert public.fixture_signed(f)->>'outcome'='duplicate';
 assert (select payment_status='refunded' and refunded_pence=889 from public.orders where id=o);
 assert (select jsonb_agg(to_jsonb(i) order by component_id)=before_stock from public.inventory i);
 assert (select jsonb_agg(to_jsonb(pr) order by component_id)=before_provenance from dominion79.provenance pr where order_id=o);
 assert (select count(*)=2 from ironclad69.movements where component_id in ('recovery-a','recovery-b'));
end $$;
select 'UNITY recovery: second-component failure after first deduction rolls back all stock, cash, contact, provenance and receipts; exact retry succeeds; full refund/replay never auto-restocks' result;
