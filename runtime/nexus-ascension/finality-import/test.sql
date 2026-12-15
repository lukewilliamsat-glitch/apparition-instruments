create trigger capture_pool before update on public.inventory for each row execute function ironclad69.capture_pool_before_change();
create constraint trigger freeze_average after insert or update on public.orders deferrable initially deferred for each row execute function ironclad69.freeze_order_average();
revoke all on function public.marketplace116b_commit_commercial(uuid,text) from public,anon;
grant execute on function public.marketplace116b_commit_commercial(uuid,text) to authenticated;
revoke all on function marketplace116a.create_commercial_order(jsonb,jsonb,text) from public,anon,authenticated,service_role;
do $$
declare actor uuid:='11000000-1111-4111-8111-111111111111';tid uuid:='11000000-1111-4111-8111-000000000701'; oid uuid;v jsonb;
 r jsonb:='{"requestId":"11000000-1111-4111-8111-000000000801","channel":"EBAY","externalReference":"11-11111-11111","orderDate":"2026-12-10","customerName":"Fixture","postagePence":0,"items":[{"type":"component","productId":"fixture-cap","quantity":2,"unitPricePence":200,"lineTotal":399}]}';
 p jsonb;doc jsonb:='{"currency":"GBP","actualPaidMinor":399,"postageMinor":0,"feesComplete":false,"fees":[],"lines":[{"productId":"fixture-cap","quantity":2,"unitPriceMinor":200,"discountMinor":1,"costState":"unknown","unitCostMicro":null}]}';
begin
 perform set_config('request.jwt.claim.sub',actor::text,true);
 p:=jsonb_build_object('mode','new','total',399,'refund',0,'delivery','{}'::jsonb,'keys',jsonb_build_array(repeat('a',64)),'lines','[]'::jsonb,'order',r,'document',doc);
 insert into marketplace116a.commercial_tickets(id,actor,subject,provider_ref,proof) values(tid,actor,'seller-fixture','11-11111-11111',p);
 begin perform public.marketplace116b_commit_commercial(tid,null);raise exception 'missing stock accepted';exception when invalid_parameter_value then null;end;
 update marketplace116a.commercial_tickets set proof=jsonb_set(p,'{document,lines,0,quantity}','3') where id=tid;
 begin perform public.marketplace116b_commit_commercial(tid,'deduct');raise exception 'mismatched doc accepted';exception when invalid_parameter_value then null;end;
 update marketplace116a.commercial_tickets set proof=jsonb_set(p,'{document,feesComplete}','true') where id=tid;
 begin perform public.marketplace116b_commit_commercial(tid,'deduct');raise exception 'unsupported completeness accepted';exception when invalid_parameter_value then null;end;
 update marketplace116a.commercial_tickets set proof=p where id=tid;
 insert into marketplace116a.privacy_events values(array[repeat('a',64)]);
 begin perform public.marketplace116b_commit_commercial(tid,'deduct');raise exception 'privacy case accepted';exception when invalid_parameter_value then null;end;
 delete from marketplace116a.privacy_events;
 perform set_config('fixture.fail_save','yes',true);
 begin perform public.marketplace116b_commit_commercial(tid,'deduct');raise exception 'failed save accepted';exception when check_violation then null;end;
 assert (select quantity=10 from public.inventory where component_id='fixture-cap');
 assert not exists(select from public.orders where external_reference='11-11111-11111');
 assert not exists(select from marketplace116.link);
 assert not exists(select from marketplace116a.buyer_links);
 assert not exists(select from ironclad69.pool_before_change);
 assert (select receipt is null and proof=p from marketplace116a.commercial_tickets where id=tid);
 perform set_config('fixture.fail_save','no',true);
 v:=public.marketplace116b_commit_commercial(tid,'deduct');oid:=(v->>'id')::uuid;
 assert v->>'duplicate'='false';
 assert (select quantity=8 from public.inventory where component_id='fixture-cap');
 assert (select document#>>'{lines,0,unitCostMicro}'='400000' and document#>>'{lines,0,costState}'='confirmed' from public.order_financial_records where order_id=oid);
 assert (select count(*)=1 from marketplace116.link where order_id=oid);
 assert (select count(*)=1 from marketplace116a.buyer_links where order_id=oid);
 assert (select proof is null and receipt=v from marketplace116a.commercial_tickets where id=tid);
 assert public.marketplace116b_commit_commercial(tid,'deduct')=v;
 assert (select quantity=8 from public.inventory where component_id='fixture-cap');
 assert (select count(*)=1 from marketplace116.activity);
 assert not has_function_privilege('anon','public.marketplace116b_commit_commercial(uuid,text)','execute');
 assert not has_function_privilege('authenticated','marketplace116a.create_commercial_order(jsonb,jsonb,text)','execute');
end $$;
-- Deferred sale-time acquisition snapshot is created at the end of the preceding transaction.
do $$begin
 assert (select a.costs->0->>'unit_micro'='400000' from ironclad69.order_average_cost a join public.orders o on o.id=a.order_id where o.external_reference='11-11111-11111');
end $$;
select 'FINALITY B: actual ticket commit, actual stock deduction, acquisition snapshot, financial-save failure atomic rollback, retry, privacy gate and duplicate receipt passed' result;
