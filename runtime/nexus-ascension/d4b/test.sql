do $$
declare a uuid:='11000000-1111-4111-8111-111111111111'; r uuid:='11000000-1111-4111-8111-000000000001'; l uuid:='11000000-1111-4111-8111-000000000002'; b jsonb:='{"id":"sync-fee","ref":"11-11111-11111","amount":24,"kind":"NON_SALE_CHARGE","type":"Ad fee","feeType":"AD_FEE","direction":"DEBIT","d4Proof":{"state":"typed-line","refs":["11-11111-11111"]}}';
begin
 perform public.marketplace116b_manual_sync(a,'finance-evidence',r,l,jsonb_build_object('rows',jsonb_build_array(b)));
 assert (select attribution_state='verified' from marketplace116.financial_evidence where transaction_id='sync-fee');
 perform public.marketplace116b_manual_sync(a,'finance-evidence',r,l,jsonb_build_object('rows',jsonb_build_array(b)));
 assert (select count(*)=1 from marketplace116a.manual_sync_evidence where tx_id='sync-fee');
 perform public.marketplace116b_manual_sync(a,'finance-evidence',r,l,jsonb_build_object('rows',jsonb_build_array(b||'{"ref":"22-22222-22222","d4Proof":{"state":"typed-line","refs":["22-22222-22222"]}}')));
 assert (select attribution_state='conflict' and source->>'ref'='11-11111-11111' and source->>'amount'='24' from marketplace116.financial_evidence where transaction_id='sync-fee');
 assert (select evidence->>'d4Conflict'='true' and provider_ref='11-11111-11111' from marketplace116a.manual_sync_evidence where tx_id='sync-fee');
 assert not has_function_privilege('authenticated','public.marketplace116b_manual_sync(uuid,text,uuid,uuid,jsonb)','execute');
end $$;
select 'D4B actual manual-sync evidence branch, canonical typed-line attribution, duplicate replay and opposing identity conflict passed' result;
