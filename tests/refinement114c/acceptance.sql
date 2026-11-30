begin;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$
declare result jsonb;orders jsonb;request uuid:=gen_random_uuid();s jsonb;input jsonb;customer uuid:=gen_random_uuid();instrument uuid:=gen_random_uuid();quote uuid:=gen_random_uuid();
begin
 if has_function_privilege('anon','public.workshop114c_delete(text,integer,uuid)','execute') or has_function_privilege('service_role','public.workshop114c_order(jsonb,uuid)','execute') or has_schema_privilege('authenticated','workshop114c','usage') then raise exception 'ACL leak';end if;
 select jsonb_agg(jsonb_build_object('id',id,'revision',revision,'category',category,'display_order',n*10)) into orders from (select *,row_number()over(partition by category order by display_order desc,id) n from workshop114a.service where status<>'archived') x;
 result:=public.workshop114c_order(orders,request);
 if result<>public.workshop114c_order(orders,request) then raise exception 'Idempotency failed';end if;
 begin perform public.workshop114c_order(orders,gen_random_uuid());raise exception 'Stale ordering accepted';exception when serialization_failure then null;end;
 s:=public.workshop114a_service_save('unused-fixture',0,'{"name":"Unused fixture service","description":"Fixture only","category":"setup","pricing":"fixed","price_pence":1234,"display_order":999,"status":"hidden"}',gen_random_uuid());
 result:=public.workshop114c_delete('unused-fixture',1,gen_random_uuid());
 if result->>'outcome'<>'deleted' or exists(select from workshop114a.service where id='unused-fixture') or not exists(select from workshop114a.change where service_id='unused-fixture') then raise exception 'Unused removal/audit preservation';end if;
 begin perform public.workshop114a_service_save('unused-fixture',0,s-array['id','revision','updated_at'],gen_random_uuid());raise exception 'Deleted ID reused';exception when invalid_parameter_value then null;end;
 insert into workshop114b.record(id,kind,status,data) values(customer,'customer','active','{"name":"Fixture customer"}');
 insert into workshop114b.record(id,kind,status,customer_id,data) values(instrument,'instrument','active',customer,'{"model":"Fixture guitar"}');
 insert into workshop114b.record(id,kind,status,customer_id,instrument_id,data) values(quote,'quotation','accepted',customer,instrument,'{"lines":[{"service_id":"setup","description":"Original setup snapshot","unit_pence":4500}]}');
 result:=public.workshop114c_delete('setup',(select revision from workshop114a.service where id='setup'),gen_random_uuid());
 if result->>'outcome'<>'archived' or (select status from workshop114a.service where id='setup')<>'archived' or (select data->'lines'->0->>'unit_pence' from workshop114b.record where id=quote)<>'4500' then raise exception 'Referenced service history not retained';end if;
 raise notice 'PASS explicit atomic ordering, stale conflict, idempotency, safe deletion, tombstones, archival, snapshots and audit preservation';
end $$;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
set local role authenticated;
do $$begin
 begin perform public.workshop114c_order('[]',gen_random_uuid());raise exception 'Non-admin order permitted';exception when insufficient_privilege then null;end;
 begin perform public.workshop114c_delete('setup',1,gen_random_uuid());raise exception 'Non-admin delete permitted';exception when insufficient_privilege then null;end;
end $$;
reset role;rollback;
