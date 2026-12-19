create function public.attempt(rows jsonb) returns jsonb language sql as $$
 select public.marketplace116a_fulfilment_watch('00000000-0000-4000-8000-000000000001','seller',now(),rows)
$$;
create trigger nexus_wake_stock after insert on marketplace116.activity for each row execute function marketplace116a.wake_stock_after_import();
do $$
declare
 test text; original jsonb:=sample(); res jsonb; before_row jsonb; v text;
 sig regprocedure:='public.marketplace116a_fulfilment_watch(uuid,text,timestamptz,jsonb)'::regprocedure;
begin
 assert not has_function_privilege('anon',sig,'EXECUTE');
 assert not has_function_privilege('authenticated',sig,'EXECUTE');
 assert has_function_privilege('service_role',sig,'EXECUTE');
 foreach test in array array[
  'update marketplace116a.jobs set status=''queued''','update marketplace116a.jobs set lease_until=now()',
  'update marketplace116a.jobs set operation=''Dispatch''','update marketplace116.automation set enabled=false',
  'update marketplace116a.jobs set started_at=null','delete from public.admin_members','delete from marketplace116a.capabilities',
  'update marketplace116.connection set subject=''wrong''','update marketplace116.connection set expires_at=now()',
  'set local fixture.privacy=''off''','update marketplace116.automation set failures=1'
 ] loop
  begin execute test;perform public.attempt(original);raise exception 'Accepted %',test;
  exception when insufficient_privilege then null;end;
 end loop;
 begin perform public.attempt(original||original);raise exception 'Duplicate accepted';
 exception when raise_exception then assert sqlerrm='Duplicate or excessive observations';end;
 foreach test in array array[
  'update public.orders set refunded_pence=1','update public.orders set total_pence=1100',
  'update public.orders set delivery_pence=0','update public.orders set sales_channel=''WEBSITE''',
  'update public.orders set status=''cancelled''','update public.orders set fulfillment_applied_at=null',
  'update public.orders set payment_status=''unpaid''','update public.orders set currency=''USD''',
  'update public.orders set dispatch_details=''{"tracking":"test"}''','update public.orders set order_date=order_date-1',
  'update public.orders set items=jsonb_set(items,''{0,quantity}'',''2'')',
  'insert into quartermaster79.packing select id from public.orders',
  'insert into marketplace116a.manual_sync_orders select id,null from public.orders',
  'insert into watchtower_b.test_orders select id from public.orders',
  'insert into marketplace116a.order_archive select id from public.orders',
  'insert into marketplace116.notification select id from public.orders',
  'delete from marketplace116a.buyer_links','delete from ironclad69.order_average_cost',
  'update public.order_financial_records set order_basis_hash=''stale''','delete from marketplace116.link',
  'update marketplace116a.import_attempts set stock=''recorded''','delete from marketplace116a.import_attempts'
 ] loop
  begin
   execute test;res:=public.attempt(original);
   assert res='{"checked":1,"held":1,"updated":0}'::jsonb,test;
   assert not exists(select from marketplace116.observed_dispatch),test;
   assert (select count(*)=1 from marketplace116a.issues where closed_at is null),test;
   raise sqlstate 'ZX012';
  exception when sqlstate 'ZX012' then null;end;
 end loop;
 foreach v in array array['qty','base','total','listing','sku','variationId','id'] loop
  begin
   assert public.attempt(original#-array['0','proof','lines','0',v])->>'held'='1',v;
   raise sqlstate 'ZX012';
  exception when sqlstate 'ZX012' then null;end;
 end loop;
 foreach v in array array['ref','created','total','postage','lines','payment','fulfilment','cancel','refunds'] loop
  begin
   assert public.attempt(original#-array['0','proof',v])->>'held'='1',v;
   raise sqlstate 'ZX012';
  exception when sqlstate 'ZX012' then null;end;
 end loop;
 assert public.attempt('[{"ref":"00-00000-00002","reason":"missing"}]')->>'held'='1';
 assert not exists(select from public.orders where status<>'pending');
 assert (select count(*)=1 from marketplace116a.import_attempts);
 insert into marketplace116a.jobs select '00000000-0000-4000-8000-000000000002',operation,status,started_at,lease_until,due_at,finished_at,code from marketplace116a.jobs;
 -- Use a new job, never rewrite the previous receipt.
 select to_jsonb(o)-array['status','updated_at','status_history'] into before_row from public.orders o;
 insert into marketplace116a.issues(env,subject,issue_key,ref,kind,seen_at) values('production','seller','fulfilment:00-00000-00001','00-00000-00001','fulfilment',now()-interval '1 minute');
 res:=public.marketplace116a_fulfilment_watch('00000000-0000-4000-8000-000000000002','seller',now(),original);
 assert res='{"checked":1,"held":0,"updated":1}'::jsonb;
 assert (select status='dispatched' and jsonb_array_length(status_history)=1 and to_jsonb(o)-array['status','updated_at','status_history']=before_row from public.orders o);
 assert (select count(*)=1 from marketplace116.observed_dispatch where fulfilled);
 assert (select count(*)=1 from marketplace116a.issues where closed_at is null and ref='00-00000-00002');
 assert (select count(*)=1 from marketplace116a.issues where closed_at is not null and ref='00-00000-00001');
 assert not exists(select from marketplace116.notification);
 assert not exists(select from marketplace116a.provider_intent);
 assert (select count(*)=1 from marketplace116a.import_attempts);
 begin perform public.marketplace116a_fulfilment_watch('00000000-0000-4000-8000-000000000002','seller',now(),original);raise exception 'Replay accepted';
 exception when raise_exception then assert sqlerrm='Observation already consumed';end;
end$$;

do $$
declare k uuid:=gen_random_uuid();test text; due timestamptz;
begin
 select next_due into due from marketplace116.automation where operation='Listing stock';
 insert into marketplace116a.jobs values(k,'Listing stock','retry',now()-interval '40 seconds',now(),now()-interval '45 seconds',now()-interval '20 seconds','Provider or local prerequisite failed');
 insert into marketplace116.activity(at,env,action,data) values(now()-interval '30 seconds','production','nexus-outbound',
  '{"operation":"Listing stock","examined":3,"confirmed":0,"aligned":2,"held":1,"reasons":{"unimported":1}}'::jsonb||jsonb_build_object('job',k));
 foreach test in array array[
  'update marketplace116a.jobs set status=''running''','update marketplace116a.jobs set status=''queued''',
  'update marketplace116.automation set enabled=false','update marketplace116.automation set last_error=''other''',
  'update marketplace116.activity set data=data-''job''','update marketplace116.activity set data=jsonb_set(data,''{aligned}'',''1'')',
  'update marketplace116.activity set data=jsonb_set(data,''{aligned}'',''"bad"'')',
  'update marketplace116.activity set data=jsonb_set(data,''{reasons}'',''{"unimported":1,"transport":1}'')',
  'insert into marketplace116a.provider_intent(operation) values(''Listing stock'')'
 ] loop
  begin execute test;
   insert into marketplace116.activity(env,action,data) values('production','manual-commercial-order-import','{}');
   assert (select next_due=due from marketplace116.automation where operation='Listing stock'),test;
   raise sqlstate 'ZX012';
  exception when sqlstate 'ZX012' then null;end;
 end loop;
 insert into marketplace116.activity(env,action,data) values('production','autonomy-order-import','{"state":"existing"}');
 assert (select next_due=due from marketplace116.automation where operation='Listing stock');
 insert into marketplace116.activity(env,action,data) values('production','autonomy-order-import','{"state":"imported"}');
 assert (select next_due<=clock_timestamp() and failures=4 from marketplace116.automation where operation='Listing stock');
end$$;
