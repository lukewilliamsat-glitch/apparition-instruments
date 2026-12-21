insert into public.admin_members values ('00000000-0000-4000-8000-000000000001');
insert into public.components select id,id,id,false from unnest(array['linked','empty','refused','stock']) as t(id);
insert into public.inventory select id,case when id='stock' then 10 else 0 end,'item' from public.components;
insert into specimen115b.specimen values ('SV-0','Example');
insert into specimen115b.association values ('linked','SV-0');
insert into public.assemblies values ('a','Assembly');
insert into public.kit_definitions values ('a','{"componentIds":{"neck":"linked"}}','[{"mappings":[{"componentId":"linked"}]}]');
insert into public.orders values (gen_random_uuid(),'TEST','[{"snapshot":{"stockRequirements":[{"componentId":"linked"}]}}]');
insert into coronation122b.rules values (gen_random_uuid(),'Pack','{"parts":[{"componentId":"linked"}]}','active');
do $$
declare j jsonb; identity_before jsonb;
begin
 assert not has_function_privilege('anon','public.command_catalogue_review(text,jsonb)','execute');
 assert has_function_privilege('authenticated','public.command_catalogue_review(text,jsonb)','execute');
 perform set_config('test.user_id','00000000-0000-4000-8000-000000000002',true);
 begin
  perform public.command_catalogue_review('empty');
  raise exception 'Non-admin accepted';
 exception when insufficient_privilege then null;end;
 perform set_config('test.user_id','00000000-0000-4000-8000-000000000001',true);
 j:=public.command_catalogue_review('linked');
 assert jsonb_array_length(j->'links')=5, j::text;
 begin
  perform public.command_catalogue_review('linked',j->'record');
  raise exception 'Linked component accepted';
 exception when serialization_failure then null;end;
 j:=public.command_catalogue_review('stock');
 begin
  perform public.command_catalogue_review('stock',j->'record');
  raise exception 'Non-zero stock accepted';
 exception when serialization_failure then null;end;
 identity_before:=public.command_catalogue_review('empty')->'record';
 update public.inventory set quantity=1 where component_id='empty';
 begin
  perform public.command_catalogue_review('empty',identity_before);
  raise exception 'Stale stock accepted';
 exception when serialization_failure then null;end;
 update public.inventory set quantity=0 where component_id='empty';
 insert into ironclad69.tracking values ('empty');
 begin
  perform public.command_catalogue_review('empty',identity_before);
  raise exception 'New reference accepted';
 exception when serialization_failure then null;end;
 delete from ironclad69.tracking where component_id='empty';
 assert public.command_catalogue_review('empty',identity_before)->>'deleted'='true';
 assert not exists(select from public.inventory where component_id='empty');
 begin
  perform public.command_catalogue_review('refused',public.command_catalogue_review('refused')->'record');
  raise exception 'Refusal ignored';
 exception when raise_exception then
  if sqlerrm<>'Component retained. Recheck dependencies.' then raise;end if;
 end;
 assert (select count(*) from public.inventory)=3;
 assert (select count(*) from public.components)=3;
end$$;
