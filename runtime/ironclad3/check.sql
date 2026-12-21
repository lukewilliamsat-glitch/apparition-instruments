do $test$
declare a uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); l uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); s uuid:=gen_random_uuid(); k uuid:=gen_random_uuid(); d jsonb; v jsonb; res jsonb; saved jsonb;
begin
 perform set_config('test.actor',a::text,true);
 insert into public.admin_members values(a);
 insert into public.components values('t','T','Finished','treble-bleeds'),('c','C','Raw','capacitors'),('r','R','Resistor','resistors');
 insert into public.inventory(component_id,quantity) values('t',7),('c',0),('r',0);
 insert into ironclad69.tracking(component_id) values('t');
 insert into ironclad69.suppliers values(s,true);
 insert into ironclad69.purchase_orders values(p,'partial',s,1,'Fixture','GBP','quantity','{}','','',current_date);
 insert into ironclad69.purchase_lines values(l,p,'t',20,10,1,'',10,200,0);
 insert into ironclad69.receipts values(r,p);
 insert into ironclad69.batches(component_id,origin,quantity,remaining,receipt_id,line_id,cost_minor,evidence)
 values('t','receipt',6,3,r,l,60,'fixture'),('t','receipt',4,4,r,l,40,'fixture');
 d:=jsonb_build_object('revision',1,'supplierId',s,'reference','Fixture','reason','Wrong component','currency','GBP','method','quantity','charges','{"freight":10}'::jsonb,
 'lines',jsonb_build_array(jsonb_build_object('lineId',l,'componentId','c','quantity',9,'gbpMinor',90),'{"componentId":"r","quantity":10,"gbpMinor":30}'::jsonb),'stock','keep');
 v:=public.ironclad116a_purchase_edit(p,null,d);
 assert (v->>'totalMinor')::int=130 and (v->>'consumedUnits')::int=3 and (v->>'remainingDeltaMinor')::int=-70;
 assert (ironclad69.weighted_pool('t')->>'costedUnits')::int=7;
 begin
 perform public.ironclad116a_purchase_edit(p,k,d,'stale');
 raise exception 'accepted stale';
 exception when serialization_failure then null;end;
 saved:=d;
 -- Force a late audit failure after receipt changes and check full rollback.
 begin
   alter table ironclad69.purchase_correction116a add constraint force_failure check(false);
   perform public.ironclad116a_purchase_edit(p,k,d,v->>'preview');
   raise exception 'expected audit failure';
 exception when check_violation then null;end;
 assert (select count(*)=2 from ironclad69.batches where line_id=l);
 assert not exists(select from ironclad69.movements);
 -- Exercise independent alternatives in rolled-back subtransactions.
 begin
   d:='{"operation":"void","reason":"Wrong order","revision":1,"stock":"keep"}';
   v:=public.ironclad116a_purchase_edit(p,null,d);
   perform public.ironclad116a_purchase_edit(p,k,d,v->>'preview');
   assert (select state='cancelled' from ironclad69.purchase_orders);
   assert (select quantity=7 from public.inventory where component_id='t');
   assert (select count(*)=2 from ironclad69.batches where line_id is null);
   raise sqlstate 'Z0001';
 exception when sqlstate 'Z0001' then null;end;
 d:=saved;
 begin
   d:=jsonb_set(d,'{lines,0,componentId}','"t"');
   d:=jsonb_set(d,'{lines,0,quantity}','20');
   v:=public.ironclad116a_purchase_edit(p,null,d);
   perform public.ironclad116a_purchase_edit(p,k,d,v->>'preview');
   assert (select sum(received)=10 from ironclad69.purchase_lines);
   assert (select sum(cost_minor)=48 from ironclad69.batches);
   raise sqlstate 'Z0001';
 exception when sqlstate 'Z0001' then null;end;
 begin
   d:=saved #- '{lines,0}';
   v:=public.ironclad116a_purchase_edit(p,null,d);
   perform public.ironclad116a_purchase_edit(p,k,d,v->>'preview');
   assert (select count(*)=1 and min(component_id)='r' from ironclad69.purchase_lines);
   raise sqlstate 'Z0001';
 exception when sqlstate 'Z0001' then null;end;
 d:=saved;
 v:=public.ironclad116a_purchase_edit(p,null,d);
 res:=public.ironclad116a_purchase_edit(p,k,d,v->>'preview');
 assert (res->>'requiresReconciliation')::boolean;
 assert (public.ironclad116a_purchase_edit(p,k,d,v->>'preview')->>'replayed')::boolean;
 assert (select count(*)=2 and sum(received)=0 from ironclad69.purchase_lines);
 assert (select state='ordered' from ironclad69.purchase_orders);
 assert (ironclad69.weighted_pool('t')->>'costedUnits')::int=0;
 assert (select sum(quantity)=7 from public.inventory) and (select count(*)=1 and sum(delta)=0 from ironclad69.movements);
 d:='{"operation":"void","reason":"Duplicate purchase","revision":2,"stock":"keep"}';
 v:=public.ironclad116a_purchase_edit(p,null,d);
 perform public.ironclad116a_purchase_edit(p,gen_random_uuid(),d,v->>'preview');
 assert (select state='cancelled' from ironclad69.purchase_orders);
 assert not exists(select from ironclad69.purchase_lines);
 assert (select count(*)=2 from ironclad69.purchase_correction116a);
end $test$;
