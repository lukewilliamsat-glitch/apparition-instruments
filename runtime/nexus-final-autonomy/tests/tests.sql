-- Lease and journal checks with canonical saved-document validator and revision writer.
insert into public.admin_members values('00000000-0000-4000-8000-000000000001');
insert into marketplace116.connection values('production','seller',now()+interval '1 hour');
insert into marketplace116.automation(operation,enabled,minutes) values
 ('Order retrieval',true,60),('Financial retrieval',true,60),('Order import',true,5),('Financial reconciliation',true,5),
 ('Dispatch',false,5),('Listing stock',false,5);
insert into marketplace116a.capabilities select operation,user_id from marketplace116.automation cross join public.admin_members where enabled;
insert into public.orders(id,sales_channel,currency,payment_status,external_reference,items,total_pence,subtotal_pence,delivery_pence)
 select md5(i::text)::uuid,'EBAY','GBP','paid','01-20000-'||(10000+i),
 '[{"type":"component","productId":"C","quantity":2,"unitPrice":300,"lineTotal":600,"currency":"GBP","sku":"C","snapshot":{"sku":"C"}}]',700,600,100 from generate_series(1,10)i;
insert into marketplace116.link select id,'production','seller',external_reference from public.orders;
insert into marketplace116a.buyer_links select id,repeat('b',64) from public.orders;
insert into marketplace116a.order_archive values(md5('9')::uuid);
insert into watchtower_b.test_orders values(md5('10')::uuid);
create table fixture_doc(doc jsonb);
insert into fixture_doc values('{"policyVersion":"marketplace-contribution-v2","currency":"GBP","paymentBreakdownBasis":"customer_gross","actualPaidMinor":700,"postageMinor":100,
 "marketplaceTaxMinor":0,"marketplaceTaxState":"confirmed","marketplaceTaxSource":"Verified eBay Fulfillment evidence",
 "discount":{"kind":"included","minor":0,"percentage":""},
 "lines":[{"id":"line-0","productId":"C","label":"Part","quantity":2,"unitPriceMinor":300,"priceBasis":"before_discount","discountMinor":0,"unitCostMicro":null,"costState":"unknown","costSource":""}],
 "fees":[{"id":"ebay116-marketplace","category":"marketplace","state":"unknown","actualMinor":null,"amountMinor":null,"baseMinor":null,"base":"seller_gross","method":"fixed","direction":"charge","includes":[],"percentage":"","source":"","chargeReference":""}],
 "feesComplete":false,"costs":{"shipping":{"state":"unknown","minor":null,"source":""},"packaging":{"state":"unknown","minor":null,"source":""},"other":{"state":"unknown","minor":null,"source":""},"labour":{"state":"excluded"}},"tax":{"state":"unreviewed","minor":null,"source":""},"adjustments":[]}');
do $$declare o public.orders%rowtype;d jsonb;r jsonb; begin
 perform set_config('request.jwt.claim.sub',(select user_id::text from public.admin_members),true);
 select doc into d from public.fixture_doc;
 for o in select * from public.orders loop
  r:=public.command63_financial_save(o.id,0,public.command63_finance_basis(o),o.id,d);
  perform public.fixture_check(r->>'outcome'='committed','canonical initial save');
  r:=public.command63_financial_save(o.id,0,public.command63_finance_basis(o),o.id,d);
  perform public.fixture_check(r->>'idempotent'='true','idempotent canonical replay');
 end loop;
end $$;
insert into public.fixture_cost_evidence
 select id,jsonb_build_object('orderBasisHash',public.command63_finance_basis(o),'weighted','[]'::jsonb,
 'estimate',jsonb_build_array(jsonb_build_object('line_index',0,'component_id','C','quantity',2,'unit_micro',1200000,
 'coverage',case when id=md5('1')::uuid then 'full' else 'partial' end)),
 'fulfilmentIssues','[]'::jsonb) from public.orders o;
insert into marketplace116.financial_evidence(env,subject,transaction_id,source)
 select 'production','seller','sale'||i,jsonb_build_object('id','sale'||i,'ref','01-20000-'||(10000+i),'amount',65,'kind','SALE','type','Transaction fees','direction','CREDIT')
 from unnest(array[1,2,3,4,9,10])i;
insert into marketplace116.financial_evidence(env,subject,transaction_id,source,attribution_state,attributed_at)
 select 'production','seller','ad'||i,jsonb_build_object('id','ad'||i,'ref','01-20000-'||(10000+i),'amount',24,'kind','NON_SALE_CHARGE',
 'feeType','AD_FEE','type','Ad fee','status','PAYOUT','direction',case when i=6 then 'CREDIT' else 'DEBIT' end),
 case when i=5 then 'legacy' when i=7 then 'conflict' else 'verified' end,now()
 from unnest(array[1,5,6,7,8,9,10])i;
update marketplace116.financial_evidence set observed_at=now()-interval '2 hours' where transaction_id='ad8';
create function public.job(op text) returns uuid language plpgsql as $$
declare j uuid;
begin
 insert into marketplace116a.jobs(operation,status,lease_until) values(op,'queued',now()+interval '1 hour') returning id into j;
 perform public.fixture_check(public.marketplace116a_job(j,'begin')->>'operation'=op,'lease granted');return j;
end $$;
do $$
declare j uuid; r jsonb; d jsonb; rev bigint; begin
 insert into marketplace116a.privacy_events values('pending_review','{}');
 perform public.fixture_check(not exists(select from marketplace116a.autonomy_finance_document_plan(now())),'privacy hold');
 delete from marketplace116a.privacy_events;
 j:=public.job('Financial reconciliation');
 r:=public.marketplace116a_autonomy_finance(j);
 perform public.fixture_check(r->>'applied'='4' and r->>'stopped'='false','four fee saves '||r::text);
 perform public.marketplace116a_job(j,'finish','OK');
 perform public.fixture_check((select status='succeeded' from marketplace116a.jobs where id=j),'receipt-backed job');
 select document into d from public.order_financial_records where order_id=md5('1')::uuid;
 perform public.fixture_check(d#>>'{fees,0,actualMinor}'='65' and d#>>'{fees,1,actualMinor}'='24' and
  d#>>'{lines,0,costState}'='estimated' and d->>'feesComplete'='false','sale, linked advertising, landed estimate');
 perform public.fixture_check((select count(*)=1 from public.order_financial_records where jsonb_array_length(document->'fees')=2),'no unverified ads');
 perform public.fixture_check((select count(*)=9 from public.order_financial_records where document#>>'{lines,0,costState}'='unknown'),'partial pool held');
 perform public.fixture_check((select count(*)=14 from public.order_financial_revisions),'journal parity');
 j:=public.job('Financial reconciliation');
 r:=public.marketplace116a_autonomy_finance(j);
 perform public.fixture_check(r->>'applied'='0','next-job idempotence');
 perform public.marketplace116a_job(j,'finish','OK');
 perform public.fixture_check((select count(*)=14 from public.order_financial_revisions),'no duplicate financial revision');
 perform public.fixture_check(marketplace116a.autonomy_claimed('ad1') and marketplace116a.autonomy_claimed('sale1'),'source occupied');
 perform public.fixture_check(marketplace116a.autonomy_ad_document(now(),'seller','01-20001-99999',d) is null,'no replacement');
 perform public.fixture_check((select next_due=last_success+interval '5 minutes' from marketplace116.automation where operation='Financial reconciliation'),'five minute due time');
end$$;
-- Real-shaped aggregate facts only. Never use an order refund as a stock return.
insert into marketplace116.financial_evidence(env,subject,transaction_id,source)
 select 'production','seller','refund'||i,jsonb_build_object('id','refund'||i,'ref','01-20000-'||(10000+i),
 'kind','REFUND','type','Refund','status','PAYOUT','direction','DEBIT','amount',case i when 2 then 90 when 3 then 635 else 750 end,
 'autonomyRefund',jsonb_build_object('version',1,'refundId','refund'||i,'transactionId','refund'||i,'total',700,
 'at',to_char(now()-interval '1 day','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'gross',case i when 2 then 100 when 3 then 700 else 760 end,
 'credit',case i when 3 then 65 else 10 end)) from generate_series(2,4)i;
do $$declare j uuid;r jsonb;begin
 j:=public.job('Financial reconciliation');r:=public.marketplace116a_autonomy_finance(j);
 perform public.fixture_check(r->>'refunds'='2' and r->>'feeCreditMinor'='75' and r->>'review'='1','refund counts '||r::text);
 perform public.marketplace116a_job(j,'finish','OK');
 perform public.fixture_check((select count(*)=2 from public.orders o join public.order_financial_records f on f.order_id=o.id
   where o.refunded_pence>0 and f.order_basis_hash=public.command63_finance_basis(o) and f.revision=3
   and f.document#>>'{fees,1,reverses}'='ebay116-marketplace' and f.document#>>'{fees,0,actualMinor}'='65'
   and f.document#>>'{adjustments,0,minor}'=o.refunded_pence::text),'order status, financial basis, reversal');
 perform public.fixture_check((select payment_status='refunded' from public.orders where id=md5('3')::uuid),'full');
 perform public.fixture_check((select payment_status='partially_refunded' from public.orders where id=md5('2')::uuid),'partial');
 perform public.fixture_check((select refunded_pence=0 from public.orders where id=md5('4')::uuid),'excess held');
 j:=public.job('Financial reconciliation');r:=public.marketplace116a_autonomy_finance(j);
 perform public.fixture_check(r->>'applied'='0' and (select count(*)=16 from public.order_financial_revisions),'refund replay');
 perform public.marketplace116a_job(j,'finish','OK');
end $$;
-- Synthetic ticket adapter, authoritative inventory, movement postcondition and save.
-- Inject a missing movement after the real debit. All three changes must roll back.
insert into public.inventory values ('C',12,now());
insert into ironclad69.batches values(1,'C',4,4,'opening',400,null,null,current_date,'fixture one'),
 (2,'C',8,8,'opening',1600,null,null,current_date,'fixture two');
insert into ironclad69.opening_evidence values(1,400,current_date,'fixture one'),(2,1600,current_date,'fixture two');
insert into ironclad69.pool_before_change select 'C',pg_current_xact_id(),ironclad69.weighted_pool('C');
select public.fixture_check((ironclad69.weighted_pool('C')->>'unitMicro')::int=1666667,'landed weighted pool');
create function public.marketplace116b_stage_commercial(uuid,uuid,text,jsonb) returns boolean language plpgsql as $$
begin insert into marketplace116a.commercial_tickets values($2,$4,null);return true;end$$;
create function public.marketplace116c_commit_import(attempt uuid,ticket uuid) returns jsonb language plpgsql as $$
declare o public.orders%rowtype; a marketplace116a.import_attempts%rowtype; d jsonb; cost jsonb; prev int;
begin
 select * into a from marketplace116a.import_attempts where id=attempt;
 if exists(select from public.orders where external_reference=a.provider_ref) then return '{"state":"existing"}';end if;
 insert into public.orders(id,request_id,sales_channel,currency,payment_status,external_reference,items,total_pence,subtotal_pence,delivery_pence)
 select gen_random_uuid(),attempt,'EBAY','GBP','paid',a.provider_ref,items,700,600,100 from public.orders where id=md5('1')::uuid returning * into o;
 insert into marketplace116.link values(o.id,'production',a.subject,a.provider_ref);
 insert into marketplace116a.buyer_links values(o.id,repeat('b',64));
 select quantity into prev from public.inventory where component_id='C';
 perform public.apply_order_inventory(o.items);
 if a.provider_ref='ok' then
  insert into ironclad69.movements(component_id,previous,resulting,delta,kind) values('C',prev,prev-2,-2,'upstream');
 end if;
 select doc into d from public.fixture_doc;
 cost:=ironclad69.average_order_lines(o.items,pg_current_xact_id(),false)->0;
 d:=jsonb_set(d,'{lines,0}',d#>'{lines,0}'||jsonb_build_object('costState','confirmed','costSource','IRONCLAD recorded order acquisition snapshot','unitCostMicro',cost->'unit_micro'));
 perform public.command63_financial_save(o.id,0,public.command63_finance_basis(o),ticket,d);
 update marketplace116a.import_attempts set state='imported',order_id=o.id,finished_at=clock_timestamp() where id=attempt returning * into a;
 return marketplace116a.import_attempt_result(a);
end$$;
create function public.sample_import(j uuid, ref text) returns jsonb language sql as $$
 select public.marketplace116a_autonomy_import(j,'seller',now()-interval '1 hour',now(),
   jsonb_build_object('mode','new','refund',0,'dispatch','{}'::jsonb,'total',700,'keys',jsonb_build_array(repeat('b',64)),
    'order',jsonb_build_object('channel','EBAY','orderDate',((now()-interval '1 hour') at time zone 'Europe/London')::date,'externalReference',ref,
     'requestId',md5('autonomy-import:'||j::text||':'||ref)::uuid),'document','{"feesComplete":false}'::jsonb),'[]','[]')
$$;
do $$declare j uuid; x jsonb;begin
 j:=public.job('Order import');x:=public.sample_import(j,'ok');
 perform public.fixture_check(x->>'state'='imported','new import '||x::text);
 perform public.fixture_check(public.sample_import(j,'ok')=x,'same request replay');
 perform public.marketplace116a_job(j,'finish','OK');
 j:=public.job('Order import');
 perform public.fixture_check(public.sample_import(j,'ok')->>'state'='existing','cross-job replay');
 perform public.fixture_check((select quantity=10 from public.inventory),'one stock deduction');
 perform public.fixture_check((select count(*)=17 from public.order_financial_revisions),'one import finance revision');
 -- Prevent a movement in the same fixture transaction masking a missing one.
 update ironclad69.movements set created_at=now()-interval '1 hour';
 x:=public.sample_import(j,'bad');
 perform public.fixture_check(x->>'code'='integrity-hold','missing movement failed');
 perform public.fixture_check((select quantity=10 from public.inventory)
   and not exists(select from public.orders where external_reference='bad')
   and (select count(*)=17 from public.order_financial_revisions),'inventory / order / ledger rollback');
 perform public.marketplace116a_job(j,'finish','OK');
 perform public.fixture_check((select not enabled and next_due is null from marketplace116.automation where operation='Order import')
   and (select enabled from marketplace116.automation where operation='Financial reconciliation')
   and (select status='cancelled' from marketplace116a.jobs where id=j),'stop only import and reject false success');
end$$;
-- Simulate missing revision audit after a canonical save. The same subtransaction
-- must revert a payment status, document and request before disabling finance.
create function public.break_audit() returns trigger language plpgsql as $$begin return null;end$$;
create trigger bad_journal before insert on public.order_financial_revisions for each row execute function public.break_audit();
update marketplace116.financial_evidence set source=jsonb_set(jsonb_set(source,'{amount}','90'),'{autonomyRefund,gross}','100') where transaction_id='refund4';
do $$declare j uuid; x jsonb;begin
 j:=public.job('Financial reconciliation');x:=public.marketplace116a_autonomy_finance(j);
 perform public.fixture_check(x->>'stopped'='true','missing financial revision must stop');
 perform public.fixture_check((select refunded_pence=0 from public.orders where id=md5('4')::uuid)
   and (select revision=2 from public.order_financial_records where order_id=md5('4')::uuid)
   and (select count(*)=17 from public.order_financial_requests),'revert refund, request and financial edit together');
 perform public.marketplace116a_job(j,'finish','Provider or local prerequisite failed');
 perform public.fixture_check((select count(*)=2 from marketplace116.activity where action='autonomy-safety-stop'),'distinct stop receipts');
 perform public.fixture_check((select count(*)=2 from marketplace116.automation where enabled and minutes=60),'readers preserved');
 update marketplace116.automation set enabled=true where operation='Order import';
 insert into marketplace116a.privacy_events values('pending_review','{}');
 insert into marketplace116a.jobs(operation,status,lease_until) values('Order import','queued',now()+interval '1 hour') returning id into j;
 perform public.fixture_check(public.marketplace116a_job(j,'begin') is null and
  (select count(*)=0 from marketplace116a.jobs where status='running'),'privacy trip');
 delete from marketplace116a.privacy_events;
 update marketplace116.automation set enabled=true where operation='Order import';
 j:=public.job('Order import');update marketplace116a.jobs set lease_until=now()-interval '1 second' where id=j;
 perform marketplace116a.claim_due(now());
 perform public.fixture_check((select not enabled and next_due is null from marketplace116.automation where operation='Order import'),'expired lease stops');
 update marketplace116.automation set enabled=true where operation='Financial reconciliation';
 j:=public.job('Financial reconciliation');perform public.marketplace116a_job(j,'finish','OK');
 perform public.fixture_check((select not enabled from marketplace116.automation where operation='Financial reconciliation'),'phantom success blocked');
 j:=public.job('Financial retrieval');perform public.marketplace116a_job(j,'finish','OK');
 perform public.fixture_check((select enabled and next_due=last_success+interval '1 hour' from marketplace116.automation where operation='Financial retrieval'),'reader success unchanged');
 perform public.fixture_check((select count(*)=2 from marketplace116.automation where enabled),'no outbound changes');
end$$;
select 'pass' as journal_and_safety_checks;
