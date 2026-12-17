do $$
declare j uuid:=gen_random_uuid(); dispatch uuid:=gen_random_uuid(); p jsonb; i jsonb; z jsonb; receipt jsonb;
begin
 assert not has_function_privilege('anon','public.nexus_exceptions()','execute');
 assert not has_function_privilege('authenticated','marketplace116a.verified_pair(uuid,text,text,jsonb)','execute');
 assert jsonb_array_length(public.nexus_exceptions()->'jobs')=6;
 insert into marketplace116a.jobs values(j,'Listing stock','running',now()+interval '2 minutes'),(dispatch,'Dispatch','running',now()+interval '2 minutes');
 select v into strict p from jsonb_array_elements(public.nexus_outbound(j,'fixture','read','{}')) v where v->>'key'='100000000002:CAP';
 assert p->>'quantity'='51';
 i:=nexus_outbound(j,'fixture','attempt',p);
 assert i is not null;
 assert nexus_outbound(j,'fixture','attempt',p) is null;
 update marketplace116a.provider_intent set attempted_at=now()-interval '8 minutes' where id=(i#>>'{}')::uuid;
 p:=p||jsonb_build_object('pending',i,'observedAvailable',48);
 z:=jsonb_build_object('operation','Listing stock','readings',jsonb_build_array(jsonb_build_object('key',p->>'key','available',48,'expected',51)));
 insert into marketplace116.activity(env,action,data) values('production','nexus-outbound',z||jsonb_build_object('job',gen_random_uuid()));
 assert nexus_outbound(j,'fixture','recover',p) is null;
 insert into marketplace116.activity(env,action,data) values('production','nexus-outbound',z||jsonb_build_object('job',gen_random_uuid()));
 assert nexus_outbound(j,'fixture','recover',p||'{"observedAvailable":47}'::jsonb) is null;
 assert nexus_outbound(j,'fixture','recover',p||'{"revision":"wrong"}'::jsonb) is null;
 assert nexus_outbound(j,'fixture','recover',p)=i;
 assert nexus_outbound(j,'fixture','recover',p) is null;
 receipt:=jsonb_build_object('key',p->>'key','id',i,'receipt','51');
 assert nexus_outbound(j,'fixture','confirm',receipt)='true'::jsonb;
 assert nexus_outbound(j,'fixture','confirm',receipt)='false'::jsonb;
 assert nexus_outbound(j,'fixture','recover',p) is null;
 assert (select count(*)=1 from marketplace116.activity where action='nexus-stock-recheck');
 begin perform nexus_outbound(dispatch,'fixture','recover',p);raise exception 'Unsafe dispatch retry';exception when raise_exception then if sqlerrm<>'Unsupported action' then raise;end if;end;
 update marketplace116a.jobs set status='succeeded' where id=j;
 begin perform nexus_outbound(j,'fixture','recover',p);raise exception 'Expired job';exception when insufficient_privilege then null;end;
end $$;
do $$
declare o public.orders; d jsonb:='{
 "policyVersion":"marketplace-contribution-v2","currency":"GBP","paymentBreakdownBasis":"customer_gross","actualPaidMinor":718,"postageMinor":0,
 "marketplaceTaxMinor":null,"marketplaceTaxState":"unknown","marketplaceTaxSource":"","discount":{"kind":"included","minor":80,"percentage":""},
 "lines":[{"id":"line-0","label":"Test","productId":"cap","quantity":2,"unitPriceMinor":359,"priceBasis":"before_discount","discountMinor":0,"unitCostMicro":400000,"costState":"estimated","costSource":"Pooled estimate"}],
 "costs":{"packaging":{"minor":null,"state":"unknown","source":""},"shipping":{"minor":91,"state":"confirmed","source":"Postage evidence"},"other":{"minor":null,"state":"unknown","source":""},"labour":{"state":"excluded"}},
 "tax":{"state":"unreviewed","minor":null,"source":""},"adjustments":[],"feesComplete":false,
 "fees":[{"id":"ebay116-marketplace","category":"marketplace","direction":"charge","method":"fixed","state":"confirmed","actualMinor":134,"amountMinor":null,"percentage":"","includes":[],"base":"seller_gross","baseMinor":null,"source":"Signed eBay Finances evidence · SALE1","chargeReference":"ebay116:marketplace:SALE1"},
         {"id":"ebay116-advertising","category":"advertising","direction":"charge","method":"fixed","state":"confirmed","actualMinor":43,"amountMinor":null,"percentage":"","includes":[],"base":"seller_gross","baseMinor":null,"source":"Signed eBay Finances evidence · AD1","chargeReference":"ebay116:advertising:AD1"}]}';
 r jsonb; b jsonb;
begin
 insert into public.orders(reference,external_reference,paid_at,order_date,items,currency,subtotal_pence,delivery_pence,total_pence,sales_channel,payment_status,refunded_pence,status)
 values('AI-TEST','example2',now(),current_date,'[{"productId":"cap","quantity":2,"lineTotal":718}]','GBP',718,0,718,'EBAY','paid',0,'completed') returning * into o;
 insert into marketplace116.link values('production','example2','fixture',o.id);
 insert into public.order_financial_records values(o.id,2,d,command63_finance_basis(o),null,now());
 insert into marketplace116.financial_evidence values
 ('production','fixture','SALE1','{"ref":"example2","amount":134,"kind":"SALE","id":"SALE1","status":"FUNDS_ON_HOLD","direction":"CREDIT","type":"Transaction fees"}','legacy',null);
 assert not marketplace116a.verified_pair(o.id,'fixture','example2',d);
 insert into marketplace116.financial_evidence values
 ('production','fixture','AD1','{"ref":"example2","amount":43,"kind":"NON_SALE_CHARGE","id":"AD1","status":"PAYOUT","direction":"DEBIT","type":"Ad fee","feeType":"AD_FEE"}','verified',now());
 assert marketplace116a.verified_pair(o.id,'fixture','example2',d);
 assert not marketplace116a.verified_pair(o.id,'wrong','example2',d);
 assert not marketplace116a.verified_pair(o.id,'fixture','example2',jsonb_set(d,'{fees,1,actualMinor}','0'));
 assert not marketplace116a.verified_pair(o.id,'fixture','example2',jsonb_set(d,'{fees,1,actualMinor}','44'));
 assert not marketplace116a.verified_pair(gen_random_uuid(),'fixture','example2',d);
 perform eclipse_finance.nexus_b1_calc(d,o.items,o.currency);
 r:=eclipse_finance.nexus_b1_row(o);
 assert r->>'kind'='partial' and r#>>'{calculation,partialMinor}'='370',r::text;
 insert into quartermaster79.historical_packaging(order_id,packaging_minor,cost_state) values(o.id,10,'estimated');
 r:=public.command63_financial_nexus(array[o.id])#>'{records,0}';
 assert r->>'kind'='estimated' and r#>>'{calculation,contributionMinor}'='360',r::text;
 assert r#>>'{calculation,feesMinor}'='177' and r#>>'{advertisingEvidence,observedPair}'='true';
 assert r#>>'{advertisingEvidence,completeCoverage}'='false' and r#>>'{document,feesComplete}'='false';
 assert (select revision=2 and document=d from public.order_financial_records where order_id=o.id);
 b:=public.command63_financial_nexus(null,current_date,current_date);
 assert b#>>'{groups,0,estimated}'='1' and b#>>'{groups,0,complete}'='0';
 insert into marketplace116a.order_archive values(o.id);
 assert public.command63_financial_nexus(null,current_date,current_date)->'groups'='[]'::jsonb;
 delete from marketplace116a.order_archive where order_id=o.id;
 insert into marketplace116.financial_evidence values('production','fixture','REVERSAL','{"ref":"example2","kind":"REFUND","direction":"DEBIT"}','legacy',null);
 assert not marketplace116a.verified_pair(o.id,'fixture','example2',d);
 assert eclipse_finance.nexus_b1_row(o)->>'kind'='partial';
end $$;
