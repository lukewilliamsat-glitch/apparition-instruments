insert into quartermaster79.material values('ENV','Envelope',5,array[100,80,4],5);
insert into quartermaster79.purchase(sku,received_at,remaining,quantity,total_minor) values('ENV','2022-01-01',1,10,100),('ENV','2023-01-01',4,4,20);
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); request uuid:=gen_random_uuid(); payload jsonb; plan jsonb; applied jsonb;
begin
 insert into public.orders(id,reference,status,payment_status,fulfillment_applied_at) values (a,'old','completed','paid',now()),(b,'new','pending','paid',now());
 insert into quartermaster79.packing(order_id,sku,state,request_id) values(b,'ENV','reserved',request);
 assert quartermaster116b_history('catalogue','{}')#>>'{materials,0,available}'='4';
 payload:=jsonb_build_object('orders',jsonb_build_array(a),'materials','[{"sku":"ENV","quantity":5}]'::jsonb,'stock','adjust','evidence','test consumption');
 begin perform quartermaster116b_history('preview',payload);raise exception 'reserved stock was available';exception when check_violation then null;end;
 payload:=jsonb_set(payload,'{materials,0,quantity}','3');
 plan:=quartermaster116b_history('preview',payload);
 assert plan->>'packagingMinor'='18';
 assert (select quantity=5 from quartermaster79.material);
 payload:=payload||jsonb_build_object('request',gen_random_uuid(),'preview',plan);
 applied:=quartermaster116b_history('apply',payload);
 assert applied->>'applied'='1' and applied=quartermaster116b_history('apply',payload);
 assert (select sum(remaining)=2 from quartermaster79.purchase);
 assert (select count(*)=2 and sum(quantity_delta)=-3 from quartermaster79.movement);
 assert quartermaster79.complete(b,request,null,array[105,90,5],15,'letter',null,null)='packed';
 assert quartermaster79.complete(b,request,null,array[105,90,5],15,'letter',null,null)='packed';
 assert (select actual_material_minor=5 from quartermaster79.packing);
 assert (select sum(remaining)=1 from quartermaster79.purchase);
 assert (select quantity=1 from quartermaster79.material);
end$$;
