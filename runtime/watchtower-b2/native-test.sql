\set ON_ERROR_STOP on
insert into public.orders(id,reference,sales_channel,external_reference) values
 ('00000000-0000-4000-8000-000000000021','DIRECT-REF','DIRECT','LOCAL-INVOICE'),
 ('00000000-0000-4000-8000-000000000022','WEB-REF','WEBSITE','LOCAL-REF'),
 ('00000000-0000-4000-8000-000000000023','DIRECT-MARKET','DIRECT','MARKET-REF'),
 ('00000000-0000-4000-8000-000000000024','OTHER-REF','OTHER',null);
insert into marketplace116.link(order_id) values('00000000-0000-4000-8000-000000000023');
set role authenticated;
select set_config('fixture.actor','00000000-0000-4000-8000-000000000001',false);
do $$ declare d uuid:='00000000-0000-4000-8000-000000000021';w uuid:='00000000-0000-4000-8000-000000000022';m uuid:='00000000-0000-4000-8000-000000000023';o uuid:='00000000-0000-4000-8000-000000000024';begin
 assert (public.watchtower_b_test_orders('mark',d,'DIRECT-REF')->>'test')='true';
 assert (public.watchtower_b_test_orders('mark',w,'WEB-REF')->>'test')='true';
 assert (public.watchtower_b_test_orders('unmark',d,'DIRECT-REF')->>'test')='false';
 begin perform public.watchtower_b_test_orders('mark',m,'DIRECT-MARKET');raise exception 'Marketplace-linked direct accepted';exception when invalid_parameter_value then null;end;
 begin perform public.watchtower_b_test_orders('mark',o,'OTHER-REF');raise exception 'Other channel accepted';exception when invalid_parameter_value then null;end;
 assert public.marketplace116c_order_retention('preview',d)->>'deletable'='false';
end $$;
reset role;
select 'Website/Direct references accepted, Marketplace-linked and other orders rejected, deletion protection retained' as result;
