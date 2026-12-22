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
do $$declare doc jsonb; n int; begin
 select count(*) into n from marketplace116a.vanguard_evidence_plan(now());if n<>3 then raise exception 'Expected exactly 3 plans, saw %',n;end if;
 select p.document into strict doc from marketplace116a.autonomy_finance_document_plan(now()) p join orders o on o.id=p.order_id where o.reference='FIXTURE-1';
 if doc->>'feesComplete'<>'true' or doc#>>'{fees,1,actualMinor}'<>'0' then raise exception 'Historical report did not prove zero';end if;
 select p.document into strict doc from marketplace116a.autonomy_finance_document_plan(now()) p join orders o on o.id=p.order_id where o.reference='FIXTURE-2';
 if doc->>'feesComplete'<>'false' or doc#>>'{fees,1,actualMinor}'<>'0' or not marketplace116a.vanguard_provider_pair((select id from orders where reference='FIXTURE-2'),doc) then raise exception 'Explicit API zero not correctly provisional';end if;
 select p.document into strict doc from marketplace116a.autonomy_finance_document_plan(now()) p join orders o on o.id=p.order_id where o.reference='FIXTURE-4';
 if doc#>>'{costs,packaging,minor}'<>'10' or doc#>>'{costs,packaging,state}'<>'estimated' or doc#>>'{costs,shipping,minor}'<>'91' then raise exception 'Packaging correction or shipping preservation failed';end if;
 if exists(select from marketplace116a.vanguard_evidence_plan(now()) p join orders o on o.id=p.order_id where o.reference in ('FIXTURE-3','FIXTURE-5','FIXTURE-6')) then raise exception 'Unproved or contradictory evidence accepted';end if;
 if has_function_privilege('anon','public.marketplace116a_vanguard_promotions(uuid,text,jsonb)','execute') or not has_function_privilege('service_role','public.marketplace116a_vanguard_promotions(uuid,text,jsonb)','execute') then raise exception 'Incorrect grants';end if;
end$$;
-- All previous proposals are stable and repeatable until saved. Simulate
-- canonical save in disposable fixture only, then demand no duplicate plans.
update order_financial_records f set document=p.document,revision=f.revision+1 from marketplace116a.vanguard_evidence_plan(now()) p where p.order_id=f.order_id;
do $$begin if exists(select from marketplace116a.vanguard_evidence_plan(now())) then raise exception 'Repeated correction';end if;end$$;
-- Contradiction on a formerly organic order must now be a source conflict.
insert into marketplace116.financial_evidence select 'production','fixture','FEE-late',jsonb_build_object('ref',external_reference,'id','FEE-late','type','Ad fee','feeType','AD_FEE','kind','NON_SALE_CHARGE','direction','DEBIT','amount',24,'status','PAYOUT'),now(),'verified',now() from orders where reference='FIXTURE-2';
do $$declare oid uuid; doc jsonb; begin
 select o.id,f.document into oid,doc from orders o join order_financial_records f on f.order_id=o.id where o.reference='FIXTURE-2';
 if marketplace116.d4c_ad_preview(oid,doc)->>'status'<>'review' or marketplace116a.vanguard_provider_pair(oid,doc) then raise exception 'Contradictory zero not held';end if;
 select p.document into strict doc from marketplace116a.vanguard_evidence_plan(now(),oid) p;
 if doc#>>'{fees,1,actualMinor}'<>'24' then raise exception 'Late signed ad debit not reconciled';end if;
end$$;
-- The historical entry function's server-side guard protects preview/apply,
-- even if a stale client omits the checkboxes.
insert into quartermaster79.material values('ENV','Fixture envelope',10);
do $$declare data jsonb; begin
 data:=jsonb_build_object('orders',jsonb_build_array((select id from orders where reference='FIXTURE-6')),'materials','[{"sku":"ENV","quantity":1}]'::jsonb,'stock','accounted','evidence','Fixture','verifiedMinor',0,'postageMinor',null);
 begin perform public.quartermaster116b_history('preview',data);raise exception 'Unconfirmed zero accepted';exception when sqlstate '22023' then null;end;
 if public.quartermaster116b_history('preview',data||'{"verifiedMinor":null}'::jsonb)->>'packagingMinor'<>'10' then raise exception 'Blank packaging did not use 10p estimate';end if;
 if public.quartermaster116b_history('preview',data||'{"verifiedZero":true}'::jsonb)->>'packagingMinor'<>'0' then raise exception 'Explicit verified free packaging not supported';end if;
end $$;
