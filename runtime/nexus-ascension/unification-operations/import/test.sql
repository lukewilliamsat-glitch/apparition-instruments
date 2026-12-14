do $$
declare r jsonb:='{"requestId":"11000000-1111-4111-8111-000000000801","channel":"EBAY","externalReference":"11-11111-11111","orderDate":"2026-12-10","customerName":"Fixture","postagePence":0,"items":[{"type":"component","productId":"fixture-cap","quantity":2,"unitPricePence":200,"lineTotal":399}]}';
 p jsonb:='{"mode":"new","total":399,"refund":0,"delivery":{}}';v jsonb;oid uuid;before_stock int;
begin
 perform set_config('request.jwt.claim.sub','11000000-1111-4111-8111-111111111111',true);
 select n into before_stock from public.fixture_inventory;
 begin perform marketplace116a.create_commercial_order(r,null,'deduct');raise exception 'missing proof accepted';exception when invalid_parameter_value then null;end;
 begin perform marketplace116a.create_commercial_order(r,p,null);raise exception 'missing stock choice accepted';exception when invalid_parameter_value then null;end;
 begin perform marketplace116a.create_commercial_order(r,p-'total','deduct');raise exception 'missing total accepted';exception when invalid_parameter_value then null;end;
 begin perform marketplace116a.create_commercial_order(r,p||'{"mode":"unknown"}','deduct');raise exception 'invalid mode accepted';exception when invalid_parameter_value then null;end;
 begin perform marketplace116a.create_commercial_order(jsonb_set(r,'{items,0}',(r#>'{items,0}')-'lineTotal'::text),p,'deduct');raise exception 'missing line total accepted';exception when invalid_parameter_value then null;end;
 begin perform marketplace116a.create_commercial_order(r,p,'accounted');raise exception 'new order stock bypass';exception when invalid_parameter_value then null;end;
 assert (select n=before_stock from public.fixture_inventory);
 v:=marketplace116a.create_commercial_order(r,p,'deduct');oid:=(v->>'id')::uuid;assert v->>'duplicate'='false';
 assert (select total_pence=399 and items->0->>'lineTotal'='399' from public.orders where id=oid);
 assert marketplace116a.create_commercial_order(r,p,'deduct')->>'duplicate'='true';
 assert (select n=before_stock-1 from public.fixture_inventory);
 begin perform marketplace116a.create_commercial_order(r||jsonb_build_object('requestId',gen_random_uuid()),p,'deduct');raise exception 'duplicate external reference accepted';exception when unique_violation then null;end;
 r:=r||jsonb_build_object('requestId',gen_random_uuid(),'externalReference','22-22222-22222');
 v:=marketplace116a.create_commercial_order(r,p||'{"mode":"historical"}','accounted');
 assert (select status='completed' and fulfillment_applied_at is null from public.orders where id=(v->>'id')::uuid);
 assert (select n=before_stock-1 from public.fixture_inventory);
end $$;
select 'CONVERGENCE actual import command: required proof, line/total identity, new deduction, historical accounted stock, duplicate replay passed' result;
