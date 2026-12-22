do $$begin if current_database()<>'horizon_ci' then raise exception 'Fixture database required';end if;end$$;
create function public.test_refund_plan() returns jsonb language sql stable as $$
 select marketplace116a.horizon_full_refund(now(),o.id,'fixture',o.external_reference,o.total_pence,f.document)
 from public.orders o join public.order_financial_records f on f.order_id=o.id where o.reference='DEMO-5'
$$;
do $$
declare oid uuid:=(select id from public.orders where reference='DEMO-5'); j uuid; before_doc jsonb; proposal jsonb; r jsonb; probe text; t timestamptz;
begin
 select document into before_doc from public.order_financial_records where order_id=oid;
 proposal:=public.test_refund_plan();
 perform public.expect(proposal->>'amount'='650' and proposal->>'credit'='0' and proposal#>>'{document,adjustments,0,minor}'='650'
   and proposal#>>'{document,adjustments,0,id}'='ebay116-full-RRP-TEST' and proposal#>'{document,fees}'=before_doc->'fees'
   and proposal#>>'{document,costs,packaging,minor}'='12' and proposal#>>'{document,costs,packaging,state}'='estimated'
   and proposal#>'{document,costs,shipping}'=before_doc#>'{costs,shipping}' and proposal#>>'{document,marketplaceTaxState}'='unknown','positive evidence and preserved amounts');
 foreach probe in array array['partial','wrong status','cancel','tax','wrong qty','no link','disputed status','old sync','gapped','not complete','unverified debit','other refund',
   'stale','changed credit','other fee kind','wrong line','sale component mismatch','bad fee','mismatched receipt','missing revision','old basis','prior adjustment',
   'prior claim','conflicting finance','other order','test order','archived','missing privacy','matched buyer','already refunded','other seller','reversed amount'] loop
  begin
   case probe
   when 'partial' then update marketplace116a.manual_sync_orders set provider=provider||'{"payment":"PARTIALLY_REFUNDED"}'::jsonb;
   when 'wrong status' then update marketplace116a.manual_sync_orders set provider=provider||'{"payment":"PAID"}'::jsonb;
   when 'cancel' then update marketplace116a.manual_sync_orders set provider=provider||'{"cancellation":"CANCELLED"}'::jsonb;
   when 'tax' then update marketplace116a.manual_sync_orders set provider=provider||'{"hasAdditionalTax":true}'::jsonb;
   when 'wrong qty' then update marketplace116a.manual_sync_orders set provider=jsonb_set(provider,'{lines,0,quantity}','2');
   when 'no link' then delete from marketplace116.link where order_id=oid;
   when 'disputed status' then update marketplace116a.manual_sync_orders set provider=provider||'{"refunds":[{"id":"r","status":"PENDING","minor":650}]}'::jsonb;
   when 'old sync' then update marketplace116a.manual_sync_runs set started_at=now()-interval '25 hours';
   when 'gapped' then update marketplace116a.manual_sync_runs set finance_gaps=array[now()];
   when 'not complete' then update marketplace116a.manual_sync_runs set finished_at=null;
   when 'unverified debit' then delete from marketplace116.financial_evidence where transaction_id='RRP-TEST';
   when 'other refund' then insert into marketplace116a.manual_sync_evidence select run_id,'second',provider_ref,evidence from marketplace116a.manual_sync_evidence where tx_id='RRP-TEST';
   when 'stale' then update marketplace116.financial_evidence set observed_at=now()-interval '25 minutes' where transaction_id='RRP-TEST';
   when 'changed credit' then update marketplace116a.manual_sync_evidence set evidence=jsonb_set(evidence,'{feeCreditMinor}','79') where tx_id='RRP-TEST';
   when 'other fee kind' then update marketplace116a.manual_sync_evidence set evidence=jsonb_set(evidence,'{components,0,kind}','"OTHER"') where tx_id='RRP-TEST';
   when 'wrong line' then update marketplace116a.manual_sync_evidence set evidence=jsonb_set(evidence,'{components,0,line}','"other"') where tx_id='RRP-TEST';
   when 'sale component mismatch' then update marketplace116a.manual_sync_evidence set evidence=jsonb_set(evidence,'{components,0,minor}','90') where evidence->>'kind'='SALE';
   when 'bad fee' then update marketplace116a.manual_sync_evidence set evidence=jsonb_set(evidence,'{aggregateFeeMinor}','110') where tx_id='RRP-TEST';
   when 'mismatched receipt' then update public.order_financial_requests set result=result||'{"outcome":"unchanged"}'::jsonb where order_id=oid;
   when 'missing revision' then delete from public.order_financial_revisions where order_id=oid;
   when 'old basis' then update public.order_financial_records set order_basis_hash='new' where order_id=oid;
   when 'prior adjustment' then update public.order_financial_revisions set before_document=jsonb_set(before_document,'{adjustments}','[{"kind":"refund"}]') where order_id=oid;
   when 'prior claim' then update public.order_financial_records set document=jsonb_set(document,'{adjustments}','[{"id":"ebay116-full-RRP-TEST"}]') where order_id<>oid;
   when 'conflicting finance' then update marketplace116.financial_evidence set attribution_state='conflict' where transaction_id='RRP-TEST';
   when 'other order' then update public.orders set external_reference='99-00000-00005' where reference='DEMO-6';
   when 'test order' then insert into watchtower_b.test_orders values(oid);
   when 'archived' then insert into marketplace116a.order_archive values(oid);
   when 'missing privacy' then insert into marketplace116a.privacy_events(event_hash) values('blocked');
   when 'matched buyer' then insert into marketplace116a.privacy_events(event_hash,outcome,matched_orders) values('blocked','resolved',array[oid]);
   when 'already refunded' then update public.orders set refunded_pence=650 where id=oid;
   when 'other seller' then update marketplace116a.manual_sync_runs set subject='other';
   when 'reversed amount' then update marketplace116.financial_evidence set source=source||'{"amount":573}'::jsonb where transaction_id='RRP-TEST';
   end case;
   perform public.expect(public.test_refund_plan() is null,probe);
   raise exception 'restore case' using errcode='P9801';
  exception when sqlstate 'P9801' then null;end;
 end loop;
 begin
  update marketplace116a.manual_sync_orders set provider=provider||'{"payment":"PAID"}'::jsonb;
  j:=start_fixture();r:=public.marketplace116a_autonomy_finance(j);perform public.marketplace116a_job(j,'finish','OK');
  perform public.expect(r->>'review'='1' and r->>'applied'='0' and r->>'refunds'='0','undocumented refund is reviewed');
  raise exception 'restore' using errcode='P9801';
 exception when sqlstate 'P9801' then null;end;
 t:=clock_timestamp();j:=start_fixture();r:=public.marketplace116a_autonomy_finance(j);perform public.marketplace116a_job(j,'finish','OK');
 raise notice 'Leased refund job with original guards and verification took %',clock_timestamp()-t;
 perform public.expect(clock_timestamp()-t<interval '8 seconds' and r->>'refunds'='1' and r->>'feeCreditMinor'='0' and r->>'review'='0' and r->>'stopped'='false','bounded save once');
 perform public.expect((select payment_status='refunded' and refunded_pence=650 and status='completed' and latest_refund_at is not null from public.orders where id=oid),'customer gross recorded locally');
 perform public.expect((select revision=3 and document=proposal->'document' from public.order_financial_records where order_id=oid),'net fee retained');
 j:=start_fixture();r:=public.marketplace116a_autonomy_finance(j);perform public.marketplace116a_job(j,'finish','OK');
 perform public.expect(r->>'refunds'='0' and r->>'applied'='0' and (select count(*)=2 from public.order_financial_revisions where order_id=oid)
   and (select count(*)=1 from marketplace116.activity where action='autonomy-refund-reconciled' and data->>'orderId'=oid::text)
   and not exists(select from quartermaster79.movement),'replay and physical protection');
end$$;
select 'PASS HORIZON completed refund, fee netting, order isolation, negative cases, historical packaging and replay' as result;
