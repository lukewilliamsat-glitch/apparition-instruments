set check_function_bodies=on;
insert into marketplace116.connection values('production','fixture',now()+interval '30 days');
insert into marketplace116.automation values('Order retrieval',true);
insert into marketplace116a.jobs values('00000000-0000-4000-8000-000000000099','Order retrieval','running',now()+interval '10 minutes');
insert into public.orders select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'FIXTURE-'||i,'12-34567-'||lpad(i::text,5,'0'),current_date-10,'EBAY','GBP','paid','completed',0,'[]',399,399,0 from generate_series(1,6) i;
insert into public.order_financial_records
select id,1,'fixture',jsonb_build_object('currency','GBP','feesComplete',false,'fees',jsonb_build_array(jsonb_build_object(
'id','market','category','marketplace','direction','charge','method','fixed','state','confirmed','actualMinor',89,'source','Signed eBay Finances evidence · '||external_reference,'includes','[]'::jsonb)),
'lines',jsonb_build_array(jsonb_build_object('id','line-0','costState','confirmed')),'costs',jsonb_build_object('packaging',jsonb_build_object('minor',0,'state','confirmed','source','QUARTERMASTER historical packaging '||id),'shipping',jsonb_build_object('minor',91,'state','confirmed','source','Admin recorded actual postage for the order.'))) from orders;
insert into marketplace116.financial_evidence
select 'production','fixture',external_reference,jsonb_build_object('ref',external_reference,'id',external_reference,'type','Transaction fees','kind','SALE','direction','CREDIT','amount',89,'status','PAYOUT'),now(),'legacy',now() from orders;
insert into marketplace116.link select id,'production','fixture',external_reference from orders where reference<>'FIXTURE-1';
insert into marketplace116a.vanguard_promotion
select 'fixture',external_reference,true,'owner-report',now(),order_date,'Explicit no promotion in synthetic report' from orders where reference in ('FIXTURE-1','FIXTURE-3');
-- Fixture 3 has a real ad debit: never assume an organic zero.
insert into marketplace116.financial_evidence select 'production','fixture','FEE-fixture',jsonb_build_object('ref',external_reference,'id','FEE-fixture','type','Ad fee','feeType','AD_FEE','kind','NON_SALE_CHARGE','direction','DEBIT','amount',24,'status','PAYOUT'),now(),'verified',now() from orders where reference='FIXTURE-3';
-- Exact leased provider observation.
select public.marketplace116a_vanguard_promotions('00000000-0000-4000-8000-000000000099','fixture',
 (select jsonb_agg(jsonb_build_object('ref',external_reference,'organic',true,'day',order_date)) from orders where reference='FIXTURE-2'));
insert into quartermaster79.historical_packaging select id,'[{"sku":"ENV","quantity":1,"estimateMinor":10,"adjustment":0}]',0,'confirmed','accounted',0,'prior',gen_random_uuid(),now() from orders where reference='FIXTURE-4';
insert into marketplace116a.vanguard_history_revision(order_id,before_record,after_record,correction_reason)
select order_id,to_jsonb(h),to_jsonb(h)||'{"packaging_minor":10,"cost_state":"estimated","postage_minor":91}'::jsonb,'fixture correction' from quartermaster79.historical_packaging h;
update quartermaster79.historical_packaging set packaging_minor=10,cost_state='estimated',postage_minor=91;
