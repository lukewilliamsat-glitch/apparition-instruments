\set ON_ERROR_STOP on
begin read only;
set local role anon;
select case when jsonb_array_length(public.workshop114a_catalogue()->'services')=16 then true else null end as sixteen_seed_services;
rollback;
begin read only;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
set local role authenticated;
select jsonb_array_length(public.workshop114a_admin_catalogue()->'services') as admin_read_only_count;
rollback;
do $$declare r text; sig text;begin
 foreach r in array array['anon','authenticated','service_role'] loop
  if has_schema_privilege(r,'workshop114a','usage') or has_table_privilege(r,'workshop114a.service','select,insert,update,delete') or has_table_privilege(r,'workshop114a.change','select,insert,update,delete') then raise exception 'Direct access unexpectedly open: %',r;end if;
 end loop;
 foreach r in array array['anon','service_role'] loop
  foreach sig in array array['public.workshop114a_admin_catalogue()','public.workshop114a_service_save(text,integer,jsonb,uuid)'] loop
   if has_function_privilege(r,sig,'execute') then raise exception 'Privileged RPC unexpectedly open: % %',r,sig;end if;
  end loop;
 end loop;
 if (select count(*) from pg_class where relnamespace='workshop114a'::regnamespace and relkind='r' and relrowsecurity)=2 then null;else raise exception 'Missing RLS';end if;
end $$;
set role authenticated;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
do $$begin
 begin perform public.workshop114a_admin_catalogue();raise exception 'Non-Admin read passed';exception when insufficient_privilege then null;end;
 begin perform public.workshop114a_service_save('setup',1,'{}',gen_random_uuid());raise exception 'Non-Admin write passed';exception when insufficient_privilege then null;end;
end $$;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$declare v jsonb; saved jsonb; again jsonb; request uuid:=gen_random_uuid();begin
 v:='{"name":"Setup fixture","description":"Fixture <script>text</script>","category":"setup","pricing":"from","price_pence":4567,"display_order":5,"status":"published"}';
 saved:=public.workshop114a_service_save('setup',1,v,request);
 if saved->>'revision'<>'2' or saved->>'price_pence'<>'4567' then raise exception 'Save failed';end if;
 again:=public.workshop114a_service_save('setup',1,v,request);
 if again<>saved then raise exception 'Retry was not idempotent';end if;
 begin perform public.workshop114a_service_save('setup',1,v,gen_random_uuid());raise exception 'Stale write passed';exception when serialization_failure then null;end;
 begin perform public.workshop114a_service_save('setup',2,v||'{"price_pence":-1}',gen_random_uuid());raise exception 'Negative price passed';exception when invalid_parameter_value then null;end;
 begin perform public.workshop114a_service_save('setup',2,v||'{"price_pence":45.6}',gen_random_uuid());raise exception 'Fractional minor units passed';exception when invalid_parameter_value then null;end;
 begin perform public.workshop114a_service_save('setup',2,v||'{"private":"x"}',gen_random_uuid());raise exception 'Unknown key passed';exception when invalid_parameter_value then null;end;
 begin perform public.workshop114a_service_save('setup',2,v||'{"name":""}',gen_random_uuid());raise exception 'Empty name passed';exception when invalid_parameter_value then null;end;
 begin perform public.workshop114a_service_save('setup',2,v||'{"price_pence":42}',request);raise exception 'Changed retry passed';exception when invalid_parameter_value then null;end;
 saved:=public.workshop114a_service_save('setup',2,v||'{"status":"hidden"}',gen_random_uuid());
 if exists(select from jsonb_array_elements(public.workshop114a_catalogue()->'services') s where s->>'id'='setup') then raise exception 'Hidden service leaked';end if;
 saved:=public.workshop114a_service_save('setup',3,v||'{"status":"archived"}',gen_random_uuid());
 if exists(select from jsonb_array_elements(public.workshop114a_catalogue()->'services') s where s->>'id'='setup') then raise exception 'Archived service leaked';end if;
 saved:=public.workshop114a_service_save('setup',4,v||'{"pricing":"quote","price_pence":null}',gen_random_uuid());
 if saved->'price_pence'<>'null'::jsonb then raise exception 'Quotation failed';end if;
 saved:=public.workshop114a_service_save('new-service',0,v,gen_random_uuid());
 if saved->>'revision'<>'1' then raise exception 'New service failed';end if;
 if exists(select from jsonb_array_elements(public.workshop114a_catalogue()->'services') s where s ? 'actor' or s ? 'updated_at' or s ? 'revision' or s ? 'status') then raise exception 'Private fields leaked';end if;
end $$;
reset role;
do $$begin
 if (select count(*) from workshop114a.change where service_id='setup')<>4 then raise exception 'Audit/duplicate count incorrect';end if;
 if not exists(select from workshop114a.change where service_id='setup' and before_state->>'name'='Standard setup' and after_state->>'price_pence'='4567') then raise exception 'Before/after evidence missing';end if;
end $$;
select 'PASS permissions, non-Admin denial, read-only GET semantics, exact seed, atomic explicit saves, idempotency, stale denial, validation, hide/archive, audit and public field projection' as acceptance;
