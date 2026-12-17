create table marketplace116a.issues(env text,subject text,issue_key text,ref text,kind text,detail text,closed_at timestamptz,closed_by uuid,resolution text,primary key(env,subject,issue_key));
-- The earlier SINGULARITY fixture verified the actual signed pair and then introduced a reversal.
-- Remove that test-only reversal to reproduce the six stale production issue cases' proof shape.
delete from marketplace116.financial_evidence where transaction_id='REVERSAL';
insert into marketplace116a.issues(env,subject,issue_key,ref,kind,detail)
select 'production','fixture','manual-sync:'||o.id,o.reference,'local-order','Linked advertising evidence differs or is missing locally; review before applying.' from public.orders o where o.external_reference='example2';
insert into marketplace116a.issues(env,subject,issue_key,ref,kind,detail)
select 'production','different-seller','manual-sync:'||o.id,o.reference,'local-order','Linked advertising evidence differs or is missing locally; review before applying.' from public.orders o where o.external_reference='example2';
do $$
declare o public.orders; rid uuid:=gen_random_uuid(); d jsonb;
begin
 insert into public.orders(reference,external_reference,paid_at,order_date,items,currency,subtotal_pence,delivery_pence,total_pence,sales_channel,payment_status,refunded_pence,status)
 values('ET-REFUND','et-refund',now(),current_date,'[]','GBP',1000,0,1000,'EBAY','partially_refunded',131,'completed') returning * into o;
 d:='{"adjustments":[{"kind":"refund","state":"confirmed","minor":131,"source":"Verified eBay Fulfillment evidence · test"}]}'::jsonb;
 insert into public.order_financial_records(order_id,revision,document,order_basis_hash) values(o.id,4,d,public.command63_finance_basis(o));
 insert into public.order_financial_requests(actor_id,request_id,order_id,result) values(public.command63_finance_actor(),rid,o.id,'{"revision":4}');
 insert into marketplace116.activity values(public.command63_finance_actor(),'production','resolution-historical-refund',jsonb_build_object('orderId',o.id,'requestId',rid,'revision',4,'refundMinor',131,'transaction','ET-REFUND-TX'),now());
 insert into marketplace116a.manual_sync_runs(id,subject,started_at,finished_at) values(991,'fixture',now(),now());
 insert into marketplace116a.manual_sync_evidence(run_id,provider_ref,tx_id,evidence) values(991,'et-refund','ET-REFUND-TX','{"amount":131,"direction":"DEBIT"}');
 insert into marketplace116a.issues(env,subject,issue_key,ref,kind,detail)
 values('production','fixture','manual-sync:'||o.id,'ET-REFUND','local-order','eBay payment or refund status differs from the recorded order. Review payment evidence.'),
 ('production','different-seller','manual-sync:'||o.id,'ET-REFUND','local-order','eBay payment or refund status differs from the recorded order. Review payment evidence.'),
 ('production','fixture','local:'||o.id,'ET-REFUND','local-order','Advertising evidence unavailable');
end $$;
create temp table eternity_snapshot as select (select md5(string_agg(to_jsonb(o)::text,'' order by o.id)) from public.orders o) orders,
 (select md5(string_agg(to_jsonb(f)::text,'' order by f.order_id)) from public.order_financial_records f) finance;
