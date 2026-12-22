-- Disposable tests. No calls to a provider or production database.
do $$begin
 if current_database()<>'horizon_ci' then raise exception 'Fixture database required';end if;
end$$;
create function public.expect(ok boolean,why text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'Failed assertion %',why;end if;end$$;
analyze marketplace116a.privacy_events;
do $$
declare a text:=repeat('a',64);b text:=repeat('b',64);c text:=repeat('c',64);k text[];
 o uuid:=(select id from orders where reference='DEMO-1'); t timestamptz;
begin
 perform expect(marketplace116a.privacy_scope_ready() and marketplace116a.privacy_order_clear(o),'valid pending queue');
 perform expect(not marketplace116a.privacy_keys_clear(null) and not marketplace116a.privacy_keys_clear(array[a])
   and not marketplace116a.privacy_keys_clear(array[a,a]) and marketplace116a.privacy_keys_clear(array[a,b]),'caller key validation');
 insert into marketplace116a.privacy_events values('bad',array[a,b,c],'{}','pending_review',gen_random_uuid(),'1.0');
 perform expect(not marketplace116a.privacy_keys_clear(array[a,b]),'blocked identity');
 for k in select x from (values(null::text[]),('{}'::text[]),(array[a,b]),(array[a,b,b]),(array[a,b,null]),(array[a,b,upper(c)]),(array[a,b,substr(c,2)]),(array[a,b,c,a])) v(x)
 loop
  update marketplace116a.privacy_events set identity_keys=k where event_hash='bad';
  perform expect(not marketplace116a.privacy_scope_ready(),'bad key shape');
 end loop;
 update marketplace116a.privacy_events set identity_keys=array[a,b,c],outcome=null where event_hash='bad';
 perform expect(not marketplace116a.privacy_scope_ready(),'missing outcome');
 update marketplace116a.privacy_events set outcome='pending_review',schema_version=null where event_hash='bad';
 perform expect(not marketplace116a.privacy_scope_ready(),'missing schema');
 update marketplace116a.privacy_events set schema_version='2.0' where event_hash='bad';
 perform expect(not marketplace116a.privacy_scope_ready(),'wrong schema');
 update marketplace116a.privacy_events set schema_version='1.0',identity_secret=null where event_hash='bad';
 perform expect(not marketplace116a.privacy_scope_ready(),'missing secret');
 perform expect(not exists(select from marketplace116a.autonomy_finance_document_plan(now())),'global hold');
 update marketplace116a.privacy_events set outcome='resolved',matched_orders=array[o] where event_hash='bad';
 perform expect(marketplace116a.privacy_scope_ready() and not marketplace116a.privacy_order_clear(o)
  and not marketplace116a.privacy_keys_clear(array[a,b]),'resolved still blocks per-order and identity overlap');
 perform expect(not exists(select from marketplace116a.autonomy_finance_document_plan(now(),o)),'targeted hold');
 delete from marketplace116a.privacy_events where event_hash='bad';
 perform expect(marketplace116a.privacy_scope_ready() and marketplace116a.privacy_order_clear(o),'hold removed');
 t:=clock_timestamp();
 for i in 1..50 loop
  perform expect(marketplace116a.privacy_scope_ready() and marketplace116a.privacy_order_clear(o),'repeat readiness');
 end loop;
 raise notice '50 readiness and order checks across 26000 privacy events took %',clock_timestamp()-t;
 perform expect(clock_timestamp()-t<interval '3 seconds','privacy budget');
end$$;
create function public.start_fixture(op text default 'Financial reconciliation') returns uuid language plpgsql as $$
declare j uuid:=gen_random_uuid();
begin
 insert into marketplace116a.jobs(id,operation,status,lease_until) values(j,op,'queued',clock_timestamp()+interval '5 minutes');
 perform expect(public.marketplace116a_job(j,'begin')->>'operation'=op,'leased start');
 return j;
end$$;
do $$
declare j uuid; t timestamptz; r jsonb; first_doc jsonb; unavailable text:='Provider temporarily unavailable'; variant text;
 target uuid:=(select id from orders where reference='DEMO-1');
begin
 -- A missing, stale, conflicting or duplicate ad never becomes a signed ad.
 update marketplace116.financial_evidence set observed_at=now()-interval '30 minutes' where transaction_id='AD-DEMO-1';
 perform expect((select jsonb_array_length(document->'fees')=1 from marketplace116a.autonomy_finance_document_plan(now(),target)),'stale debit');
 update marketplace116.financial_evidence set observed_at=now(),attribution_state='conflict' where transaction_id='AD-DEMO-1';
 perform expect(not exists(select from marketplace116a.autonomy_finance_document_plan(now(),target)),'conflict');
 update marketplace116.financial_evidence set attribution_state='verified' where transaction_id='AD-DEMO-1';
 insert into marketplace116.financial_evidence select env,subject,'AD-extra',source||'{"id":"AD-extra"}'::jsonb,observed_at,attribution_state,attributed_at from marketplace116.financial_evidence where transaction_id='AD-DEMO-1';
 perform expect((select jsonb_array_length(document->'fees')=1 from marketplace116a.autonomy_finance_document_plan(now(),target)),'multiple debits');
 update marketplace116.financial_evidence set source=source||'{"direction":"CREDIT"}'::jsonb where transaction_id='AD-extra';
 perform expect(not exists(select from marketplace116a.autonomy_finance_document_plan(now(),target)),'ad credit');
 delete from marketplace116.financial_evidence where transaction_id='AD-extra';
 t:=clock_timestamp(); j:=start_fixture();
 r:=public.marketplace116a_autonomy_finance(j);
 raise notice '100 orders, 26000 notices, leased batch and two revalidations took %',clock_timestamp()-t;
 perform expect(clock_timestamp()-t<interval '8 seconds','worker budget');
 perform expect(r->>'applied'='2' and r->>'deferred'='0' and r->>'stopped'='false','complete batch');
 select document into first_doc from public.order_financial_records where order_id=target;
 perform expect(first_doc#>>'{fees,0,actualMinor}'='134' and first_doc#>>'{fees,1,actualMinor}'='43'
  and first_doc#>>'{fees,1,chargeReference}'='ebay116:advertising:AD-DEMO-1' and first_doc#>>'{fees,1,state}'='confirmed'
  and first_doc#>>'{costs,packaging,minor}'='10' and first_doc#>>'{costs,packaging,state}'='estimated'
  and first_doc#>>'{costs,shipping,minor}'='91' and first_doc#>>'{lines,0,costState}'='unknown','signed debit, preserved provenance');
 perform expect((select jsonb_array_length(document->'fees')=1 and document->>'feesComplete'='false' and document#>>'{costs,packaging,state}'='unknown'
  from public.order_financial_records join orders on id=order_id where reference='DEMO-2'),'no zero from absent ad or packaging');
 -- Each subtransaction probes the same receipt then rolls back its alterations.
 foreach variant in array array['no receipt','duplicate','deferred','stopped','refund','different job','wrong actor','bad request','missing revision',
       'superseded','bad basis','lost authority','expired consent','rate limit','disabled','lease','integrity','unconfirmed privacy','matched identity'] loop
  begin
   case variant
   when 'no receipt' then delete from marketplace116.activity;
   when 'duplicate' then insert into marketplace116.activity select * from marketplace116.activity;
   when 'deferred' then update marketplace116.activity set data=data||'{"deferred":1}'::jsonb;
   when 'stopped' then update marketplace116.activity set data=data||'{"stopped":true}'::jsonb;
   when 'refund' then update marketplace116.activity set data=data||'{"refunds":1}'::jsonb;
   when 'different job' then update marketplace116.activity set data=data||jsonb_build_object('job',gen_random_uuid());
   when 'wrong actor' then update marketplace116.activity set actor=gen_random_uuid();
   when 'bad request' then update public.order_financial_requests set result=result||'{"outcome":"rejected"}'::jsonb where order_id=target;
   when 'missing revision' then delete from public.order_financial_revisions where order_id=target;
   when 'superseded' then update public.order_financial_records set revision=revision+1 where order_id=target;
   when 'bad basis' then update public.order_financial_records set order_basis_hash='other' where order_id=target;
   when 'lost authority' then delete from public.admin_members;
   when 'expired consent' then update marketplace116.connection set expires_at=now();
   when 'disabled' then update marketplace116.automation set enabled=false;
   when 'lease' then update marketplace116a.jobs set lease_until=now();
   when 'unconfirmed privacy' then insert into marketplace116a.privacy_events(event_hash) values('missing');
   when 'matched identity' then insert into marketplace116a.privacy_events(event_hash,outcome,matched_orders) values('matched','resolved',array[target]);
   else null;
   end case;
   perform public.marketplace116a_job(j,'finish',case variant when 'rate limit' then 'Provider rate limited' when 'integrity' then 'Provider or local prerequisite failed' else unavailable end);
   perform expect((select status=case when variant in ('disabled','lease','integrity') then 'cancelled' else 'retry' end from marketplace116a.jobs where id=j),variant);
   perform expect(not exists(select from marketplace116.activity where action='autonomy-finance-acknowledged'),variant||' audit');
   raise exception 'restore fixture' using errcode='P9801';
  exception when sqlstate 'P9801' then null;end;
 end loop;
 update marketplace116.automation set failures=2 where operation='Financial reconciliation';
 perform public.marketplace116a_job(j,'finish',unavailable);
 perform expect((select status='succeeded' and code='OK' from marketplace116a.jobs where id=j),'verified late result');
 perform expect((select enabled and failures=0 and last_error is null and last_success is not null and minutes=5 and next_due>now() from marketplace116.automation where operation='Financial reconciliation'),'schedule retained');
 perform expect(public.marketplace116a_job(j,'finish',unavailable) is null,'duplicate finish');
 perform expect((select count(*)=1 from marketplace116.activity where action='autonomy-finance-acknowledged' and data->>'verified'='2'),'audit once');
 j:=start_fixture();
 r:=public.marketplace116a_autonomy_finance(j);
 perform expect(r->>'applied'='0' and (select count(*)=2 from public.order_financial_revisions),'second pass no double saves');
 perform public.marketplace116a_job(j,'finish',unavailable);
 perform expect((select status='succeeded' from marketplace116a.jobs where id=j),'committed no-op');
 j:=start_fixture();perform public.marketplace116a_autonomy_finance(j);perform public.marketplace116a_job(j,'finish','OK');
 perform expect((select status='succeeded' from marketplace116a.jobs where id=j),'normal OK');
 j:=start_fixture('Order retrieval');perform public.marketplace116a_job(j,'finish',unavailable);
 perform expect((select status='retry' from marketplace116a.jobs where id=j),'other operations unchanged');
 for i in 1..3 loop
  j:=start_fixture();perform public.marketplace116a_job(j,'finish',unavailable);
  perform expect((select status=case when i=3 then 'cancelled' else 'retry' end from marketplace116a.jobs where id=j),'genuine failure '||i);
 end loop;
 perform expect((select not enabled and last_error like '%repeated-failure' from marketplace116.automation where operation='Financial reconciliation'),'real stop retained');
 perform expect((select count(*)=2 from public.order_financial_revisions),'unexpected revision');
end$$;
select 'PASS HORIZON privacy, signed fees, packaging, late responses, replay and safety stops' as result;
