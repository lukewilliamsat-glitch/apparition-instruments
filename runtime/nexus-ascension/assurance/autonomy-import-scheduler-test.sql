-- After the existing finance scheduler suite, prove only the newly tested import route is eligible.
insert into marketplace116.automation(operation,enabled) values('Order import',false),('Dispatch',false);
do $test$ declare j uuid; s jsonb; begin
 begin perform public.marketplace116a_admin(public.fid(99),'production','settings','{"operation":"Order import","enabled":true,"minutes":5,"revision":1}');raise exception 'Missing import capability accepted';exception when insufficient_privilege then null;end;
 insert into marketplace116a.capabilities values('Dispatch',public.fid(99));
 begin perform public.marketplace116a_admin(public.fid(99),'production','settings','{"operation":"Dispatch","enabled":true,"minutes":5,"revision":1}');raise exception 'Unsupported dispatch accepted';exception when insufficient_privilege then null;end;
 insert into marketplace116a.capabilities values('Order import',public.fid(99));
 s:=public.marketplace116a_admin(public.fid(99),'production','settings','{"operation":"Order import","enabled":true,"minutes":5,"revision":1}');
 if s->>'enabled' is distinct from 'true' then raise exception 'Import activation setting not applied';end if;
 update marketplace116.automation set next_due=now()-interval '1 second' where operation='Order import';
 j:=marketplace116a.claim_due(now());
 if j is null or not exists(select from marketplace116a.jobs where id=j and operation='Order import' and status='queued') then raise exception 'Import lease not issued';end if;
 if marketplace116a.claim_due(now()) is not null then raise exception 'Duplicate import lease';end if;
end $test$;
select 'AUTONOMY scheduler: import independent capability, exact lease and dispatch exclusion passed' result;
