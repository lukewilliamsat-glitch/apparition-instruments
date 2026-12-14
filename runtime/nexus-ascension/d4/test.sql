\set ON_ERROR_STOP on
do $$
declare actor uuid:='11000000-1111-4111-8111-111111111111'; oid uuid:='11000000-1111-4111-8111-000000000106'; b jsonb:='{"id":"fee-1","ref":"11-11111-11111","amount":24,"kind":"NON_SALE_CHARGE","type":"Ad fee","feeType":"AD_FEE","direction":"DEBIT","d4Proof":{"state":"typed-order","refs":["11-11111-11111"]}}'; r jsonb; before_at timestamptz; n int;
begin
 perform public.marketplace116_server(actor,'production','financialStage',jsonb_build_object('rows',jsonb_build_array(b)));
 assert (select attribution_state='verified' from marketplace116.financial_evidence where transaction_id='fee-1');
 r:=public.marketplace116_server(actor,'production','financeRecord',jsonb_build_object('id',oid));assert jsonb_array_length(r->'evidence')=1;
 update marketplace116.financial_evidence set observed_at=now()-interval '5 minutes' where transaction_id='fee-1';
 select observed_at into before_at from marketplace116.financial_evidence where transaction_id='fee-1';
 perform public.marketplace116_server(actor,'production','financialStage',jsonb_build_object('rows',jsonb_build_array((b-'d4Proof')||'{"ref":"","amount":null}'::jsonb)));
 assert (select source->>'ref'='11-11111-11111' and source->>'amount'='24' and attribution_state='verified' and observed_at=before_at from marketplace116.financial_evidence where transaction_id='fee-1');
 perform public.marketplace116_server(actor,'production','financialStage',jsonb_build_object('rows',jsonb_build_array(b||'{"ref":"22-22222-22222","d4Proof":{"state":"typed-order","refs":["22-22222-22222"]}}'::jsonb)));
 assert (select attribution_state='conflict' and source->>'ref'='11-11111-11111' and source->>'amount'='24' from marketplace116.financial_evidence where transaction_id='fee-1');
 r:=public.marketplace116_server(actor,'production','financeRecord',jsonb_build_object('id',oid));assert jsonb_array_length(r->'evidence')=0;
 perform public.marketplace116_server(actor,'production','financialStage',jsonb_build_object('rows',jsonb_build_array(b)));
 assert (select attribution_state='conflict' from marketplace116.financial_evidence where transaction_id='fee-1');
 perform public.marketplace116_server(actor,'production','financialStage',jsonb_build_object('rows',jsonb_build_array((b-'d4Proof')||'{"id":"legacy-1","ref":""}'::jsonb)));
 assert (select attribution_state='legacy' and source->>'ref'='11-11111-11111' and observed_at<now()-interval '30 minutes' from marketplace116.financial_evidence where transaction_id='legacy-1');
 perform public.marketplace116_server(actor,'production','financialStage',jsonb_build_object('rows',jsonb_build_array(b||'{"id":"fee-2","ref":"33-33333-33333","d4Proof":{"state":"typed-order","refs":["33-33333-33333"]}}'::jsonb)));
 assert (select attribution_state='legacy' from marketplace116.financial_evidence where transaction_id='fee-2');
 perform public.marketplace116_server(actor,'production','financialStage',jsonb_build_object('rows',jsonb_build_array('{"id":"sale-1","type":"Transaction fees","kind":"SALE","ref":"11-11111-11111","amount":89}'::jsonb)));
 r:=public.marketplace116_server(actor,'production','financeRecord',jsonb_build_object('id',oid));assert jsonb_array_length(r->'evidence')=1;assert r->'evidence'->0->>'id'='sale-1';
 begin perform public.marketplace116_server('11000000-1111-4111-8111-111111111112','production','financialStage',jsonb_build_object('rows',jsonb_build_array(b)));raise exception 'unauthorised accepted';exception when insufficient_privilege then null;end;
 assert not has_function_privilege('authenticated','marketplace116.d4_stage(text,text,jsonb)','execute');
 assert not has_function_privilege('service_role','marketplace116.d4_stage(text,text,jsonb)','execute');
 assert not has_table_privilege('authenticated','marketplace116.d4_observations','select');
 assert (select count(*) from marketplace116.d4_observations where transaction_id='fee-1')>=3;
end $$;
select 'D4 actual financialStage and financeRecord branches: verified, sparse replay, conflict withheld, legacy not promoted, missing seller link, sale compatibility and ACL passed' result;
