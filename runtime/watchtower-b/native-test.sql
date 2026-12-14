\set ON_ERROR_STOP on
create temp table original_orders as select * from public.orders where reference<>'EMPTY-FIXTURE';
insert into marketplace116a.approved_test_deletions values('00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000001',clock_timestamp()+interval '1 hour','fixture-approval');
insert into coronation122b.claims values('00000000-0000-4000-8000-000000000013');
set role anon;
do $$ begin
 begin perform public.watchtower_b_test_orders('list');raise exception 'Anonymous access succeeded';exception when insufficient_privilege then null;end;
 begin perform public.watchtower_b_archive_tests('[]');raise exception 'Anonymous bulk access succeeded';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role authenticated;
select set_config('fixture.actor','00000000-0000-4000-8000-000000000002',false);
do $$ begin
 begin perform public.watchtower_b_test_orders('list');raise exception 'Nonadmin access succeeded';exception when insufficient_privilege then null;end;
end $$;
select set_config('fixture.actor','00000000-0000-4000-8000-000000000001',false);
do $$
declare p uuid:='00000000-0000-4000-8000-000000000010';r uuid:='00000000-0000-4000-8000-000000000011';
 e uuid:='00000000-0000-4000-8000-000000000012';u uuid:='00000000-0000-4000-8000-000000000014';d uuid:='00000000-0000-4000-8000-000000000013';v jsonb;
begin
 begin perform public.watchtower_b_test_orders('mark',p,'WRONG');raise exception 'Wrong reference accepted';exception when invalid_parameter_value then null;end;
 begin perform public.watchtower_b_test_orders('mark',e,'REAL-EBAY');raise exception 'eBay classified';exception when invalid_parameter_value then null;end;
 v:=public.watchtower_b_test_orders('mark',p,'TEST-PAID');assert v->>'changed'='true';
 v:=public.watchtower_b_test_orders('mark',p,'TEST-PAID');assert v->>'changed'='false';
 perform public.watchtower_b_test_orders('mark',r,'TEST-REFUND');
 begin perform public.watchtower_b_archive_tests(jsonb_build_array(jsonb_build_object('id',p,'reference','TEST-PAID'),jsonb_build_object('id',u,'reference','UNMARKED')));raise exception 'Unmarked batch accepted';exception when invalid_parameter_value then null;end;
 assert not (public.marketplace116c_order_retention('list') @> jsonb_build_array(p));
 v:=public.watchtower_b_archive_tests(jsonb_build_array(jsonb_build_object('id',p,'reference','TEST-PAID'),jsonb_build_object('id',r,'reference','TEST-REFUND')));
 assert v->>'newlyArchived'='2';
 v:=public.watchtower_b_archive_tests(jsonb_build_array(jsonb_build_object('id',p,'reference','TEST-PAID')));assert v->>'newlyArchived'='0';
 v:=public.marketplace116c_order_retention('preview',p);assert v->>'deletable'='false';
 v:=public.marketplace116c_order_retention('preview',r);assert v->>'deletable'='false';
 v:=public.marketplace116c_order_retention('preview',d);assert v->>'deletable'='false' and v->'checks'->>'provider'='true';
 perform public.watchtower_b_test_orders('unmark',r,'TEST-REFUND');
 assert not (public.watchtower_b_test_orders('list') @> jsonb_build_array(r));
 assert public.marketplace116c_order_retention('list') @> jsonb_build_array(r);
end $$;
reset role;
delete from coronation122b.claims where order_id='00000000-0000-4000-8000-000000000013';
set role authenticated;
do $$ declare d uuid:='00000000-0000-4000-8000-000000000013';v jsonb;begin
 v:=public.marketplace116c_order_retention('preview',d);assert v->>'deletable'='true';
 v:=public.marketplace116c_order_retention('delete-test',d,'EMPTY-FIXTURE',v->>'basis');assert v->>'deleted'='true';
end $$;
reset role;
do $$ begin
 assert not exists(select * from original_orders except select * from public.orders);
 assert not exists(select * from public.orders except select * from original_orders);
 assert (select count(*) from watchtower_b.test_order_audit)=3;
 assert (select count(*) from marketplace116a.order_retention_audit where action='archive')=2;
 assert (select count(*) from marketplace116a.order_retention_audit where action='delete-test')=1;
end $$;
select 'Native order classification, batch archival, protected deletion and unchanged orders passed' as result;
