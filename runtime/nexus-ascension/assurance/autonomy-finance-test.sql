do $test$ begin
 if (select array_agg(order_id order by order_id) from marketplace116a.autonomy_fee_plan(now())) is distinct from array[public.fid(1),public.fid(12)] then raise exception 'Unexpected candidates';end if;
 if has_function_privilege('anon','public.marketplace116a_autonomy_finance(uuid)','execute') or has_function_privilege('authenticated','public.marketplace116a_autonomy_finance(uuid)','execute') or not has_function_privilege('service_role','public.marketplace116a_autonomy_finance(uuid)','execute') then raise exception 'RPC ACL';end if;
 begin perform public.marketplace116a_autonomy_finance(public.fid(101));raise exception 'Expired lease accepted';exception when insufficient_privilege then null;end;
 begin perform public.marketplace116a_autonomy_finance(public.fid(102));raise exception 'Wrong operation accepted';exception when insufficient_privilege then null;end;
 update marketplace116.automation set enabled=false where operation='Financial reconciliation';
 begin perform public.marketplace116a_autonomy_finance(public.fid(100));raise exception 'Disabled job accepted';exception when insufficient_privilege then null;end;
 update marketplace116.automation set enabled=true where operation='Financial reconciliation';
 insert into marketplace116a.privacy_events values(null,array[]::uuid[]);
 begin perform public.marketplace116a_autonomy_finance(public.fid(100));raise exception 'Pending privacy accepted';exception when insufficient_privilege then null;end;
 delete from marketplace116a.privacy_events;
end $test$;
set role service_role;
select public.marketplace116a_autonomy_finance('00000000-0000-0000-0000-000000000100') as first_run;
select public.marketplace116a_autonomy_finance('00000000-0000-0000-0000-000000000100') as replay;
reset role;
do $verify$ begin
 if (select count(*) from public.fixture_saves)<>2 or (select count(*) from public.order_financial_records where revision=2)<>2 then raise exception 'Unexpected mutation or replay';end if;
 if (select document#>>'{fees,0,actualMinor}' from public.order_financial_records where order_id=public.fid(1))<>'89' or (select document#>>'{fees,0,actualMinor}' from public.order_financial_records where order_id=public.fid(12))<>'0' then raise exception 'Missing verified fee or zero not retained';end if;
 if (select document#>>'{fees,0,actualMinor}' from public.order_financial_records where order_id=public.fid(2))<>'99' then raise exception 'Recorded fee overwritten';end if;
 if exists(select from marketplace116a.autonomy_fee_plan(now())) then raise exception 'Already populated fee selected';end if;
 if (select data->>'applied' from marketplace116.activity order by data->>'applied' desc limit 1)<>'2' then raise exception 'Missing receipt';end if;
end $verify$;
select 'AUTONOMY: exact missing-fee selection, known value preservation, zero, seller/identity/conflict exclusion, lease, privacy, ACL and replay passed' as result;
