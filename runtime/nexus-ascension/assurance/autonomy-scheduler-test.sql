do $test$ declare j uuid; retry_job uuid; settings jsonb; begin
 begin
 perform public.marketplace116a_admin(public.fid(99),'production','settings','{"operation":"Financial reconciliation","enabled":true,"minutes":5,"revision":1}');
 raise exception 'Missing capability accepted';
 exception when insufficient_privilege then null;end;
 insert into marketplace116a.capabilities values('Listing stock',public.fid(99));
 begin
 perform public.marketplace116a_admin(public.fid(99),'production','settings','{"operation":"Listing stock","enabled":true,"minutes":5,"revision":1}');
 raise exception 'Unsupported operation accepted';
 exception when insufficient_privilege then null;end;
 insert into marketplace116a.capabilities values('Financial reconciliation',public.fid(99));
 settings:=public.marketplace116a_admin(public.fid(99),'production','settings','{"operation":"Financial reconciliation","enabled":true,"minutes":5,"revision":1}');
 if settings->>'enabled'<>'true' or settings->>'revision'<>'2' then raise exception 'Scoped setting not saved';end if;
 if marketplace116a.claim_due(now()) is not null then raise exception 'Future job claimed';end if;
 update marketplace116.automation set next_due=now()-interval '1 second' where operation='Financial reconciliation';
 j:=marketplace116a.claim_due(now());
 if j is null or not exists(select from marketplace116a.jobs where id=j and operation='Financial reconciliation' and status='queued' and lease_until=now()+interval '3 minutes') then raise exception 'Reconciliation lease not created';end if;
 if marketplace116a.claim_due(now()) is not null then raise exception 'Duplicate job lease';end if;
 update marketplace116a.jobs set lease_until=now()-interval '1 second' where id=j;
 retry_job:=marketplace116a.claim_due(now());
 if retry_job is not null or not exists(select from marketplace116a.jobs where id=j and status='retry' and code='Lease expired') then raise exception 'Expired lease not deferred: %, %',retry_job,(select status from marketplace116a.jobs where id=j);end if;
 delete from marketplace116a.capabilities where operation='Financial reconciliation';
 update marketplace116.automation set next_due=now()-interval '1 second' where operation='Financial reconciliation';
 if marketplace116a.claim_due(now()) is not null then raise exception 'Revoked authority accepted';end if;
end $test$;
select 'AUTONOMY scheduler: exact supported operation, independent capability, revision, due time, single lease, expiry and revoked authority passed' as result;
