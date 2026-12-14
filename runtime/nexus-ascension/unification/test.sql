create trigger dominion79_protect_reservations before update of quantity on public.inventory for each row execute function dominion79.guard_inventory();
create trigger ironclad69_track after update of quantity,stock_unit on public.inventory for each row execute function ironclad69.track_inventory();
do $$
declare items jsonb; req jsonb; quote jsonb; v jsonb; oid uuid; plan jsonb; event jsonb; t bigint:=floor(extract(epoch from clock_timestamp()));session text; intent text; component text; setid text; idx int; rev timestamptz;
begin
 for idx in 1..2 loop
  component:=case when idx=1 then 'matched-cap' else 'fifo-cap' end;
  setid:=case when idx=1 then '11000000-1111-4111-8111-000000000301' else '11000000-1111-4111-8111-000000000302' end;
  session:='cs_live_UNIFY000'||idx;intent:='pi_UNIFY000'||idx;
  items:=jsonb_build_array(jsonb_build_object('type','component','productId',component,'sku',case when idx=1 then 'CAP-MATCH' else 'CAP-FIFO' end,'quantity',2,'unitPrice',399,'currency','GBP','snapshot',jsonb_build_object('dominionSetId',setid)));
  quote:=coronation122b.quote(items,null);
  req:=jsonb_build_object('requestId',gen_random_uuid(),'items',items,'quoteId',coronation122b.fingerprint(quote),'deliveryMethod','letter','expectedDeliveryPence',91,'ownerUserId',null);
  v:=public.coronation122b_checkout(req,'guest:checkout',t+2700);oid:=(v->>'id')::uuid;plan:=v->'plan';
  assert v->>'totalPence'='889' and plan->>'expectedMinor'='889';
  assert (select state='held' from dominion79.holds where order_id=oid);
  assert (select count(*)=2 from dominion79.active_units where order_id=oid);
  assert (public.coronation122b_checkout(req,'guest:checkout',t+2700)->>'id')=oid::text;
  assert public.convergence92_attach(oid,plan->>'binding',session);
  select updated_at into rev from public.orders where id=oid;
  assert public.convergence92_attach(oid,plan->>'binding',session);
  assert (select updated_at=rev from public.orders where id=oid);
  begin perform public.convergence92_attach(oid,plan->>'binding','cs_live_CONFLICT0001');raise exception 'wrong session accepted';exception when unique_violation then null;end;
  event:=jsonb_build_object('object','event','id','evt_UNIFY000'||idx,'type','checkout.session.completed','livemode',true,'created',t,'data',jsonb_build_object('object',
   jsonb_build_object('object','checkout.session','livemode',true,'id',session,'client_reference_id',oid::text,'metadata',jsonb_build_object('dominion_binding',plan->>'binding'),
   'amount_total',889,'currency','gbp','status','complete','payment_status','paid','payment_intent',intent,
   'customer_details',jsonb_build_object('name','Fixture Customer','email','fixture@example.invalid'),
   'shipping_details',jsonb_build_object('name','Fixture Customer','address',jsonb_build_object('line1','Fixture Street','city','Fixture','postal_code','XX1 1XX','country','GB')))));
  if idx=1 then
   v:=public.fixture_signed(event);assert v->>'outcome'='paid';
   assert (select quantity=0 from public.inventory where component_id=component);
   assert (select remaining=0 from ironclad69.batches where component_id=component);
   assert (select count(*)=2 from ironclad69.measurements where batch_id='11000000-1111-4111-8111-000000000201' and quality='retired');
   assert (select cardinality(measured_units)=2 and batches->0->>'quantity'='2' from dominion79.provenance where order_id=oid);
   assert (select state='consumed' from dominion79.holds where order_id=oid);
   assert public.fixture_signed(event)->>'outcome'='duplicate';
   assert (select count(*)=1 from ironclad69.movements where component_id=component);
  else
   -- Older unmeasured stock would be consumed first by FIFO: refuse to claim exact measured settlement.
   begin perform public.fixture_signed(event);raise exception 'wrong physical pick accepted';exception when check_violation then if sqlerrm<>'The legacy batch selection does not prove the measured pick' then raise;end if;end;
   assert (select quantity=3 from public.inventory where component_id=component);
   assert (select sum(remaining)=3 from ironclad69.batches where component_id=component);
   assert (select state='held' from dominion79.holds where order_id=oid);
   assert (select state='allocated' from ironclad69.sets where id=setid::uuid);
   assert (select count(*)=2 from dominion79.active_units where order_id=oid);
   assert (select payment_status='unpaid' and customer='{}'::jsonb from public.orders where id=oid);
   assert not exists(select from dominion79.provenance where order_id=oid);
   assert not exists(select from convergence92.receipts where order_id=oid);
   assert not exists(select from ironclad69.movements where component_id=component);
  end if;
 end loop;
 assert not exists(select from dominion79.consuming);
end $$;
select 'U1/U2 actual quote checkout -> prepare/reserve -> attach -> HMAC -> consume -> tracked inventory triggers: exact pair success and FIFO mismatch atomic rollback passed' result;
