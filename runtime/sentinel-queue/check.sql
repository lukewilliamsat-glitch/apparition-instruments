do $$begin if current_database()<>'horizon_ci' then raise exception 'Fixture database required';end if;end$$;

-- All tests run in a rolled back transaction against the disposable database.
begin;
do $$
declare oid uuid:=(select id from public.orders where reference='DEMO-8');
 organic uuid:=(select id from public.orders where reference='DEMO-6');
 archived uuid:=(select id from public.orders where reference='DEMO-7');
 refunded uuid:=(select id from public.orders where reference='DEMO-5');
 admin_id uuid:=(select user_id from public.admin_members limit 1);
 sid uuid:=(select run_id from marketplace116a.manual_sync_orders where order_id=oid);
 base_doc jsonb; before_sync jsonb; before_orders jsonb; before_ledger int;
 j uuid; r jsonb; seal text; src text; probe text; stamp timestamptz;
begin
 perform expect(not has_function_privilege('anon','marketplace116a.sentinel_plan(text)','EXECUTE')
   and not has_function_privilege('authenticated','marketplace116a.sentinel_refresh(uuid,text,text,uuid)','EXECUTE')
   and not has_function_privilege('service_role','marketplace116a.sentinel_discount(timestamptz,uuid)','EXECUTE'),'private functions');
 perform expect(not exists(select from marketplace116a.sentinel_discount(now(),null)),'production seal rejects synthetic record');
 raise notice 'Initial review counts by reason %',(select jsonb_object_agg(k,n) from
  (select coalesce(reason,'open') k,count(*) n from marketplace116a.sentinel_plan('fixture') group by 1) counts);
 perform expect((select count(*)=5 and count(reason)=4 and count(*) filter(where reason='confirmed organic sale')=1
  and count(*) filter(where reason='full refund reconciled')=1 and count(*) filter(where reason='archived unmatched order')=2
  from marketplace116a.sentinel_plan('fixture')),'first preview leaves the discount open');
 perform expect(not exists(select from marketplace116a.sentinel_plan('other')),'seller isolation');
 select jsonb_agg(to_jsonb(m) order by order_id) into before_sync from marketplace116a.manual_sync_orders m;
 select jsonb_agg(to_jsonb(o) order by id) into before_orders from public.orders o;
 select count(*) into before_ledger from public.order_financial_revisions;
 select f.document,encode(sha256(convert_to(jsonb_build_array(o.id,o.external_reference,'fixture'::text,f.order_basis_hash,f.document)::text,'UTF8')),'hex')
 into base_doc,seal from public.orders o join public.order_financial_records f on f.order_id=o.id where o.id=oid;
 -- Replace only the fingerprint within this test transaction. All other code, including the
 -- actual protected planner, lease, recheck, canonical save boundary and receipt checks, runs unchanged.
 select pg_get_functiondef('marketplace116a.sentinel_discount'::regproc) into src;
 execute replace(src,'f70e7a00093bf020ea3ac942b08d47f6bd44c08ab28de4dea44d6f11b0f02dff',seal);
 perform expect((select count(*)=1 from marketplace116a.sentinel_discount(now(),oid))
  and not exists(select from marketplace116a.sentinel_discount(now(),organic)), 'sealed single order');
 foreach probe in array array['basis','revision','unknown fee','another order','extra issue','gap','unmatched','promotion changed',
  'total','refund','credit','archived','test','private','bad receipt','wrong seller','expired','stale','actor','prior change'] loop
  begin
   case probe
   when 'basis' then update public.order_financial_records set order_basis_hash='changed' where order_id=oid;
   when 'revision' then update public.order_financial_records set revision=3 where order_id=oid;
   when 'unknown fee' then delete from marketplace116.financial_evidence where transaction_id='SYNTH-AD';
   when 'another order' then update public.orders set external_reference='99-00000-00008' where id=organic;
   when 'extra issue' then update marketplace116a.manual_sync_orders set outcome=jsonb_set(outcome,'{issues}',(outcome->'issues')||'["other"]') where order_id=oid;
   when 'gap' then update marketplace116a.manual_sync_runs set finance_gaps=array[now()];
   when 'unmatched' then update marketplace116a.manual_sync_orders set external_ref='other' where order_id=oid;
   when 'promotion changed' then update marketplace116a.manual_sync_orders set provider=provider||'{"discount":20}' where order_id=oid;
   when 'total' then update marketplace116a.manual_sync_orders set provider=provider||'{"buyerTotal":719}' where order_id=oid;
   when 'refund' then update public.orders set refunded_pence=1 where id=oid;
   when 'credit' then update marketplace116.financial_evidence set source=source||'{"direction":"CREDIT"}' where transaction_id='SYNTH-AD';
   when 'archived' then insert into marketplace116a.order_archive values(oid);
   when 'test' then insert into watchtower_b.test_orders values(oid);
   when 'private' then insert into marketplace116a.privacy_events(event_hash,outcome,matched_orders) values('blocked','resolved',array[oid]);
   when 'bad receipt' then delete from public.order_financial_requests where order_id=oid;
   when 'wrong seller' then update marketplace116.connection set subject='other';
   when 'expired' then update marketplace116.connection set expires_at=now();
   when 'stale' then update marketplace116a.manual_sync_runs set started_at=now()-interval '8 days';
   when 'actor' then update marketplace116a.manual_sync_runs set actor=gen_random_uuid();
   when 'prior change' then update public.order_financial_records set document=jsonb_set(document,'{actualPaidMinor}','798') where order_id=oid;
   end case;
   perform expect(not exists(select from marketplace116a.sentinel_discount(now(),null)),probe);
   raise exception 'restore' using errcode='P9801';
  exception when sqlstate 'P9801' then null;end;
 end loop;

 foreach probe in array array['missing report','provider only','wrong date','wrong ref','new warning','conflict','no receipt','new credit','lost ledger','changed debit'] loop
  begin
   case probe
   when 'missing report' then delete from marketplace116a.vanguard_promotion where ref='99-00000-00006';
   when 'provider only' then update marketplace116a.vanguard_promotion set origin='provider';
   when 'wrong date' then update marketplace116a.vanguard_promotion set order_day=order_day+1;
   when 'wrong ref' then update marketplace116a.issues set ref='other';
   when 'new warning' then update marketplace116a.manual_sync_orders set outcome=jsonb_set(outcome,'{issues}',(outcome->'issues')||'["other"]');
   when 'conflict' then update marketplace116.financial_evidence set attribution_state='conflict';
   when 'no receipt' then delete from public.order_financial_requests;
   when 'new credit' then update marketplace116a.manual_sync_evidence set evidence=evidence||'{"feeCreditMinor":79}' where tx_id='RRP-TEST';
   when 'lost ledger' then delete from marketplace116.activity where action='autonomy-refund-reconciled';
   when 'changed debit' then update marketplace116.financial_evidence set source=source||'{"amount":571}' where transaction_id='RRP-TEST';
   end case;
   perform expect(not exists(select from marketplace116a.sentinel_plan('fixture') where reason is not null
    and issue_key='manual-sync:'||case when probe in ('new credit','lost ledger','changed debit') then refunded else organic end),probe);
   raise exception 'restore' using errcode='P9801';
  exception when sqlstate 'P9801' then null;end;
 end loop;
 perform marketplace116a.sentinel_refresh(admin_id,'fixture','finance',gen_random_uuid());
 j:=start_fixture('Order retrieval');perform public.marketplace116a_job(j,'finish','OK');
 perform expect(not exists(select from marketplace116a.issues where closed_at is not null),'no unrelated trigger');
 stamp:=clock_timestamp();
 j:=start_fixture();r:=public.marketplace116a_autonomy_finance(j);perform public.marketplace116a_job(j,'finish','OK');
 raise notice 'Leased correction, receipt and queue check took %',clock_timestamp()-stamp;
 perform expect(r->>'applied'='1' and r->>'deferred'='0' and r->>'stopped'='false','leased correction');
 perform expect((select revision=3 and document=base_doc||'{"actualPaidMinor":718,"paymentBreakdownBasis":"customer_gross",
   "discount":{"kind":"included","minor":80,"percentage":""}}'::jsonb from public.order_financial_records where order_id=oid),'only authorised fields');
 perform expect((select before_document=base_doc from public.order_financial_revisions where order_id=oid and revision=3),'prior record retained');
 perform expect(not exists(select from marketplace116.activity where action='sentinel-deferred'),'no failed scan');
 perform expect((select count(*)=5 from marketplace116a.issues where closed_at is not null and resolution like 'SENTINEL / %')
   and (select count(*)=3 from marketplace116a.issues where closed_at is null),'seller, environment, kind isolated');
 perform expect((public.marketplace116a_admin(admin_id,'production','overview','{}')->>'issueCount')::int=1,'overview count');
 perform expect((select count(*)=0 from marketplace116a.manual_sync_scope('fixture','{"status":"attention"}')),'active list filter');
 perform expect(not exists(select from marketplace116a.manual_sync_scope('fixture','{}') where id=archived),'archived bulk exclusion');
 perform expect((public.marketplace116b_manual_sync(admin_id,'statuses',null,null,jsonb_build_object('ids',jsonb_build_array(organic)))->(organic::text)->>'state')='current','current status');
 j:=start_fixture();r:=public.marketplace116a_autonomy_finance(j);perform public.marketplace116a_job(j,'finish','OK');
 perform expect(r->>'applied'='0' and (select count(*)=5 from marketplace116.activity where action='sentinel-resolved')
  and (select count(*)=before_ledger+1 from public.order_financial_revisions),'no repeat writes');
 perform expect((select jsonb_agg(to_jsonb(m) order by order_id)=before_sync from marketplace116a.manual_sync_orders m)
  and (select jsonb_agg(to_jsonb(o) order by id)=before_orders from public.orders o)
  and not exists(select from quartermaster79.movement),'no order, stock or sync history mutation');

 -- A contradictory charge and an unarchive must yield one actionable row each.
 insert into marketplace116.financial_evidence values('production','fixture','NEW-AD',
  '{"id":"NEW-AD","ref":"99-00000-00006","kind":"NON_SALE_CHARGE","direction":"DEBIT","amount":55,"type":"Ad fee"}',now(),'legacy',null);
 delete from marketplace116a.order_archive where order_id=archived;
 j:=start_fixture();r:=public.marketplace116a_autonomy_finance(j);perform public.marketplace116a_job(j,'finish','OK');
 perform expect((select count(*)=2 from marketplace116a.issues where env='production' and subject='fixture'
  and closed_at is null and issue_key in ('manual-sync:'||organic,'manual-sync:'||archived)) and
  (select count(*)=2 from marketplace116a.manual_sync_scope('fixture','{"status":"attention"}')) and
  (select resolution='SENTINEL / duplicate missing reference' from marketplace116a.issues where issue_key='local:'||archived),'new evidence and active deduplication');
 delete from marketplace116.financial_evidence where transaction_id='NEW-AD';
 -- Complete the manual sync through the real protected RPC and verify a fresh
 -- warning for the same key is never hidden behind an old system resolution.
 update marketplace116a.manual_sync_runs set finished_at=null,lease_until=null where id=sid;
 r:=public.marketplace116b_manual_sync(admin_id,'take',sid,gen_random_uuid(),'{}');
 perform expect(r->>'stage'='done' and exists(select from marketplace116a.issues where env='production'
  and subject='fixture' and issue_key='manual-sync:'||organic and closed_at is not null),'completed sync refresh');
 perform public.marketplace116a_admin(admin_id,'production','issueUpsert',jsonb_build_object('rows',jsonb_build_array(
  jsonb_build_object('key','manual-sync:'||organic,'kind','local-order','ref','99-00000-00006','detail','New mapping problem'))));
 perform expect(exists(select from marketplace116a.issues where env='production' and subject='fixture' and issue_key='manual-sync:'||organic
   and closed_at is null and closed_by is null and resolution is null and detail='New mapping problem'),'fresh issue reopens');
 perform public.marketplace116a_admin(admin_id,'production','issueResolve',jsonb_build_object('key','manual-sync:'||refunded));
 perform marketplace116a.sentinel_refresh(admin_id,'fixture','sync',sid);
 perform expect(exists(select from marketplace116a.issues where issue_key='manual-sync:'||refunded and resolution='Resolved by provider recheck'
  and closed_by=admin_id),'honour newer provider resolution');
 perform expect(not exists(select from marketplace116.activity where action='sentinel-deferred'),'all refreshes completed');
end$$;
rollback;
select 'PASS SENTINEL protected correction, recheck, history, active filters, conflicting evidence, replay and manual sync' as result;
