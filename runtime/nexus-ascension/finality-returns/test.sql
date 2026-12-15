revoke all on function public.ironclad69_write(uuid,text,jsonb) from public,anon;
grant execute on function public.ironclad69_write(uuid,text,jsonb) to authenticated;
revoke all on function ironclad69.change_qty(text,bigint,bigint,text,text,uuid,uuid,uuid,bigint,text,text) from public,anon,authenticated,service_role;
do $$
declare actor uuid:='11000000-1111-4111-8111-111111111111';r uuid:=gen_random_uuid(); b jsonb; v jsonb; rev bigint; h jsonb; order_hash text; st uuid; apply_id uuid:=gen_random_uuid(); snapshot_qty bigint;
begin
 perform set_config('request.jwt.claim.sub',actor::text,true);
 select md5(string_agg(to_jsonb(o)::text,',' order by id)) into order_hash from public.orders o;
 select revision into rev from ironclad69.tracking where component_id='matched-cap';
 b:=jsonb_build_object('componentId','matched-cap','expected',0,'quantity',2,'expectedRevision',rev,'kind','return','reason','Fixture physical return');
 begin perform public.ironclad69_write(r,'adjust',b);raise exception 'uninspected return released';exception when invalid_parameter_value then null;end;
 assert not exists(select from ironclad69.requests where id=r);
 begin perform public.ironclad69_write(r,'adjust',b||'{"returnReview":{"inspected":true,"condition":"quarantine","reference":"QC-FIXTURE-01"}}');raise exception 'quarantine return released';exception when invalid_parameter_value then null;end;
 assert (select quantity=0 from public.inventory where component_id='matched-cap');
 b:=b||'{"returnReview":{"inspected":true,"condition":"saleable","reference":"QC-FIXTURE-01"}}';
 v:=public.ironclad69_write(r,'adjust',b);assert v->>'quantity'='2';
 assert (select quantity=2 from public.inventory where component_id='matched-cap');
 assert (select count(*)=1 from ironclad69.batches where component_id='matched-cap' and origin='adjustment' and remaining=2 and cost_minor is null);
 assert (select count(*)=2 from ironclad69.measurements where batch_id='11000000-1111-4111-8111-000000000201' and quality='retired');
 assert (select count(*)=1 from ironclad69.movements where source=r and kind='return' and reason like '%QC-FIXTURE-01%');
 assert public.ironclad69_write(r,'adjust',b)->>'replayed'='true';
 assert (select quantity=2 from public.inventory where component_id='matched-cap');
 begin perform public.ironclad69_write(gen_random_uuid(),'adjust',b);raise exception 'stale return accepted';exception when sqlstate 'PT409' then null;end;
 begin perform public.ironclad69_write(r,'adjust',b||'{"quantity":3}');raise exception 'changed replay accepted';exception when unique_violation then null;end;
 assert (select md5(string_agg(to_jsonb(o)::text,',' order by id))=order_hash from public.orders o);
 v:=public.ironclad69_write(gen_random_uuid(),'stocktakeOpen','{"componentIds":["matched-cap","fifo-cap"],"reason":"Fixture stock count"}');st:=(v->>'id')::uuid;
 -- Force a revision change on the second component in sorted stocktake order.
 update ironclad69.tracking set revision=revision+1 where component_id='matched-cap';
 select quantity into snapshot_qty from public.inventory where component_id='fifo-cap';
 begin perform public.ironclad69_write(apply_id,'stocktakeApply',jsonb_build_object('id',st,'confirmed',true,'reason','Fixture corrected count','counts',jsonb_build_object('fifo-cap',snapshot_qty+1,'matched-cap',2)));raise exception 'stale count accepted';exception when sqlstate 'PT409' then null;end;
 assert (select quantity=snapshot_qty from public.inventory where component_id='fifo-cap');
 assert not exists(select from ironclad69.movements where source=st);
 assert not exists(select from ironclad69.requests where id=apply_id);
 assert (select state='open' from ironclad69.stocktakes where id=st);
 assert not has_function_privilege('anon','public.ironclad69_write(uuid,text,jsonb)','execute');
 assert not has_function_privilege('authenticated','ironclad69.change_qty(text,bigint,bigint,text,text,uuid,uuid,uuid,bigint,text,text)','execute');
end $$;
select 'FINALITY A: reviewed manual return, unknown acquisition cost, retired measurements preserved, replay/stale stocktake atomic rollback and ACL passed' result;
