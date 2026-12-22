-- Run after the HORIZON regression checks, only against the disposable database.
do $$begin
 if current_database()<>'horizon_ci' then raise exception 'Fixture database required';end if;
end$$;
update marketplace116.automation set enabled=true,failures=0 where operation='Financial reconciliation';
update public.order_financial_records set document=jsonb_set(document,'{costs,shipping}','{"minor":null,"source":"","state":"unknown"}')
 where order_id=(select id from public.orders where reference='DEMO-3');
update public.orders set status='dispatched' where reference='DEMO-3';
insert into marketplace116.financial_evidence
select 'production','fixture','LABEL-demo',jsonb_build_object('ref',external_reference,'id','LABEL-demo','type','Postage','kind','SHIPPING_LABEL','feeType','','direction','DEBIT','status','FUNDS_AVAILABLE_FOR_PAYOUT','amount',91),now(),'legacy',null from public.orders where reference='DEMO-3';
do $$
declare o uuid:=(select id from public.orders where reference='DEMO-3');
 prior jsonb; candidate jsonb; patch jsonb; variant text; j uuid; result jsonb; t timestamptz;
begin
 select document into prior from public.order_financial_records where order_id=o;
 select document into candidate from marketplace116a.autonomy_finance_document_plan(now(),o);
 perform expect(candidate=jsonb_set(prior,'{costs,shipping}','{"minor":91,"source":"Signed eBay Finances evidence · LABEL-demo","state":"confirmed"}'),'standalone debit and immutable buyer postage');
 for patch in select value from jsonb_array_elements('[{"amount":0},{"amount":-1},{"amount":"91"},{"amount":null},{"amount":1.5},{"direction":"CREDIT"},{"type":"Review"},{"status":"PENDING"},{"kind":"REFUND"},{"kind":"SALE"},{"feeType":"AD_FEE"},{"ref":"other"},{"id":"wrong"}]'::jsonb)
 loop
  begin
   update marketplace116.financial_evidence set source=source||patch where transaction_id='LABEL-demo';
   perform expect(marketplace116a.horizon_label_cost(now(),o,'fixture','synthetic-3',prior)=prior,'invalid label '||patch::text);
   raise exception 'restore' using errcode='P9801';
  exception when sqlstate 'P9801' then null;end;
 end loop;
 perform expect(marketplace116a.horizon_label_cost(now(),o,'wrong','synthetic-3',prior)=prior,'seller scope');
 perform expect(marketplace116a.horizon_label_cost(now(),o,'fixture','synthetic-3',candidate)=candidate,'no repeat write');
 foreach variant in array array['stale','future','conflict','duplicate','credit','claimed','qm actual','qm history','saved','manual zero','archive','privacy','refund','not shipped','duplicate order','test order','link changed','basis changed','currency'] loop
  begin
   case variant
   when 'stale' then update marketplace116.financial_evidence set observed_at=now()-interval '21 minutes' where transaction_id='LABEL-demo';
   when 'future' then update marketplace116.financial_evidence set observed_at=now()+interval '1 minute' where transaction_id='LABEL-demo';
   when 'conflict' then update marketplace116.financial_evidence set attribution_state='conflict' where transaction_id='LABEL-demo';
   when 'duplicate' then insert into marketplace116.financial_evidence select env,subject,'LABEL-2',source||'{"id":"LABEL-2"}'::jsonb,observed_at,attribution_state,attributed_at from marketplace116.financial_evidence where transaction_id='LABEL-demo';
   when 'credit' then insert into marketplace116.financial_evidence select env,subject,'CREDIT',source||'{"id":"CREDIT","kind":"CREDIT","type":"Review","direction":"CREDIT"}'::jsonb,observed_at,attribution_state,attributed_at from marketplace116.financial_evidence where transaction_id='LABEL-demo';
   when 'claimed' then update public.order_financial_records set document=jsonb_set(candidate,'{costs,shipping,source}','"Signed eBay Finances evidence · OTHER, LABEL-demo"') where order_id=(select id from orders where reference='DEMO-4');
   when 'qm actual' then insert into quartermaster79.postage_evidence(order_id,minor) values(o,0);
   when 'qm history' then insert into quartermaster79.historical_packaging(order_id,postage_minor) values(o,101);
   when 'saved' then update public.order_financial_records set document=candidate where order_id=o;
   when 'manual zero' then update public.order_financial_records set document=jsonb_set(prior,'{costs,shipping}','{"minor":0,"state":"confirmed","source":"recorded"}') where order_id=o;
   when 'archive' then insert into marketplace116a.order_archive values(o);
   when 'privacy' then insert into marketplace116a.privacy_events(event_hash,outcome,matched_orders) values('linked','resolved',array[o]);
   when 'refund' then update public.orders set refunded_pence=15 where id=o;
   when 'not shipped' then update public.orders set status='processing' where id=o;
   when 'duplicate order' then update public.orders set external_reference='synthetic-3' where reference='DEMO-7';
   when 'test order' then insert into watchtower_b.test_orders values(o);
   when 'link changed' then update marketplace116.link set ref='different' where order_id=o;
   when 'basis changed' then update public.order_financial_records set order_basis_hash='other' where order_id=o;
   when 'currency' then update public.orders set currency='USD' where id=o;
   end case;
   perform expect(not exists(select from marketplace116a.autonomy_finance_document_plan(now(),o) p where p.document#>>'{costs,shipping,source}' like 'Signed eBay Finances evidence%'),variant);
   raise exception 'restore' using errcode='P9801';
  exception when sqlstate 'P9801' then null;end;
 end loop;
 insert into marketplace116.financial_evidence
 select 'production','fixture','SALE-demo',jsonb_build_object('ref',external_reference,'id','SALE-demo','type','Transaction fees','kind','SALE','direction','CREDIT','amount',134,'status','FUNDS_ON_HOLD'),now(),'legacy',null from public.orders where id=o;
 insert into marketplace116.financial_evidence
 select 'production','fixture','AD-demo',jsonb_build_object('ref',external_reference,'id','AD-demo','type','Ad fee','feeType','AD_FEE','kind','NON_SALE_CHARGE','direction','DEBIT','amount',43,'status','FUNDS_AVAILABLE_FOR_PAYOUT'),now(),'verified',now() from public.orders where id=o;
 t:=clock_timestamp();
 j:=start_fixture();result:=public.marketplace116a_autonomy_finance(j);
 perform public.marketplace116a_job(j,'finish','Provider temporarily unavailable');
 raise notice 'Leased fee, ad and postage save with late receipt took %',clock_timestamp()-t;
 perform expect(clock_timestamp()-t<interval '8 seconds','leased label batch within worker deadline');
 perform expect(result->>'applied'='1' and (select status='succeeded' from marketplace116a.jobs where id=j),'single verified label write');
 perform expect((select revision=2 and document#>>'{fees,0,actualMinor}'='134' and document#>>'{fees,1,actualMinor}'='43'
   and document#>>'{costs,shipping,minor}'='91' and document#>>'{costs,shipping,source}'='Signed eBay Finances evidence · LABEL-demo'
   and document#>>'{costs,packaging,state}'='unknown' from public.order_financial_records where order_id=o),'three signed charges together');
 j:=start_fixture();result:=public.marketplace116a_autonomy_finance(j);perform public.marketplace116a_job(j,'finish','OK');
 perform expect(result->>'applied'='0' and (select count(*)=1 from public.order_financial_revisions where order_id=o),'duplicate run');
 perform expect(not exists(select from quartermaster79.movement) and not exists(select from quartermaster79.postage_evidence),'no physical writes');
end$$;
select 'PASS HORIZON single signed label, mature debit, conflicting evidence, exact leases, historical protection and replay' as result;
