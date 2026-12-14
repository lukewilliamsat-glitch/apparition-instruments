-- Extra synthetic stock, one matched pair spread across two receipt batches plus ordinary component.
insert into public.inventory(component_id,quantity) values('multi-cap',3),('ordinary-cap',1);
insert into ironclad69.tracking(component_id) values('multi-cap'),('ordinary-cap');
insert into ironclad69.batches(id,component_id,remaining,cost_minor,quantity,origin,received_at) values
 ('11000000-1111-4111-8111-000000000211','multi-cap',1,30,1,'opening',now()-interval '2 days'),
 ('11000000-1111-4111-8111-000000000212','multi-cap',1,40,1,'receipt',now()-interval '1 day'),
 ('11000000-1111-4111-8111-000000000213','multi-cap',1,50,1,'receipt',now()),
 ('11000000-1111-4111-8111-000000000214','ordinary-cap',1,20,1,'receipt',now());
insert into ironclad69.sets(id,state,component_id) values('11000000-1111-4111-8111-000000000311','allocated','multi-cap');
insert into ironclad69.measurements(id,batch_id,quality,slot) values
 ('11000000-1111-4111-8111-000000000411','11000000-1111-4111-8111-000000000212','accepted',1),
 ('11000000-1111-4111-8111-000000000412','11000000-1111-4111-8111-000000000213','accepted',1);
insert into ironclad69.set_members(set_id,unit_id,active) values
 ('11000000-1111-4111-8111-000000000311','11000000-1111-4111-8111-000000000411',true),
 ('11000000-1111-4111-8111-000000000311','11000000-1111-4111-8111-000000000412',true);
insert into public.orders(id,subtotal_pence,delivery_pence,total_pence,items) values
 ('11000000-1111-4111-8111-000000000501',1197,91,1288,'[{"type":"component","productId":"multi-cap","quantity":2,"snapshot":{"dominionSetId":"11000000-1111-4111-8111-000000000311"}},{"type":"component","productId":"ordinary-cap","quantity":1}]'),
 ('11000000-1111-4111-8111-000000000502',1197,91,1288,'[{"type":"component","productId":"multi-cap","quantity":2,"snapshot":{"dominionSetId":"11000000-1111-4111-8111-000000000311"}},{"type":"component","productId":"ordinary-cap","quantity":1}]');
