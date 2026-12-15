do $$
declare id uuid:='11000000-1111-4111-8111-000000000108';d jsonb;v jsonb; h text;
 base jsonb:='{"id":"credit-charge","ref":"44-44444-44444","amount":24,"kind":"NON_SALE_CHARGE","type":"Ad fee","feeType":"AD_FEE","direction":"DEBIT","d4Proof":{"state":"typed-order","refs":["44-44444-44444"]}}';
 fee jsonb:='{"id":"ad1","category":"advertising","direction":"charge","state":"confirmed","actualMinor":24,"includes":[],"source":"Signed eBay Finances evidence · credit-charge"}';
begin
 insert into public.orders(id,reference,external_reference,sales_channel) values(id,'AI-CREDIT-FIXTURE','44-44444-44444','EBAY');
 insert into marketplace116.link values('production','seller-A','44-44444-44444',id,'{}');
 d:=jsonb_build_object('fees',jsonb_build_array(fee));
 insert into public.order_financial_records values(id,d);
 h:=md5(d::text);
 perform marketplace116.d4_stage('production','seller-A',base);
 assert marketplace116.d4c_ad_preview(id,d)->>'status'='linked-amount';
 perform marketplace116.d4_stage('production','seller-A',base||'{"id":"credit-one","direction":"CREDIT","amount":10}');
 perform marketplace116.d4_stage('production','seller-A',base||'{"id":"credit-one","direction":"CREDIT","amount":10}');
 v:=marketplace116.d4c_ad_preview(id,d);
 assert v->>'status'='review' and v#>>'{creditEvidence,observations}'='1' and v#>>'{creditEvidence,observedCreditMinor}'='10';
 assert v#>'{creditEvidence,netFeeMinor}'='null'::jsonb and v->>'linkedMinor'='24';
 -- Billing identity cannot be promoted as a signed transaction by a typed order proof.
 perform marketplace116.d4_stage('production','seller-A',base||'{"id":"billing-credit","direction":"CREDIT","amount":10,"type":"Ad fee (billing)"}');
 assert (select attribution_state<>'verified' from marketplace116.financial_evidence where transaction_id='billing-credit');
 v:=marketplace116.d4c_ad_preview(id,d);
 assert v#>>'{creditEvidence,observations}'='2' and v#>>'{creditEvidence,unresolvedObservations}'='1' and v#>>'{creditEvidence,observedCreditMinor}'='10';
 perform marketplace116.d4_stage('production','seller-A',base||'{"id":"credit-one","direction":"CREDIT","amount":11}');
 v:=marketplace116.d4c_ad_preview(id,d);
 assert v#>'{creditEvidence,observedCreditMinor}'='null'::jsonb and v#>>'{creditEvidence,unresolvedObservations}'='2' and v->>'status'='review';
 assert (select md5(document::text)=h from public.order_financial_records where order_id=id);
 update marketplace116.connection set expires_at=now()-interval '1 minute' where env='production' and subject='seller-A';
 assert marketplace116.d4c_ad_preview(id,d)->>'status'='review';
 assert not has_function_privilege('authenticated','marketplace116.d4c_ad_preview(uuid,jsonb)','execute');
end $$;
select 'FINALITY C: linked credit observation, replay, billing exclusion, conflicting amount, expired seller and saved document preservation passed; no net claim' result;
