create table fixture_quote_before as
select n,overseer_delivery.quote(active,n,'[{"productId":"cap","quantity":1}]',now()) q
from overseer_delivery.settings cross join (values(0),(4999),(5000),(5001)) as t(n);
insert into public.orders(id,request_id,request_hash,subtotal_pence,delivery_pence,total_pence,customer,delivery,items,payment_status,status)
values('00000000-0000-4000-8000-000000000009',gen_random_uuid(),'old',100,399,499,'{}','{"country":"GB"}','[]','paid','dispatched');
create table fixture_order_before as select to_jsonb(o) as original_record from public.orders o;
