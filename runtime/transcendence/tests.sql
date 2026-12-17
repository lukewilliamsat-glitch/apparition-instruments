do $$
declare c text:='transcendence-fixture'; p uuid:=gen_random_uuid(); l uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); rid uuid:=gen_random_uuid();
 payload jsonb; result jsonb; rejected boolean; snapshot jsonb;
begin
 insert into public.inventory(component_id,quantity) values(c,200);
 insert into ironclad69.tracking values(c,1);
 insert into ironclad69.purchase_orders values(p,'partial',1,'INV-01','Original receipt');
 insert into ironclad69.purchase_lines values(l,p,c,50,1,249,0);
 insert into ironclad69.receipts(po_id,actor,reference,notes,effective_date) values(p,ironclad69.actor(),'initial','1 arrived',current_date);
 insert into ironclad69.batches(id,component_id,origin,quantity,remaining) values(b,c,'adjustment',199,199);
 insert into ironclad69.batches(component_id,origin,quantity,remaining,cost_minor) values(c,'receipt',1,1,4);
 payload:=jsonb_build_object('id',p,'revision',1,'reference','counted','date','2026-08-23','notes','Verified supplier invoice','lines',
 jsonb_build_array(jsonb_build_object('lineId',l,'quantity',49,'batchId',b,'stockRevision',1,'physical',200,'lot','')));
 -- Reject previously measured stock without any partial mutation.
 insert into ironclad69.measurements values(b);
 rejected:=false;begin perform public.ironclad69_write(gen_random_uuid(),'receiveCounted',payload);exception when sqlstate 'PT409' then rejected:=true;end;
 assert rejected and (select count(*) from ironclad69.receipts where po_id=p)=1;
 delete from ironclad69.measurements where batch_id=b;
 rejected:=false;begin perform public.ironclad69_write(gen_random_uuid(),'receiveCounted',jsonb_set(payload,'{lines,0,physical}','199'));exception when sqlstate 'PT409' then rejected:=true;end;
 assert rejected and (select quantity from public.inventory where component_id=c)=200;
 result:=public.ironclad69_write(rid,'receiveCounted',payload);
 assert result->>'state'='received' and result#>>'{batches,0,costMinor}'='245',result::text;
 assert (select quantity from public.inventory where component_id=c)=200;
 assert (select sum(remaining) from ironclad69.batches where component_id=c)=200;
 assert (select remaining=150 and quantity=150 and cost_minor is null from ironclad69.batches where id=b);
 assert (select sum(cost_minor) from ironclad69.batches where component_id=c)=249;
 assert (select received from ironclad69.purchase_lines where id=l)=50;
 assert (select count(*) from ironclad69.movements where component_id=c and delta=0 and previous=resulting)=1;
 assert public.ironclad69_write(rid,'receiveCounted',payload)->>'replayed'='true';
 assert (select count(*) from ironclad69.receipts where po_id=p)=2;
 rejected:=false;begin perform public.ironclad69_write(gen_random_uuid(),'receiveCounted',payload);exception when others then rejected:=true;end;
 assert rejected and (select quantity from public.inventory where component_id=c)=200;
end $$;
-- Existing SINGULARITY assertions execute against the augmented projection.
do $$ declare r jsonb;begin
 r:=public.command63_financial_nexus(null,current_date,current_date)#>'{records,0}';
 assert r->>'day'=current_date::text and r?'items' and r?'adMinor' and r?'feesKnownMinor';
end $$;
