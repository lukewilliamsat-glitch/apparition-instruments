insert into orders(reference,external_reference,paid_at,items,currency,subtotal_pence,delivery_pence,total_pence,sales_channel,payment_status,refunded_pence,status)
values ('AI-010033','example','2022-01-01','[]','GBP',1000,0,1000,'EBAY','paid',0,'completed');
insert into order_financial_records select id,3,'{"adjustments":[],"fees":[{"category":"marketplace","state":"confirmed","direction":"charge","actualMinor":95,"source":"Signed eBay Finances evidence · S,R"},{"category":"advertising","state":"confirmed","direction":"charge","actualMinor":15,"source":"Signed eBay Finances evidence · A"}]}',command63_finance_basis(o),null,now() from orders o;
insert into marketplace116.connection values('production','fixture',now()+interval '1 day');
insert into marketplace116a.manual_sync_runs values(1,'fixture',now(),now(),now(),'{}');
insert into marketplace116a.manual_sync_orders select 1,'{"ref":"example","refunds":[{"id":"REF","minor":131,"status":"REFUNDED"}],"payment":"PARTIALLY_REFUNDED","cancellation":"NONE_REQUESTED","buyerTotal":1000}',id,external_reference,now() from orders;
insert into marketplace116a.manual_sync_evidence values
(1,'example','S','{"id":"S","kind":"SALE","amount":100,"direction":"CREDIT"}'),
(1,'example','R','{"id":"R","kind":"REFUND","amount":131,"direction":"DEBIT","status":"PAYOUT","feeCreditMinor":5,"at":"2023-01-01T00:00:00Z"}'),
(1,'example','A','{"id":"A","kind":"FEE","feeType":"AD_FEE","amount":15,"direction":"DEBIT","status":"PAYOUT"}');
do $$begin
 assert jsonb_array_length(nexus_refund_review(false))=1;
 assert (nexus_refund_review(true)#>>'{0,revision}')='4';
 assert nexus_refund_review(true)='[]'::jsonb;
 assert (select count(*)=1 from order_financial_requests);
 assert (select refunded_pence=131 from orders);
 assert (select before_document->'fees'=after_document->'fees' from order_financial_revisions);
end$$;
insert into components values ('cap','Capacitor','CAP',true,true,100),('pot','Pot','POT',true,true,200),('tb','Bleed','TB',true,true,300);
insert into inventory(component_id,quantity) values ('cap',51),('pot',19),('tb',1);
insert into marketplace116.catalogue values('100000000001','CAP',null,null,'cap',1,null),('100000000002','CAP',null,'Single','cap',1,null),('100000000002','PAIR',null,'Pair','cap',2,null);
do $$
declare recipe jsonb:='{"name":"Rewire","kind":"bundle","state":"draft","priority":100,"data":{"sku":"REWIRE","products":[],"categories":[],"exclude":[],"website":true,"pricing":"percent","priceMinor":1000,"parts":[{"componentId":"pot","quantity":4},{"componentId":"cap","quantity":2}]}}';
 r jsonb; line jsonb; rid uuid; viewrows jsonb;
begin
 assert jsonb_array_length(nexus_bundle_components())=3;
 r:=coronation122b_save_rule(null,0,recipe);rid:=(r->>'id')::uuid;
 assert coronation122b_packs()='[]'::jsonb;
 recipe:=jsonb_set(recipe,'{state}','"active"');
 r:=coronation122b_save_rule(rid,1,recipe);
 line:=coronation122b.resolve_pack(rid,2,null);
 assert line->>'lineTotal'='1800';
 assert dominion79.requirements(jsonb_build_array(line))='{"pot":8,"cap":4}'::jsonb;
 assert coronation122b_packs()#>>'{0,available}'='4';
 insert into marketplace116.mapping values('production','fixture','100000000003','rewire','assembly',rid::text,true,1);
 select jsonb_object_agg(v->>'key',v->'quantity') into viewrows from marketplace116a.outbound_rows('Listing stock','fixture') v;
 assert viewrows='{"100000000001:CAP":51,"100000000002:CAP":51,"100000000002:PAIR":25,"100000000003:REWIRE":4}'::jsonb;
 begin perform coronation122b_save_rule(rid,2,jsonb_set(recipe,'{state}','"paused"'));raise exception 'gate failed';exception when raise_exception then if sqlerrm not like 'Disable active eBay%' then raise;end if;end;
 delete from marketplace116.mapping;
 perform coronation122b_save_rule(rid,2,jsonb_set(recipe,'{state}','"paused"'));
 assert coronation122b_packs()='[]'::jsonb;
end$$;
