do $$
declare c text:='eternity-fixture'; po uuid:=gen_random_uuid(); ln uuid:=gen_random_uuid(); rr uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); pick uuid:=gen_random_uuid(); st uuid:=gen_random_uuid(); h uuid:=gen_random_uuid(); r jsonb;
begin
 insert into public.components(id,name,sku,active,individually,category) values(c,'Pool test','POOLED',true,true,'capacitors');
 insert into public.inventory(component_id,quantity) values(c,10);
 insert into ironclad69.tracking(component_id,revision,low,target) values(c,1,7,12);
 insert into ironclad69.purchase_orders(id,state,revision,reference,evidence) values(po,'received',1,'test','test evidence');
 insert into ironclad69.purchase_lines(id,po_id,component_id,quantity,received,merchandise_minor,allocation_minor) values(ln,po,c,6,6,321,0);
 insert into ironclad69.receipts(id,po_id,reference) values(rr,po,'receipt');
 insert into ironclad69.batches(id,component_id,origin,quantity,remaining,cost_minor,receipt_id,line_id) values(b,c,'receipt',6,6,321,rr,ln);
 -- A legacy number with no authorised opening evidence is NOT verified landed cost.
 insert into ironclad69.batches(component_id,origin,quantity,remaining,cost_minor) values(c,'opening',4,4,777);
 insert into ironclad69.measurements(id,batch_id,quality) values(pick,b,'accepted');
 insert into ironclad69.sets(id,component_id,state) values(st,c,'allocated');
 insert into ironclad69.set_members values(st,pick,true);
 insert into dominion79.holds values(h,'held');
 insert into dominion79.hold_lines values(h,c,2,array[pick]);
 insert into dominion79.active_units values(pick,h);
 r:=public.ironclad69_read('inventory',jsonb_build_object('componentId',c))#>'{0}';
 assert r->>'available'='7' and r->>'suggested'='5' and r->>'reserved'='2',r::text;
 assert r->>'covered'='10' and r->>'known_units'='6' and r->>'known_value_minor'='321',r::text;
 assert r#>>'{pool,unitMicro}'='535000' and r#>>'{pool,coverage}'='partial' and r->>'reconciliation'='false',r::text;
 assert jsonb_array_length(public.ironclad69_read('inventory',jsonb_build_object('componentId',c,'status','low')))=1;
 -- Overlap protection is computed once in the canonical stock calculation; invalid repeated picks must not become zero stock.
 insert into dominion79.hold_lines values(h,c,1,array[pick]);
 r:=public.ironclad69_read('inventory',jsonb_build_object('componentId',c,'status','reconciliation'))#>'{0}';
 assert r?'pool' and r->>'available' is null and r->>'suggested' is null and r->>'reconciliation'='true',r::text;
 delete from dominion79.hold_lines where order_id=h and quantity=1;
 update public.inventory set quantity=9 where component_id=c;
 r:=public.ironclad69_read('inventory',jsonb_build_object('componentId',c,'status','reconciliation'))#>'{0}';
 assert r->>'reconciliation'='true' and r->>'suggested' is null and r->>'known_value_minor' is null,r::text;
 assert (select sum(remaining) from ironclad69.batches where component_id=c)=10;
end $$;
