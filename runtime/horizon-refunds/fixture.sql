-- Only the disposable HORIZON test DB has the synthetic rows and mock storage below.
do $$begin if current_database()<>'horizon_ci' then raise exception 'Fixture database required';end if;end$$;
alter table public.orders add column paid_at timestamptz, add column latest_refund_at timestamptz, add column updated_at timestamptz;
create table marketplace116a.manual_sync_runs(id uuid primary key, actor uuid,subject text,started_at timestamptz,finished_at timestamptz,finance_from timestamptz,finance_next timestamptz,finance_gaps timestamptz[]);
create table marketplace116a.manual_sync_orders(run_id uuid,order_id uuid,request_id uuid,external_ref text,provider jsonb,finished_at timestamptz,primary key(run_id,order_id));
create table marketplace116a.manual_sync_evidence(run_id uuid,tx_id text,provider_ref text,evidence jsonb,primary key(run_id,tx_id));
do $$
declare oid uuid:=(select id from public.orders where reference='DEMO-5'); sid uuid:=gen_random_uuid(); req uuid:=gen_random_uuid();
 actor uuid:=(select user_id from public.admin_members limit 1); sale_ref text:='99-00000-00005'; order_at timestamptz:=now()-interval '4 days';
 sale jsonb; debit jsonb; postage jsonb; original jsonb; current_doc jsonb; provider jsonb;
begin
 update public.orders set paid_at=order_at,order_date=order_at::date,external_reference=sale_ref,total_pence=650,subtotal_pence=650,
  items='[{"sku":"FAKE-A","quantity":1,"lineTotal":650}]' where id=oid;
 update marketplace116.link set ref=sale_ref where order_id=oid;
 insert into marketplace116a.vanguard_promotion values('fixture',sale_ref,true,'owner-report',now(),order_at::date,'Fixture only');
 insert into quartermaster79.historical_packaging(order_id,cost_state,packaging_minor,stock_treatment) values(oid,'estimated',12,'accounted');
 provider:=jsonb_build_object('payment','FULLY_REFUNDED','fulfilment','FULFILLED','cancellation','NONE_REQUESTED','buyerTotal',650,'ref',sale_ref,
 'subtotal',650,'discount',null,'customerPostage',0,'hasAdditionalTax',false,'marketplaceTax',null,
 'lines','[{"quantity":1,"discounted":650,"id":"LINE","mappedSku":"FAKE-A","mappingIssue":null}]'::jsonb,
 'refunds','[{"id":"","minor":null,"status":"UNKNOWN"}]'::jsonb);
 debit:=jsonb_build_object('id','RRP-TEST','ref',sale_ref,'kind','REFUND','type','Refund','amount',570,'feeCreditMinor',80,'aggregateFeeMinor',80,
 'refundId','','direction','DEBIT','status','FUNDS_AVAILABLE_FOR_PAYOUT','at',to_char((now()-interval '2 hours') at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
 'components','[{"kind":"FINAL_VALUE_FEE","line":"LINE","minor":78},{"kind":"REGULATORY_OPERATING_FEE","line":"LINE","minor":2}]'::jsonb);
 sale:=jsonb_build_object('id',sale_ref,'ref',sale_ref,'kind','SALE','type','Transaction fees','amount',110,'aggregateFeeMinor',110,'direction','CREDIT','status','PAYOUT',
 'at',order_at,'components',(debit->'components')||'[{"kind":"FINAL_VALUE_FEE_FIXED_PER_ORDER","line":"LINE","minor":30}]'::jsonb);
 postage:=jsonb_build_object('id','LABEL-T5','ref',sale_ref,'kind','SHIPPING_LABEL','type','Postage','amount',115,'direction','DEBIT','status','PAYOUT','at',order_at);
 insert into marketplace116a.manual_sync_runs values(sid,actor,'fixture',now()-interval '5 minutes',now(),order_at-interval '1 day',now(),array[]::timestamptz[]);
 insert into marketplace116a.manual_sync_orders values(sid,oid,req,sale_ref,provider,now());
 insert into marketplace116a.manual_sync_evidence select sid,x->>'id',sale_ref,x from unnest(array[sale,debit,postage]) x;
 insert into marketplace116.financial_evidence select 'production','fixture',tx_id,evidence-array['components','feeCreditMinor','aggregateFeeMinor','refundId'],now(),'legacy',null
  from marketplace116a.manual_sync_evidence;
 original:=jsonb_build_object('currency','GBP','feesComplete',true,'paymentBreakdownBasis','customer_gross','actualPaidMinor',650,'postageMinor',0,
 'discount','{"minor":0}'::jsonb,'marketplaceTaxState','unknown','marketplaceTaxMinor',null,'adjustments','[]'::jsonb,'lines','[]'::jsonb,
 'fees',jsonb_build_array(jsonb_build_object('id','market','category','marketplace','state','confirmed','method','fixed','actualMinor',110,
 'direction','charge','source','Signed eBay Finances evidence · '||sale_ref,'includes','[]'::jsonb),
 '{"id":"vanguard-organic-zero","category":"advertising","actualMinor":0,"state":"confirmed"}'::jsonb),
 'costs','{"shipping":{"state":"confirmed","minor":115,"source":"Signed eBay Finances evidence · LABEL-T5"},"packaging":{"minor":null,"state":"unknown","source":""}}'::jsonb);
 current_doc:=jsonb_set(original,'{fees,0}',(original#>'{fees,0}')||jsonb_build_object('actualMinor',30,'source','Signed eBay Finances evidence · '||sale_ref||',RRP-TEST',
 'chargeReference','ebay116:marketplace:'||sale_ref||',RRP-TEST'));
 update public.order_financial_records set document=original where order_id=oid;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 perform public.command63_financial_save(oid,1,'fixture',req,current_doc);
end$$;
