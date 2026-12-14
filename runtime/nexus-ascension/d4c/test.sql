do $$
declare id uuid:='11000000-1111-4111-8111-000000000106'; other uuid:='11000000-1111-4111-8111-000000000107';
 f jsonb:='{"id":"ad1","category":"advertising","direction":"charge","state":"confirmed","actualMinor":24,"includes":[],"source":"Signed eBay Finances evidence · d4c-fee"}';
 d jsonb;b jsonb:='{"id":"d4c-fee","ref":"11-11111-11111","amount":24,"kind":"NON_SALE_CHARGE","type":"Ad fee","feeType":"AD_FEE","direction":"DEBIT","d4Proof":{"state":"typed-order","refs":["11-11111-11111"]}}';v jsonb;
begin
 d:=jsonb_build_object('fees',jsonb_build_array(f));
 assert marketplace116.d4c_ad_preview(id,d)->>'status'='review';
 perform marketplace116.d4_stage('production','seller-A',b);
 v:=marketplace116.d4c_ad_preview(id,d);assert v->>'status'='linked-amount' and v->>'linkedMinor'='24' and v->>'completeCoverage'='false';
 assert marketplace116.d4c_ad_preview(id,jsonb_build_object('fees',jsonb_build_array(f||'{"actualMinor":25}'::jsonb)))->>'status'='review';
 assert marketplace116.d4c_ad_preview(id,jsonb_build_object('fees',jsonb_build_array(f||'{"source":"Signed eBay Finances evidence · d4c-fee,d4c-fee"}'::jsonb)))->>'status'='review';
 assert marketplace116.d4c_ad_preview(id,jsonb_build_object('fees',jsonb_build_array(f||'{"source":"Signed eBay Finances evidence"}'::jsonb)))->>'status'='review';
 assert marketplace116.d4c_ad_preview(id,jsonb_build_object('fees',jsonb_build_array(f||'{"source":"Admin recorded charge"}'::jsonb)))->>'status'='not-applicable';
 insert into public.order_financial_records values(other,d);
 assert marketplace116.d4c_ad_preview(id,d)->>'status'='review';
 delete from public.order_financial_records where order_id=other;
 perform marketplace116.d4_stage('production','seller-A',b||'{"ref":"22-22222-22222","d4Proof":{"state":"typed-order","refs":["22-22222-22222"]}}');
 assert marketplace116.d4c_ad_preview(id,d)->>'status'='review';
 assert not has_function_privilege('authenticated','marketplace116.d4c_ad_preview(uuid,jsonb)','execute');
end $$;
select 'D4C exact seller/source, amount parity, absent/duplicate/conflicting/reused evidence, manual preservation and coverage distinction passed' result;
