do $$
declare a uuid:='11000000-1111-4111-8111-111111111111';id uuid:='11000000-1111-4111-8111-000000000108';v jsonb;
 f jsonb:='{"id":"fixture-ad","category":"advertising","direction":"charge","state":"confirmed","actualMinor":24,"includes":[],"source":"Signed eBay Finances evidence · overview-fee"}';
 b jsonb:='{"id":"overview-fee","ref":"44-44444-44444","amount":24,"kind":"NON_SALE_CHARGE","type":"Ad fee","feeType":"AD_FEE","direction":"DEBIT","d4Proof":{"state":"typed-order","refs":["44-44444-44444"]}}';
begin
 insert into public.orders(id,reference,external_reference,sales_channel) values(id,'AI-OVERVIEW-FIXTURE','44-44444-44444','EBAY');
 insert into marketplace116.link(env,subject,ref,order_id,evidence) values('production','seller-A','44-44444-44444',id,'{}');
 insert into public.order_financial_records values(id,jsonb_build_object('fees',jsonb_build_array(f)));
 v:=public.marketplace116a_admin(a,'production','locals',jsonb_build_object('ids',jsonb_build_array(id)));
 assert v->'rows'->0->>'reconciliation'='attention';
 perform marketplace116.d4_stage('production','seller-A',b);
 v:=public.marketplace116a_admin(a,'production','locals',jsonb_build_object('ids',jsonb_build_array(id)));
 assert v->'rows'->0->>'reconciliation'='evidence',concat('Expected evidence: ',v->'rows'->0->>'reconciliation');
 perform marketplace116.d4_stage('production','seller-A',b||'{"amount":25}');
 v:=public.marketplace116a_admin(a,'production','locals',jsonb_build_object('ids',jsonb_build_array(id)));
 assert v->'rows'->0->>'reconciliation'='attention';
 assert not has_function_privilege('authenticated','public.marketplace116a_admin(uuid,text,text,jsonb)','execute');
end $$;
select 'D4D actual Marketplace locals reader: missing attribution attention, verified evidence, amount conflict attention, ACL passed' result;
