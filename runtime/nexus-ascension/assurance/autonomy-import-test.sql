do $test$ begin
 if has_function_privilege('anon','public.marketplace116a_autonomy_import(uuid,text,timestamptz,timestamptz,jsonb,jsonb,jsonb)','execute') or has_function_privilege('authenticated','public.marketplace116a_autonomy_import(uuid,text,timestamptz,timestamptz,jsonb,jsonb,jsonb)','execute') or not has_function_privilege('service_role','public.marketplace116a_autonomy_import(uuid,text,timestamptz,timestamptz,jsonb,jsonb,jsonb)','execute') then raise exception 'Import ACL';end if;
 begin perform public.fixture_import(public.fid(12),'WRONG');raise exception 'Wrong lease accepted';exception when insufficient_privilege then null;end;
 begin perform public.fixture_import(public.fid(13),'EXPIRED');raise exception 'Expired lease accepted';exception when insufficient_privilege then null;end;
 begin perform public.fixture_import(public.fid(10),'SELLER','wrong');raise exception 'Wrong seller accepted';exception when insufficient_privilege then null;end;
 begin perform public.fixture_import(public.fid(10),'MAP','fixture-seller','[]');raise exception 'Changed mapping accepted';exception when serialization_failure then null;end;
 insert into marketplace116a.privacy_events values(null);
 begin perform public.fixture_import(public.fid(10),'PRIVACY');raise exception 'Pending privacy accepted';exception when insufficient_privilege then null;end;
 delete from marketplace116a.privacy_events;
 begin perform public.marketplace116a_autonomy_import(public.fid(10),'fixture-seller',now()-interval '8 days',now(),public.fixture_proof(public.fid(10),'OLD'),'[{"listing":"123456","sku":"SKU","target":"COMP"}]','[]');raise exception 'Old order accepted';exception when invalid_parameter_value then null;end;
 begin perform public.fixture_import(public.fid(10),'FAIL');exception when raise_exception then null;end;
 if exists(select from public.fixture_attempts) or exists(select from public.fixture_tickets) or exists(select from public.fixture_orders) then raise exception 'Failed import not rolled back';end if;
end $test$;
select public.fixture_import(public.fid(10),'SALE-1') first_receipt;
select public.fixture_import(public.fid(10),'SALE-1') exact_replay;
select public.fixture_import(public.fid(11),'SALE-1') cross_job_replay;
do $verify$ begin
 if (select count(*) from public.fixture_orders)<>1 or (select sum(stock_deductions) from public.fixture_orders)<>1 or (select sum(finance_saves) from public.fixture_orders)<>1 or (select count(*) from marketplace116.activity)<>2 or exists(select from public.fixture_tickets) then raise exception 'Duplicate or incomplete import';end if;
 if (select count(*) from public.fixture_attempts where state='imported')<>1 or (select count(*) from public.fixture_attempts where state='existing')<>1 then raise exception 'Incorrect receipts';end if;
end $verify$;
select 'AUTONOMY import lease, seller, mapping drift, privacy, stale order, failure rollback and replay passed' result;
