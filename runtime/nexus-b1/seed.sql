select set_config('request.jwt.claim.sub','11000000-1111-4111-8111-111111111111',false);
insert into public.orders
select ('11000000-1111-4111-8111-'||lpad(i::text,12,'0'))::uuid,'AI-'||lpad((10050+i)::text,6,'0'),
 '[{"name":"Capacitor","sku":"cde-022","quantity":1,"type":"component","productId":"cde-022","currency":"GBP","unitPrice":399,"lineTotal":399,"snapshot":{"sku":"cde-022","componentId":"cde-022"}}]',
 'GBP',399,0,399,'EBAY','paid',0,null,null,null,'2026-12-01',now(),now() from generate_series(1,260)i;
insert into public.order_financial_records select id,1,'EXAMPLE'::jsonb,public.command63_finance_basis(o),now(),auth.uid() from public.orders o;
insert into quartermaster79.historical_packaging select order_id,10,'estimated',null from public.order_financial_records order by order_id limit 38;
update public.order_financial_records set document=jsonb_set(document,'{costs,packaging}','{"state":"confirmed","source":"Verified invoice","minor":10}') where order_id not in(select order_id from quartermaster79.historical_packaging);
