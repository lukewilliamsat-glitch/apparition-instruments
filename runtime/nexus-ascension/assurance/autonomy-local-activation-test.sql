do $test$ begin
 if has_function_privilege('anon','public.marketplace116a_activate_local(uuid,text,text,integer,integer)','execute') or has_function_privilege('authenticated','public.marketplace116a_activate_local(uuid,text,text,integer,integer)','execute') or not has_function_privilege('service_role','public.marketplace116a_activate_local(uuid,text,text,integer,integer)','execute') then raise exception 'Activation ACL';end if;
 begin perform public.marketplace116a_activate_local(public.fid(2),'fixture-seller','Order import',1,15);raise exception 'Non-admin accepted';exception when insufficient_privilege then null;end;
 begin perform public.marketplace116a_activate_local(public.fid(1),'wrong','Order import',1,15);raise exception 'Wrong seller accepted';exception when insufficient_privilege then null;end;
 begin perform public.marketplace116a_activate_local(public.fid(1),'fixture-seller','Listing stock',1,15);raise exception 'Unsupported scope accepted';exception when invalid_parameter_value then null;end;
 begin perform public.marketplace116a_activate_local(public.fid(1),'fixture-seller','Order import',9,15);raise exception 'Wrong revision accepted';exception when serialization_failure then null;end;
 insert into marketplace116a.privacy_events values(null);
 begin perform public.marketplace116a_activate_local(public.fid(1),'fixture-seller','Order import',1,15);raise exception 'Privacy pending accepted';exception when insufficient_privilege then null;end;
 delete from marketplace116a.privacy_events;
 update marketplace116.automation set failures=1 where operation='Order retrieval';
 begin perform public.marketplace116a_activate_local(public.fid(1),'fixture-seller','Order import',1,15);raise exception 'Failed read accepted';exception when insufficient_privilege then null;end;
 update marketplace116.automation set failures=0 where operation='Order retrieval';
 update marketplace116.activity set at=now() where action='seller-consent';
 begin perform public.marketplace116a_activate_local(public.fid(1),'fixture-seller','Order import',1,15);raise exception 'Pre-consent receipt accepted';exception when insufficient_privilege then null;end;
 update marketplace116.activity set at=now()-interval '1 day' where action='seller-consent';
 if (select count(*) from marketplace116a.capabilities)<>2 or exists(select from marketplace116.automation where operation in ('Order import','Financial reconciliation') and enabled) then raise exception 'Rejected request changed state';end if;
end $test$;
set role service_role;
select public.marketplace116a_activate_local('00000000-0000-0000-0000-000000000001','fixture-seller','Order import',1,15) import_receipt;
select public.marketplace116a_activate_local('00000000-0000-0000-0000-000000000001','fixture-seller','Financial reconciliation',1,30) finance_receipt;
reset role;
do $verify$ begin
 if (select count(*) from marketplace116a.capabilities)<>4 or (select count(*) from marketplace116.activity where action='autonomy-local-authorized')<>2 then raise exception 'Missing activation receipts';end if;
 if not exists(select from marketplace116a.capabilities c join marketplace116a.jobs j on j.id=public.fid(10) and j.finished_at=c.provider_verified_at where c.operation='Order import' and position(j.id::text in c.evidence)>0 and c.authorizer=public.fid(1)) then raise exception 'Real receipt not linked';end if;
 if not exists(select from marketplace116.automation where operation='Order import' and enabled and minutes=15 and revision=2 and next_due>now()) then raise exception 'Existing settings path not used';end if;
 begin perform public.marketplace116a_activate_local(public.fid(1),'fixture-seller','Order import',2,15);raise exception 'Duplicate activation accepted';exception when serialization_failure then null;end;
end $verify$;
select 'AUTONOMY local activation: verified receipt, exact scope, current Admin/seller, stale revision, privacy, failure, replay and existing settings command passed' result;
