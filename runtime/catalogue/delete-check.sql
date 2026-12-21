-- Only run in the disposable database.
insert into public.components(id,sku,name,active) select k,k,k,false from unnest(array['tracked','untracked','protected','model']) as u(k);
insert into public.inventory(component_id,quantity,stock_unit) select id,0,'item' from public.components where id in ('tracked','untracked','protected','model');
insert into ironclad69.tracking values ('tracked'),('protected'),('refused');
insert into ironclad69.batches(component_id,id,origin,remaining) select component_id,gen_random_uuid(),'opening',0 from ironclad69.tracking;
insert into ironclad69.requests values(gen_random_uuid(),'adjust');
insert into ironclad69.movements(component_id,id,kind,delta,source)
 select 'tracked',gen_random_uuid(),'adjustment',-100,id from ironclad69.requests;
insert into ironclad69.movements(component_id,id,kind,delta) values ('tracked',gen_random_uuid(),'opening',100);
insert into specimen115b.association(component_id,specimen_id) values ('model','SV-0'),('refused','SV-0');
do $$
declare j jsonb; prior_record jsonb; k text;
begin
 assert not has_table_privilege('authenticated','ironclad69.catalogue_deletion_log','select');
 assert not has_table_privilege('anon','ironclad69.catalogue_deletion_log','select');
 assert not has_function_privilege('anon','public.command_catalogue_review(text,jsonb)','execute');
 perform set_config('test.user_id','00000000-0000-4000-8000-000000000002',true);
 begin
  perform public.command_catalogue_review('untracked');
  raise exception 'Non-admin accepted';
 exception when insufficient_privilege then null; end;
 perform set_config('test.user_id','00000000-0000-4000-8000-000000000001',true);
 j:=public.command_catalogue_review('tracked');
 assert jsonb_array_length(j->'links')=4 and j->'blockers'='[]'::jsonb and (j->'cleanup'->>'tracked')::boolean;
 assert not exists(select from ironclad69.catalogue_deletion_log);
 assert (select count(*) from ironclad69.movements where component_id='tracked')=2;
 prior_record:=j->'record';
 update public.inventory set quantity=1 where component_id='tracked';
 begin
  perform public.command_catalogue_review('tracked',prior_record);
  raise exception 'Stale count accepted';
 exception when serialization_failure then null;end;
 update public.inventory set quantity=0 where component_id='tracked';
 j:=public.command_catalogue_review('tracked',public.command_catalogue_review('tracked')->'record');
 assert j->>'deleted'='true' and j->>'componentId'='tracked';
 assert not exists(select from public.inventory where component_id='tracked');
 assert not exists(select from ironclad69.tracking where component_id='tracked');
 assert not exists(select from ironclad69.batches where component_id='tracked');
 assert not exists(select from ironclad69.movements where component_id='tracked');
 assert exists(select from ironclad69.catalogue_deletion_log where component_id='tracked'
  and jsonb_array_length(stock_history->'movements')=2 and jsonb_array_length(stock_history->'batches')=1);
 j:=public.command_catalogue_review('model');
 assert j->'cleanup'->>'specimen'='SV-0' and jsonb_array_length(j->'blockers')=0;
 update specimen115b.association set revision=2 where component_id='model';
 begin
  perform public.command_catalogue_review('model',j->'record');
  raise exception 'Stale model accepted';
 exception when serialization_failure then null;end;
 assert public.command_catalogue_review('model',public.command_catalogue_review('model')->'record')->>'deleted'='true';
 assert exists(select from specimen115b.specimen where id='SV-0');
 assert exists(select from specimen115b.audit where component_id='model');
 assert exists(select from specimen115b.association where component_id='linked');
 assert public.command_catalogue_review('untracked',public.command_catalogue_review('untracked')->'record')->>'deleted'='true';
 update ironclad69.batches set cost_minor=10 where component_id='protected';
 foreach k in array array['stock','protected','linked'] loop
  begin
   perform public.command_catalogue_review(k,public.command_catalogue_review(k)->'record');
   raise exception 'Protected component accepted %',k;
  exception when serialization_failure then null;end;
 end loop;
 update ironclad69.batches set cost_minor=null,origin='receipt' where component_id='protected';
 assert jsonb_array_length(public.command_catalogue_review('protected')->'blockers')>0;
 update ironclad69.batches set origin='opening' where component_id='protected';
 insert into artificer120.sessions select id from ironclad69.batches where component_id='protected';
 assert jsonb_array_length(public.command_catalogue_review('protected')->'blockers')>0;
 begin
  perform public.command_catalogue_review('refused',public.command_catalogue_review('refused')->'record');
  raise exception 'Upstream refusal ignored';
 exception when raise_exception then
  if sqlerrm<>'Component retained. Recheck dependencies.' then raise;end if;
 end;
 assert exists(select from ironclad69.tracking where component_id='refused');
 assert exists(select from ironclad69.batches where component_id='refused');
 assert exists(select from specimen115b.association where component_id='refused');
 assert not exists(select from specimen115b.audit where component_id='refused');
 assert (select count(*) from ironclad69.catalogue_deletion_log)=3;
end$$;
