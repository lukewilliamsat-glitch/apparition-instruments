-- Run after the original U1/U2 acceptance, which deliberately leaves the FIFO mismatch order held.
do $$
declare o public.orders%rowtype; plan convergence87.checkout_plans%rowtype; event jsonb;v jsonb; t bigint:=floor(extract(epoch from clock_timestamp())); 
begin
 select * into strict o from public.orders where items->0->>'productId'='fifo-cap';
 select * into strict plan from convergence87.checkout_plans where order_id=o.id;
 event:=jsonb_build_object('object','event','id','evt_UNIFY0002','type','checkout.session.completed','livemode',true,'created',t,'data',jsonb_build_object('object',
  jsonb_build_object('object','checkout.session','livemode',true,'id',plan.session_id,'client_reference_id',o.id::text,'metadata',jsonb_build_object('dominion_binding',plan.binding),
  'amount_total',889,'currency','gbp','status','complete','payment_status','paid','payment_intent','pi_UNIFY0002',
  'customer_details',jsonb_build_object('name','Fixture Customer','email','fixture@example.invalid'),
  'shipping_details',jsonb_build_object('name','Fixture Customer','address',jsonb_build_object('line1','Fixture Street','city','Fixture','postal_code','XX1 1XX','country','GB')))));
 v:=public.fixture_signed(event);assert v->>'outcome'='paid',v::text;
 assert (select quantity=1 from public.inventory where component_id='fifo-cap');
 assert (select remaining=1 from ironclad69.batches where id='11000000-1111-4111-8111-000000000202');
 assert (select remaining=0 from ironclad69.batches where id='11000000-1111-4111-8111-000000000203');
 assert (select count(*)=2 from ironclad69.measurements where batch_id='11000000-1111-4111-8111-000000000203' and quality='retired');
 assert (select cardinality(measured_units)=2 and batches->0->>'batch'='11000000-1111-4111-8111-000000000203' and batches->0->>'quantity'='2' from dominion79.provenance where order_id=o.id);
 assert (select state='consumed' from dominion79.holds where order_id=o.id);
 assert public.fixture_signed(event)->>'outcome'='duplicate';
 assert (select count(*)=1 from ironclad69.movements where component_id='fifo-cap');
 -- Ordinary unreserved stock changes still use the original FIFO allocation path.
 update public.inventory set quantity=0 where component_id='fifo-cap';
 assert (select remaining=0 from ironclad69.batches where id='11000000-1111-4111-8111-000000000202');
 assert (select count(*)=2 from ironclad69.movements where component_id='fifo-cap');
end $$;
select 'U2 exact measured allocation candidate: formerly refused FIFO mismatch settles correct pair, older batch preserved, signed replay and ordinary FIFO retained' result;
